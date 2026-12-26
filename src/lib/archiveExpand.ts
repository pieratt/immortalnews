/**
 * Grow a picture quote with CLIP neighbors from the classified library.
 * Queue-first: the same bookmarks the radios already paste from.
 *
 * Small pasted grids often have no ArchiveQueueClaim seeds — we then
 * match library URLs, embed the gallery itself, relax the similarity
 * floor, and finally fill from unused CLIP pictures so More rarely
 * comes back empty.
 */

import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { archiveBotForHandle, archiveImageUrl, stampQuoteArchiveSources } from '@/lib/archiveBot'
import {
  embedRemoteImage,
  ensureClipEmbedding,
  loadClipNeighborPool,
  pickClipExpansionIds,
  pickClipExpansionIdsRelaxed,
} from '@/lib/archiveClip'
import { mergeOldePictureLinks, oldeQuotePictures, parseOldeLinks } from '@/lib/oldeLinks'
import { mirrorOldeImage } from '@/lib/oldeTech'
import {
  OLDE_PICTURE_EXPAND_MAX,
  OLDE_PICTURE_EXPAND_STEP,
  canonicalOldeAiHandle,
} from '@/lib/oldeTechShared'

export type ExpandQuoteResult =
  | { ok: true; imageUrls: string[] }
  | { ok: false; error: string; status: number }

function pictureKey(url: string): string {
  try {
    const path = new URL(url).pathname
    const last = decodeURIComponent(path.split('/').filter(Boolean).pop() || '')
    return last.replace(/\.[a-z0-9]+$/i, '').toLowerCase()
  } catch {
    return ''
  }
}

async function urlIdsMatchingPictures(pictures: string[]): Promise<number[]> {
  if (!pictures.length) return []
  const exact = await prisma.uRL.findMany({
    where: {
      OR: [
        { image1: { in: pictures } },
        { url: { in: pictures } },
      ],
    },
    select: { id: true },
    take: 40,
  })
  if (exact.length) return exact.map(row => row.id)

  const keys = [...new Set(pictures.map(pictureKey).filter(key => key.length >= 8))]
  if (!keys.length) return []
  const loose = await prisma.uRL.findMany({
    where: {
      OR: keys.flatMap(key => [
        { image1: { contains: key } },
        { url: { contains: key } },
      ]),
    },
    select: { id: true },
    take: 40,
  })
  return loose.map(row => row.id)
}

async function seedUrlIds(quoteId: number, pictures: string[]): Promise<number[]> {
  const [claims, posts, matched] = await Promise.all([
    prisma.archiveQueueClaim.findMany({ where: { quoteId }, select: { urlId: true } }),
    prisma.archiveBotPost.findMany({ where: { quoteId }, select: { urlId: true } }),
    urlIdsMatchingPictures(pictures),
  ])
  return [...new Set([
    ...claims.map(row => row.urlId),
    ...posts.map(row => row.urlId),
    ...matched,
  ])]
}

async function collectAdded(
  urlIds: number[],
  want: number,
  have: Set<string>,
): Promise<{ added: string[]; addedIds: number[] }> {
  if (!urlIds.length || want < 1) return { added: [], addedIds: [] }
  const neighborRows = await prisma.uRL.findMany({
    where: { id: { in: urlIds } },
    select: { id: true, image1: true, classificationData: true },
  })
  const neighborById = new Map(neighborRows.map(row => [row.id, row]))
  const added: string[] = []
  const addedIds: number[] = []
  for (const urlId of urlIds) {
    if (added.length >= want) break
    const row = neighborById.get(urlId)
    const source = row ? archiveImageUrl(row) : ''
    if (!source || have.has(source)) continue
    const mirrored = (await mirrorOldeImage(source)) || source
    if (have.has(mirrored)) continue
    have.add(source)
    have.add(mirrored)
    added.push(mirrored)
    addedIds.push(urlId)
  }
  return { added, addedIds }
}

