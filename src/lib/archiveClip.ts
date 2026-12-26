/**
 * CLIP pass for archive-radio image grids and "more like this" expand.
 *
 * Designate every pasteable library image (high psycho-score first),
 * embed them with Cohere's image model, skip page-scan text documents
 * before the paid call, then pick a grid as a seed plus its nearest
 * visual neighbors (same k-means cluster when that's ready).
 */

import sharp from 'sharp'
import { prisma } from '@/lib/prisma'
import { cosineSim, kmeans } from '@/lib/kmeans'
import { embedImage } from '@/lib/cohereEmbed'

/** No cap: drip through the whole pasteable pool, best scores first. */
export const ARCHIVE_CLIP_PER_BOT = Number.POSITIVE_INFINITY
export const ARCHIVE_GRID_MIN_CLIP = 5
const MIN_NEIGHBOR_SIM = 0.22
/** Relax CLIP floors so a tight neighborhood can still grow a small grid. */
export const CLIP_EXPAND_SIM_FLOORS = [0.22, 0.12, 0.05, 0] as const
const FETCH_TIMEOUT_MS = 12_000
const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const TEXT_DOC_MIN_LINES = 6
const TEXT_DOC_MIN_FRAC = 0.14
const TEXT_DOC_MIN_MEAN = 70

/**
 * Page scans, quote cards, and screenshots of body text: many gapped
 * lines of short ink runs on light paper. Book covers, photos, shirts,
 * and labeled diagrams do not look like this.
 */
export function looksLikeTextDocument(
  pixels: Uint8Array | Buffer,
  width: number,
  height: number,
): boolean {
  if (width < 40 || height < 40) return false
  let sum = 0
  for (let i = 0; i < pixels.length; i++) sum += pixels[i]
  const mean = sum / pixels.length
  if (mean < TEXT_DOC_MIN_MEAN) return false

  const isLetter: boolean[] = []
  for (let y = 0; y < height; y++) {
    const runs: number[] = []
    let ink = pixels[y * width] < mean
    let len = 1
    for (let x = 1; x < width; x++) {
      const now = pixels[y * width + x] < mean
      if (now === ink) len += 1
      else {
        if (ink) runs.push(len)
        ink = now
        len = 1
      }
    }
    if (ink) runs.push(len)
    const short = runs.filter(run => run >= 1 && run <= 10).length
    const long = runs.filter(run => run > 18).length
    isLetter.push(short >= 8 && long <= 2)
  }

  const bands: number[] = []
  let streak = 0
  for (const yes of isLetter) {
    if (yes) streak += 1
    else {
      if (streak) bands.push(streak)
      streak = 0
    }
  }
  if (streak) bands.push(streak)

  const lines = bands.filter(band => band >= 2 && band <= 14).length
  const letterRows = isLetter.filter(Boolean).length
  return lines >= TEXT_DOC_MIN_LINES && letterRows / height >= TEXT_DOC_MIN_FRAC
}

export type ClipCandidate = {
  urlId: number
  handle: string
  score: number
  imageUrl: string
}

export function l2(vector: number[]): number[] {
  const out = [...vector]
  let mag = 0
  for (const n of out) mag += n * n
  mag = Math.sqrt(mag) || 1
  for (let i = 0; i < out.length; i++) out[i] /= mag
  return out
}

export function designateClipPool(
  rows: ClipCandidate[],
  handles: readonly string[],
  perBot = ARCHIVE_CLIP_PER_BOT,
): ClipCandidate[] {
  const picked: ClipCandidate[] = []
  const seen = new Set<number>()
  for (const handle of handles) {
    const ranked = rows
      .filter(row => row.handle === handle && row.imageUrl)
      .sort((a, b) => b.score - a.score || a.urlId - b.urlId)
    let n = 0
    for (const row of ranked) {
      if (n >= perBot) break
      if (seen.has(row.urlId)) continue
      seen.add(row.urlId)
      picked.push(row)
      n += 1
    }
  }
  return picked
}

export function clustersFromNearest(
  seed: number[],
  others: { embedding: number[]; clusters: unknown }[],
): Record<string, number> {
  if (!seed.length || !others.length) return {}
  const ranked = rankClipNeighbors(
    seed,
    others.map((row, index) => ({ urlId: index + 1, embedding: row.embedding })),
  )
  const nearest = others[(ranked[0]?.urlId ?? 0) - 1]
  if (!nearest?.clusters || typeof nearest.clusters !== 'object' || Array.isArray(nearest.clusters)) {
    return {}
  }
  const out: Record<string, number> = {}
  for (const [key, value] of Object.entries(nearest.clusters as Record<string, unknown>)) {
    const n = Number(value)
    if (Number.isFinite(n)) out[key] = n
  }
  return out
}

