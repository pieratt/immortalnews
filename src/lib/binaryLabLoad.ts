import 'server-only'
import { prisma } from '@/lib/prisma'
import {
  BINARY_SIMILAR_CAP,
  binaryInstagramPostKey,
  binaryExpandImageItems,
  binaryItemFromRow,
  binaryPassesImageGate,
  binaryPassesTextGate,
  binaryPictureKey,
  binarySharePlatformAvatars,
  type BinaryItem,
  type BinaryProduct,
} from './binaryLab'
import { ensureClipEmbedding, loadClipNeighborPool, rankClipNeighbors } from './archiveClip'

type Cache = Partial<Record<BinaryProduct, BinaryItem[]>>

/** Bump when BinaryItem shape changes so a hot reload does not serve stale rows. */
const LIBRARY_GEN = 15
const cache: Cache = {}
const inflight: Partial<Record<BinaryProduct, Promise<BinaryItem[]>>> = {}

async function loadProduct(product: BinaryProduct): Promise<BinaryItem[]> {
  const floor = product === 'text'
    ? `COALESCE(("classificationData"->'classification'->'metric'->>'longform')::float, 0) >= 0.7
       AND COALESCE(("classificationData"->'classification'->'metric'->>'look')::float, 0) < 0.5`
    : `COALESCE(("classificationData"->'classification'->'metric'->>'look')::float, 0) >= 0.7
       AND COALESCE(("classificationData"->'classification'->'metric'->>'longform')::float, 0) < 0.5
       AND COALESCE(("classificationData"->'classification'->'metric'->>'instructions')::float, 0) < 0.5`

  const rows = await prisma.$queryRawUnsafe<Array<{
    id: number
    url: string
    title: string | null
    image1: string | null
    source: string
    classificationData: unknown
  }>>(`
    SELECT id, url, title, image1, source, "classificationData"
    FROM "URL"
    WHERE "isTrashed" = false
      AND "classificationData" IS NOT NULL
      AND (
        (source IN ('twitter', 'instagram') AND ${floor})
        OR COALESCE("classificationData"->>'binaryPending', '') = 'true'
        OR COALESCE("classificationData"->>'binaryPhase', '') IN ('filed', 'classified')
        OR (
          COALESCE("classificationData"->>'binaryIngest', '') = 'true'
          AND ${floor}
        )
      )
    ORDER BY id DESC
  `)

  const out: BinaryItem[] = []
  const seen = new Set<string>()
  const seenIg = new Set<string>()
  for (const row of rows) {
    const item = binaryItemFromRow(row)
    if (!item) continue
    if (item.source === 'tumblr') continue
    if (item.source === 'instagram') {
      const code = binaryInstagramPostKey(item.href || item.url) || binaryInstagramPostKey(row.url)
      if (code) {
        if (seenIg.has(code)) continue
        seenIg.add(code)
      }
    }
    if (item.pending) {
      if (product === 'text') {
        out.push(item)
        continue
      }
      const expanded = binaryExpandImageItems(item)
      for (const next of expanded) {
        const key = next.imageUrl ? binaryPictureKey(next.imageUrl) : `row:${next.id}`
        if (seen.has(key)) continue
        seen.add(key)
        out.push(next)
      }
      continue
    }
    if (item.source !== 'twitter' && item.source !== 'instagram' && !binaryIngested(row.classificationData)) continue
    if (product === 'text') {
      if (!binaryPassesTextGate(item.metric, item.psycho, item.text)) continue
      out.push(item)
      continue
    }
    const expanded = binaryExpandImageItems(item)
    for (const next of expanded) {
      if (!binaryPassesImageGate(next.metric, next.psycho, next.imageUrl, next.source)) continue
      const key = next.imageUrl ? binaryPictureKey(next.imageUrl) : `row:${next.id}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push(next)
    }
  }
  return binarySharePlatformAvatars(out)
}

function binaryIngested(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false
  const value = (data as { binaryIngest?: unknown }).binaryIngest
  return value === true || value === 'true'
}

export async function loadBinaryLibrary(product: BinaryProduct): Promise<BinaryItem[]> {
  void LIBRARY_GEN
  if (cache[product]) return cache[product]!
  if (!inflight[product]) {
    inflight[product] = loadProduct(product).then(items => {
      cache[product] = items
      return items
    })
  }
  return inflight[product]!
}

export function clearBinaryLibraryCache() {
  cache.text = undefined
  cache.image = undefined
  inflight.text = undefined
  inflight.image = undefined
}

type BinaryRow = {
  id: number
  url: string
  title: string | null
  image1: string | null
  source: string
  classificationData: unknown
}

function itemsFromRow(row: BinaryRow, product: BinaryProduct): BinaryItem[] {
  const item = binaryItemFromRow(row)
  if (!item) return []
  if (product === 'image') {
    return binaryExpandImageItems(item).filter(next => next.imageUrl)
  }
  return [item]
}

function groupsFromItems(items: BinaryItem[]): BinaryItem[][] {
  const map = new Map<number, BinaryItem[]>()
  const order: number[] = []
  for (const item of items) {
    const group = map.get(item.id)
    if (group) group.push(item)
    else {
      map.set(item.id, [item])
      order.push(item.id)
    }
  }
  return order.map(id => map.get(id) ?? []).filter(group => group.length > 0)
}

export async function loadBinaryItemsByIds(
  ids: number[],
  product: BinaryProduct,
): Promise<BinaryItem[]> {
  if (!ids.length) return []
  const rows = await prisma.uRL.findMany({
    where: { id: { in: ids }, isTrashed: false },
    select: {
      id: true,
      url: true,
      title: true,
      image1: true,
      source: true,
      classificationData: true,
    },
  })
  const byId = new Map(rows.map(row => [row.id, row]))
  const out: BinaryItem[] = []
  for (const id of ids) {
    const row = byId.get(id)
    if (!row) continue
    out.push(...itemsFromRow(row, product))
  }
  return out
}

export async function loadBinarySimilarGroups(
  seedId: number,
  slot?: string,
): Promise<{ seed: BinaryItem | null; groups: BinaryItem[][] }> {
  const row = await prisma.uRL.findUnique({
    where: { id: seedId },
    select: {
      id: true,
      url: true,
      title: true,
      image1: true,
      source: true,
      classificationData: true,
      isTrashed: true,
    },
  })
  if (!row || row.isTrashed) return { seed: null, groups: [] }
  const seedItems = itemsFromRow(row, 'image')
  const seed = (slot ? seedItems.find(item => item.slot === slot) : null)
    || seedItems[0]
    || binaryItemFromRow(row)
  if (!seed) return { seed: null, groups: [] }
  const orderedSeed = slot
    ? [...seedItems.filter(item => item.slot === slot), ...seedItems.filter(item => item.slot !== slot)]
    : seedItems

  const imageUrl = seed.imageUrl || orderedSeed[0]?.imageUrl || ''
  const embedding = imageUrl ? await ensureClipEmbedding(seedId, imageUrl) : null
  const pool = embedding?.length ? await loadClipNeighborPool() : []
  const neighborIds = embedding?.length
    ? rankClipNeighbors(embedding, pool.filter(item => item.urlId !== seedId))
      .slice(0, BINARY_SIMILAR_CAP)
      .map(item => item.urlId)
    : []
  const neighborItems = await loadBinaryItemsByIds(neighborIds, 'image')
  const neighborGroups = groupsFromItems(neighborItems).filter(group => group[0].id !== seedId)
  return {
    seed,
    groups: orderedSeed.length ? [orderedSeed, ...neighborGroups] : neighborGroups,
  }
}