export async function expandQuoteGallery(quoteId: number): Promise<ExpandQuoteResult> {
  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    select: {
      id: true,
      imageUrl: true,
      links: true,
      queueFrom: true,
      visibility: true,
    },
  })
  if (!quote) return { ok: false, error: 'not_found', status: 404 }

  const current = oldeQuotePictures(quote)
  if (!current.length) return { ok: false, error: 'not_picture', status: 400 }
  if (current.length >= OLDE_PICTURE_EXPAND_MAX) {
    return { ok: false, error: 'full', status: 400 }
  }

  const urlIds = await seedUrlIds(quoteId, current)
  const rows = urlIds.length
    ? await prisma.uRL.findMany({
        where: { id: { in: urlIds } },
        select: { id: true, image1: true, classificationData: true },
      })
    : []
  const byId = new Map(rows.map(row => [row.id, row]))
  const seeds: { urlId: number; embedding: number[] }[] = []
  for (const urlId of urlIds) {
    const row = byId.get(urlId)
    const imageUrl = row ? archiveImageUrl(row) : ''
    if (!imageUrl) continue
    const embedding = await ensureClipEmbedding(urlId, imageUrl)
    if (embedding) seeds.push({ urlId, embedding })
  }
  if (!seeds.length) {
    for (let i = 0; i < current.length; i++) {
      const embedding = await embedRemoteImage(current[i])
      if (embedding) seeds.push({ urlId: -(i + 1), embedding })
    }
  }
  if (!seeds.length) return { ok: false, error: 'no_clip', status: 400 }

  const want = Math.min(OLDE_PICTURE_EXPAND_STEP, OLDE_PICTURE_EXPAND_MAX - current.length)
  const pool = await loadClipNeighborPool()
  const overfetch = Math.min(pool.length, Math.max(want * 12, 80))
  let ranked = pickClipExpansionIdsRelaxed(seeds, pool, overfetch)
  if (!ranked.length) {
    ranked = pickClipExpansionIds(seeds, pool, overfetch, 0)
  }

  const have = new Set(current)
  let { added, addedIds } = await collectAdded(ranked, want, have)

  if (added.length < want) {
    const used = new Set([...seeds.map(row => row.urlId), ...addedIds, ...ranked])
    const leftover = pool
      .map(row => row.urlId)
      .filter(id => !used.has(id))
      .slice(0, 80)
    const extra = await collectAdded(leftover, want - added.length, have)
    added = [...added, ...extra.added]
    addedIds = [...addedIds, ...extra.addedIds]
  }

  if (!added.length) return { ok: false, error: 'no_neighbors', status: 404 }

  const gallery = [...current, ...added].slice(0, OLDE_PICTURE_EXPAND_MAX)
  const previous = oldeQuotePictures(quote)
  const mergedLinks = mergeOldePictureLinks(
    parseOldeLinks(quote.links),
    gallery,
    previous,
  )
  await prisma.quote.update({
    where: { id: quoteId },
    data: {
      imageUrl: gallery[0] || null,
      links: mergedLinks as unknown as Prisma.InputJsonValue,
      createdAt: new Date(),
    },
  })
  const handle = canonicalOldeAiHandle(quote.queueFrom)
  if (handle && archiveBotForHandle(handle) && addedIds.length) {
    await prisma.archiveQueueClaim.createMany({
      data: addedIds.filter(id => id > 0).map(urlId => ({
        handle,
        urlId,
        quoteId,
        slot: 'grid',
        status: quote.visibility === 'private' ? 'pending' : 'posted',
      })),
      skipDuplicates: true,
    })
  }
  const stampIds = [...new Set([...urlIds, ...addedIds.filter(id => id > 0)])]
  if (stampIds.length) await stampQuoteArchiveSources(quoteId, stampIds)

  return { ok: true, imageUrls: gallery }
}