export async function assignNearestClipClusters(urlId: number, embedding: number[]): Promise<Record<string, number>> {
  const others = await prisma.archiveClip.findMany({
    where: { error: null, textHeavy: false, NOT: { urlId } },
    select: { embedding: true, clusters: true },
    take: 800,
  })
  const clusters = clustersFromNearest(
    embedding,
    others.filter(row => row.embedding.length),
  )
  if (!Object.keys(clusters).length) return {}
  const existing = await prisma.archiveClip.findUnique({
    where: { urlId },
    select: { clusters: true },
  })
  const prev = existing?.clusters && typeof existing.clusters === 'object'
    ? { ...(existing.clusters as Record<string, number>) }
    : {}
  await prisma.archiveClip.update({
    where: { urlId },
    data: { clusters: { ...prev, ...clusters } },
  })
  return clusters
}

export function rankClipNeighbors(
  seed: number[],
  others: { urlId: number; embedding: number[] }[],
): { urlId: number; sim: number }[] {
  const unit = l2(seed)
  return others
    .map(row => ({ urlId: row.urlId, sim: cosineSim(unit, l2(row.embedding)) }))
    .sort((a, b) => b.sim - a.sim)
}

export function clipCentroid(vectors: number[][]): number[] {
  if (!vectors.length) return []
  const units = vectors.map(l2)
  const dim = units[0].length
  const sum = new Array(dim).fill(0)
  for (const vector of units) {
    for (let i = 0; i < dim; i++) sum[i] += vector[i]
  }
  return l2(sum)
}

export function pickClipExpansionIds(
  seeds: { urlId: number; embedding: number[] }[],
  pool: { urlId: number; embedding: number[] }[],
  want: number,
  minSim = MIN_NEIGHBOR_SIM,
): number[] {
  if (!seeds.length || want < 1) return []
  const exclude = new Set(seeds.map(row => row.urlId))
  const seed = clipCentroid(seeds.map(row => row.embedding))
  if (!seed.length) return []
  const ranked = rankClipNeighbors(
    seed,
    pool.filter(row => !exclude.has(row.urlId) && row.embedding.length),
  )
  const chosen: number[] = []
  for (const row of ranked) {
    if (chosen.length >= want) break
    if (row.sim < minSim) continue
    chosen.push(row.urlId)
  }
  return chosen
}

export function pickClipExpansionIdsRelaxed(
  seeds: { urlId: number; embedding: number[] }[],
  pool: { urlId: number; embedding: number[] }[],
  want: number,
): number[] {
  let best: number[] = []
  for (const floor of CLIP_EXPAND_SIM_FLOORS) {
    const picked = pickClipExpansionIds(seeds, pool, want, floor)
    if (picked.length > best.length) best = picked
    if (picked.length >= want) return picked
  }
  return best
}

export function pickClipGridIds(
  seedId: number,
  size: number,
  items: { urlId: number; embedding: number[]; cluster?: number | null }[],
  minSim = MIN_NEIGHBOR_SIM,
): number[] {
  const seed = items.find(row => row.urlId === seedId)
  if (!seed) return []
  const rest = items.filter(row => row.urlId !== seedId)
  const sameCluster = seed.cluster != null
    ? rest.filter(row => row.cluster === seed.cluster)
    : []
  const ranked = rankClipNeighbors(seed.embedding, rest)
  const chosen: number[] = [seedId]
  const take = (urlId: number, sim?: number) => {
    if (chosen.length >= size) return
    if (chosen.includes(urlId)) return
    if (sim != null && sim < minSim) return
    chosen.push(urlId)
  }
  for (const row of sameCluster) take(row.urlId)
  for (const row of ranked) take(row.urlId, row.sim)
  return chosen.length >= ARCHIVE_GRID_MIN_CLIP ? chosen.slice(0, size) : []
}

async function loadClipImage(url: string): Promise<{ dataUri: string; textHeavy: boolean }> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { 'User-Agent': 'wvrld-archive-clip/1.0' },
  })
  if (!res.ok) throw new Error(`fetch ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length > MAX_IMAGE_BYTES) throw new Error('too large')
  const jpeg = await sharp(buf)
    .rotate()
    .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer()
  const gray = await sharp(jpeg)
    .greyscale()
    .resize(160, 240, { fit: 'inside' })
    .raw()
    .toBuffer({ resolveWithObject: true })
  return {
    dataUri: `data:image/jpeg;base64,${jpeg.toString('base64')}`,
    textHeavy: looksLikeTextDocument(gray.data, gray.info.width, gray.info.height),
  }
}

/** Embed a gallery picture that has no ArchiveClip row (pasted / mirrored URLs). */
export async function embedRemoteImage(url: string): Promise<number[] | null> {
  try {
    const loaded = await loadClipImage(url)
    if (loaded.textHeavy) return null
    const { embedding } = await embedImage(loaded.dataUri)
    return l2(embedding)
  } catch {
    return null
  }
}

export type ArchiveClipPassResult = {
  designated: number
  embedded: number
  failed: number
  skipped: number
  skippedText: number
  clustered: Record<string, number>
}

export async function runArchiveClipPass(
  designated: ClipCandidate[],
  opts: { limit?: number } = {},
): Promise<ArchiveClipPassResult> {
  const existing = await prisma.archiveClip.findMany({
    where: { urlId: { in: designated.map(row => row.urlId) } },
    select: { urlId: true, embedding: true, error: true, textHeavy: true },
  })
  const have = new Map(existing.map(row => [row.urlId, row]))
  const pending = designated.filter(row => {
    const clip = have.get(row.urlId)
    if (!clip) return true
    if (clip.error) return false
    if (clip.textHeavy) return false
    return !clip.embedding.length
  })
  const work = pending.slice(0, opts.limit ?? pending.length)
  let embedded = 0
  let failed = 0
  let skippedText = 0
  for (const row of work) {
    try {
      const loaded = await loadClipImage(row.imageUrl)
      if (loaded.textHeavy) {
        await prisma.archiveClip.upsert({
          where: { urlId: row.urlId },
          create: { urlId: row.urlId, embedding: [], error: null, textHeavy: true },
          update: { textHeavy: true, error: null, embeddedAt: new Date() },
        })
        skippedText += 1
        continue
      }
      const { embedding } = await embedImage(loaded.dataUri)
      await prisma.archiveClip.upsert({
        where: { urlId: row.urlId },
        create: { urlId: row.urlId, embedding: l2(embedding), error: null, textHeavy: false },
        update: { embedding: l2(embedding), error: null, embeddedAt: new Date(), textHeavy: false },
      })
      embedded += 1
    } catch (error) {
      failed += 1
      const message = error instanceof Error ? error.message.slice(0, 240) : String(error)
      // Rate limits and 5xx are transient — leave the row pending so a later pass retries.
      if (/Cohere embed failed: (429|5\d\d)/.test(message)) break
      await prisma.archiveClip.upsert({
        where: { urlId: row.urlId },
        create: { urlId: row.urlId, embedding: [], error: message },
        update: { error: message },
      })
    }
  }

  const remaining = pending.length - work.length
  const clustered = remaining === 0 ? await assignClipClusters(designated) : {}
  return {
    designated: designated.length,
    embedded,
    failed,
    skipped: remaining,
    skippedText,
    clustered,
  }
}

async function assignClipClusters(designated: ClipCandidate[]): Promise<Record<string, number>> {
  const clips = await prisma.archiveClip.findMany({
    where: {
      urlId: { in: designated.map(row => row.urlId) },
      error: null,
    },
    select: { urlId: true, embedding: true, clusters: true },
  })
  const byId = new Map(clips.filter(row => row.embedding.length).map(row => [row.urlId, row]))
  const handles = [...new Set(designated.map(row => row.handle))]
  const out: Record<string, number> = {}
  for (const handle of handles) {
    const members = designated
      .filter(row => row.handle === handle)
      .map(row => {
        const clip = byId.get(row.urlId)
        return clip ? { urlId: row.urlId, embedding: clip.embedding, clusters: clip.clusters } : null
      })
      .filter((row): row is { urlId: number; embedding: number[]; clusters: unknown } => Boolean(row))
    if (members.length < ARCHIVE_GRID_MIN_CLIP) {
      out[handle] = 0
      continue
    }
    const k = Math.max(4, Math.min(48, Math.round(Math.sqrt(members.length / 2))))
    const grouped = kmeans(members.map(row => l2(row.embedding)), k, { seed: handle.length })
    out[handle] = grouped.clusters.filter(set => set.length >= ARCHIVE_GRID_MIN_CLIP).length
    for (let i = 0; i < members.length; i++) {
      const prev = members[i].clusters && typeof members[i].clusters === 'object'
        ? { ...(members[i].clusters as Record<string, number>) }
        : {}
      prev[handle] = grouped.assignments[i]
      await prisma.archiveClip.update({
        where: { urlId: members[i].urlId },
        data: { clusters: prev },
      })
    }
  }
  return out
}

export async function ensureClipEmbedding(urlId: number, imageUrl: string): Promise<number[] | null> {
  const existing = await prisma.archiveClip.findUnique({
    where: { urlId },
    select: { embedding: true, textHeavy: true },
  })
  if (existing?.textHeavy) return null
  if (existing?.embedding.length) return existing.embedding
  try {
    const loaded = await loadClipImage(imageUrl)
    if (loaded.textHeavy) {
      await prisma.archiveClip.upsert({
        where: { urlId },
        create: { urlId, embedding: [], error: null, textHeavy: true },
        update: { textHeavy: true, error: null, embeddedAt: new Date() },
      })
      return null
    }
    const { embedding } = await embedImage(loaded.dataUri)
    const unit = l2(embedding)
    await prisma.archiveClip.upsert({
      where: { urlId },
      create: { urlId, embedding: unit, error: null, textHeavy: false },
      update: { embedding: unit, error: null, embeddedAt: new Date(), textHeavy: false },
    })
    return unit
  } catch {
    return null
  }
}

/** The whole neighbor set is ~50MB. One warm process should not pull it twice. */
const CLIP_POOL_MS = 10 * 60_000
let clipPoolMemo: { at: number; rows: { urlId: number; embedding: number[] }[] } | null = null

export async function loadClipNeighborPool(): Promise<{ urlId: number; embedding: number[] }[]> {
  const now = Date.now()
  if (clipPoolMemo && now - clipPoolMemo.at < CLIP_POOL_MS) return clipPoolMemo.rows
  const clips = await prisma.archiveClip.findMany({
    where: { error: null, textHeavy: false },
    select: { urlId: true, embedding: true },
  })
  const rows = clips.filter(row => row.embedding.length)
  clipPoolMemo = { at: now, rows }
  return rows
}

export async function pickArchiveGridFromClip(
  handle: string,
  pool: { id: number }[],
  size: number,
): Promise<number[] | null> {
  const ids = pool.map(row => row.id)
  if (ids.length < ARCHIVE_GRID_MIN_CLIP) return null
  const clips = await prisma.archiveClip.findMany({
    where: { urlId: { in: ids }, error: null, textHeavy: false },
    select: { urlId: true, embedding: true, clusters: true },
  })
  const items = clips
    .filter(row => row.embedding.length)
    .map(row => {
      const clusters = row.clusters && typeof row.clusters === 'object'
        ? row.clusters as Record<string, number>
        : {}
      return {
        urlId: row.urlId,
        embedding: row.embedding,
        cluster: Number.isFinite(clusters[handle]) ? clusters[handle] : null,
      }
    })
  if (items.length < ARCHIVE_GRID_MIN_CLIP) return null
  const seed = items[Math.floor(Math.random() * items.length)]
  const picked = pickClipGridIds(seed.urlId, size, items)
  return picked.length >= ARCHIVE_GRID_MIN_CLIP ? picked : null
}

export async function textHeavyUrlIds(ids: number[]): Promise<Set<number>> {
  if (!ids.length) return new Set()
  const rows = await prisma.archiveClip.findMany({
    where: { urlId: { in: ids }, textHeavy: true },
    select: { urlId: true },
  })
  return new Set(rows.map(row => row.urlId))
}

export async function flagClipTextDocuments(
  designated: ClipCandidate[],
  opts: { limit?: number } = {},
): Promise<{ scanned: number; heavy: number; failed: number }> {
  const clips = await prisma.archiveClip.findMany({
    where: { urlId: { in: designated.map(row => row.urlId) }, error: null },
    select: { urlId: true },
  })
  const byId = new Map(designated.map(row => [row.urlId, row]))
  const work = clips.slice(0, opts.limit ?? clips.length)
  let scanned = 0
  let heavy = 0
  let failed = 0
  for (const clip of work) {
    const row = byId.get(clip.urlId)
    if (!row) continue
    try {
      const { textHeavy } = await loadClipImage(row.imageUrl)
      await prisma.archiveClip.update({
        where: { urlId: clip.urlId },
        data: { textHeavy },
      })
      scanned += 1
      if (textHeavy) heavy += 1
    } catch {
      failed += 1
    }
  }
  return { scanned, heavy, failed }
}
