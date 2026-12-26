/**
 * Archive radios — Wvrld members that paste from the classified URL
 * library through the same quote engine a human uses.
 *
 * Cadence lives on the cron route. The route is paused unless
 * ARCHIVE_BOTS_ENABLED=1.
 */

import { randomUUID, createHash } from 'crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { createQuoteFromNote } from '@/lib/createQuote'
import {
  canonicalizeOldeImageUrl,
  isOldeImageUrl,
  isOldeInstagramUrl,
  isOldeVideoUrl,
  matchOldePictureSources,
  oldeQuotePictures,
  oldeTweetId,
  parseOldeLinks,
  withOldePictureSources,
  type OldePictureSourceSeed,
} from '@/lib/oldeLinks'
import { OLDE_AI_ASPECT_NAMES, QUOTE_TEXT_MAX, canonicalOldeAiHandle, oldeProfileSlugWhere } from '@/lib/oldeTechShared'
import { pickArchiveGridFromClip, textHeavyUrlIds } from '@/lib/archiveClip'

export const ARCHIVE_BOTS = [
  {
    handle: 'followsophia',
    name: OLDE_AI_ASPECT_NAMES.followsophia,
    keys: ['jung', 'leguin', 'weil'],
    cadence: 'twice a day',
  },
  {
    handle: 'drstrangeloop',
    name: OLDE_AI_ASPECT_NAMES.drstrangeloop,
    keys: ['hofstadter', 'durant', 'muir'],
    cadence: 'twice a day',
  },
  {
    handle: 'dienew',
    name: OLDE_AI_ASPECT_NAMES.dienew,
    keys: ['punk', 'nigo', 'wintour'],
    cadence: 'twice a day',
  },
] as const

export type ArchiveBotHandle = (typeof ARCHIVE_BOTS)[number]['handle']
export type ArchiveSlot = 'words' | 'images' | 'video' | 'grid' | 'tweets' | 'instagram'

const MIN_SCORE = 0.7
const PREFERRED_SCORE = 0.85
export const ARCHIVE_GRID_MIN = 5
export const ARCHIVE_GRID_MAX = 8
const HIGHLIGHT_MIN = 40

type FeedItem = {
  url?: unknown
  title?: unknown
  author?: unknown
  thumbnail?: unknown
  fullText?: unknown
  images?: unknown
  isHighlight?: unknown
  parentUrl?: unknown
}

export function nextArchiveSlot(botPostCount: number, imagePostCount = 0): ArchiveSlot {
  const n = botPostCount + 1
  if (n <= 3) return (['words', 'images', 'video'] as const)[n - 1]
  if (n % 5 === 0) return 'grid'
  const others = botPostCount - imagePostCount
  return others % 2 === 0 ? 'words' : 'video'
}

export function archivePsychoScore(data: unknown, keys: readonly string[]): number {
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  const classification = record.classification && typeof record.classification === 'object'
    ? (record.classification as Record<string, unknown>)
    : {}
  const feed = record.feedItem && typeof record.feedItem === 'object'
    ? (record.feedItem as Record<string, unknown>)
    : {}
  const psycho = {
    ...(typeof feed.psycho === 'object' && feed.psycho ? feed.psycho as Record<string, unknown> : {}),
    ...(typeof classification.psycho === 'object' && classification.psycho
      ? (classification.psycho as Record<string, unknown>)
      : {}),
  }
  let max = 0
  for (const key of keys) {
    const value = Number(psycho[key])
    if (Number.isFinite(value) && value > max) max = value
  }
  return max
}

function feedItem(data: unknown): FeedItem {
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  return record.feedItem && typeof record.feedItem === 'object' ? (record.feedItem as FeedItem) : {}
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function httpUrl(value: unknown): string {
  const url = textOf(value)
  return /^https?:\/\//i.test(url) ? url : ''
}

/** Avatars, store covers, and video thumbs are not picture posts. */
function isArchivePictureUrl(url: string): boolean {
  if (!isOldeImageUrl(url)) return false
  if (/profile_images|media-amazon\.com|amazon\.com\/images|ytimg\.com|i\.ytimg\.com/i.test(url)) return false
  return true
}

/** Every picture URL we know for a library row — thumb, image1, extras. */
export function archivePictureCandidates(row: {
  url?: string | null
  image1?: string | null
  classificationData?: unknown
}): string[] {
  const feed = feedItem(row.classificationData)
  const extras = Array.isArray(feed.images) ? feed.images : []
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of [httpUrl(feed.thumbnail), httpUrl(row.image1), ...extras.map(httpUrl), httpUrl(row.url)]) {
    if (!raw || !isArchivePictureUrl(raw) || seen.has(raw)) continue
    seen.add(raw)
    out.push(raw)
    const canonical = canonicalizeOldeImageUrl(raw)
    if (canonical !== raw && !seen.has(canonical)) {
      seen.add(canonical)
      out.push(canonical)
    }
  }
  return out
}

/** A pasteable picture URL — skip data: thumbs and dead kindle:// rows. */
export function archiveImageUrl(row: {
  image1?: string | null
  classificationData?: unknown
}): string {
  const feed = feedItem(row.classificationData)
  const candidates = [
    httpUrl(feed.thumbnail),
    httpUrl(row.image1),
    ...(Array.isArray(feed.images) ? feed.images.map(httpUrl) : []),
  ]
  return candidates.find(url => url && isArchivePictureUrl(url)) || ''
}

export function archiveHighlight(row: {
  classificationData?: unknown
  title?: string | null
  source?: string | null
}): {
  text: string
  author: string
  work: string
} | null {
  const feed = feedItem(row.classificationData)
  const text = textOf(feed.fullText)
  if (text.length < HIGHLIGHT_MIN) return null
  const kindle = row.source === 'kindle' || feed.isHighlight === true || /^kindle:/i.test(String(feed.url || ''))
  if (!kindle) return null
  return {
    text: text.slice(0, QUOTE_TEXT_MAX - 200),
    author: textOf(feed.author),
    work: textOf(feed.title) || textOf(row.title),
  }
}

/** A pasteable X status — skip profile pages and non-http archive rows. */
export function archiveTweetUrl(row: {
  url?: string | null
  source?: string | null
}): string {
  const url = archiveSourceUrl(row.url)
  if (!url || !oldeTweetId(url)) return ''
  return url
}

/** An Instagram permalink — skip CDN stills that belong in the .jpg slot. */
export function archiveInstagramUrl(row: {
  url?: string | null
  source?: string | null
  classificationData?: unknown
}): string {
  const page = archiveSourceUrl(row.url)
  if (page && isOldeInstagramUrl(page)) return page
  if (row.source !== 'instagram') return ''
  const feed = feedItem(row.classificationData)
  const parent = archiveSourceUrl(httpUrl(feed.parentUrl))
  return parent && isOldeInstagramUrl(parent) ? parent : ''
}

export function archiveSourceUrl(url: string | null | undefined): string | null {
  const trimmed = (url || '').trim()
  if (!/^https?:\/\//i.test(trimmed)) return null
  return trimmed
}

const imageHashCache = new Map<string, string | null>()

async function hashRemoteImage(url: string): Promise<string | null> {
  const hit = imageHashCache.get(url)
  if (hit !== undefined) return hit
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Wvrld/1.0 (link preview)' },
      signal: AbortSignal.timeout(12_000),
    })
    const mime = response.headers.get('content-type') || ''
    if (!response.ok || !mime.startsWith('image/')) {
      imageHashCache.set(url, null)
      return null
    }
    const hash = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex')
    imageHashCache.set(url, hash)
    return hash
  } catch {
    imageHashCache.set(url, null)
    return null
  }
}

async function hashRemoteImages(urls: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(urls.filter(Boolean))]
  const out = new Map<string, string>()
  const pending = unique.filter(url => {
    const hit = imageHashCache.get(url)
    if (hit) out.set(url, hit)
    return hit === undefined
  })
  const workers = 6
  let cursor = 0
  await Promise.all(
    Array.from({ length: Math.min(workers, pending.length) }, async () => {
      while (cursor < pending.length) {
        const url = pending[cursor]
        cursor += 1
        const hash = await hashRemoteImage(url)
        if (hash) out.set(url, hash)
      }
    }),
  )
  return out
}

export function archiveSourceSeed(row: {
  url: string
  image1?: string | null
  classificationData?: unknown
}): OldePictureSourceSeed | null {
  const feed = feedItem(row.classificationData)
  const raw = archiveSourceUrl(row.url)
  const parent = archiveSourceUrl(httpUrl(feed.parentUrl))
  const page = (raw && !isOldeImageUrl(raw) ? raw : null) || parent || raw
  if (!page) return null
  return { page, images: archivePictureCandidates(row) }
}

/** Persist each picture's originating archive URL onto the quote's links. */
export async function stampQuoteArchiveSources(
  quoteId: number,
  urlIds: number[],
  seeds?: OldePictureSourceSeed[],
) {
  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    select: { imageUrl: true, links: true },
  })
  if (!quote) return
  let resolved = seeds
  if (!resolved) {
    if (!urlIds.length) return
    const rows = await prisma.uRL.findMany({
      where: { id: { in: urlIds } },
      select: { url: true, image1: true, classificationData: true },
    })
    resolved = rows.map(archiveSourceSeed).filter((row): row is OldePictureSourceSeed => Boolean(row))
  }
  if (!resolved.length) return
  const images = [...new Set(resolved.flatMap(seed => seed.images))]
  const hashes = await hashRemoteImages(images)
  const gallery = oldeQuotePictures(quote)
  const matched = matchOldePictureSources(gallery, resolved, hashes)
  const stamped = withOldePictureSources(
    parseOldeLinks(quote.links),
    gallery,
    (_url, index) => matched[index],
    true,
  )
  await prisma.quote.update({
    where: { id: quoteId },
    data: { links: stamped as Prisma.InputJsonValue },
  })
}

export function pasteArchiveNote(
  row: {
    url: string
    title?: string | null
    image1?: string | null
    classificationData?: unknown
  },
  slot: Exclude<ArchiveSlot, 'grid'>,
): string | null {
  if (slot === 'words') {
    const highlight = archiveHighlight(row)
    if (!highlight) return null
    const attribution = [highlight.author, highlight.work].filter(Boolean).join(', ')
    const note = attribution ? `${highlight.text}\n\n— ${attribution}` : highlight.text
    return note.slice(0, QUOTE_TEXT_MAX)
  }
  if (slot === 'video') {
    return isOldeVideoUrl(row.url) ? row.url : null
  }
  if (slot === 'tweets') {
    return archiveTweetUrl(row) || null
  }
  if (slot === 'instagram') {
    return archiveInstagramUrl(row) || null
  }
  const image = archiveImageUrl(row)
  if (!image) return null
  const page = /^https?:\/\//i.test(row.url) && !isOldeImageUrl(row.url) ? row.url : ''
  return page && page !== image ? `${image}\n${page}` : image
}

export function archiveGridSize(requested?: number): number {
  if (requested != null && Number.isFinite(requested)) {
    return Math.min(ARCHIVE_GRID_MAX, Math.max(ARCHIVE_GRID_MIN, Math.round(requested)))
  }
  return ARCHIVE_GRID_MIN + Math.floor(Math.random() * (ARCHIVE_GRID_MAX - ARCHIVE_GRID_MIN + 1))
}

export function pasteArchiveGrid(
  rows: { image1?: string | null; classificationData?: unknown }[],
  size = ARCHIVE_GRID_MAX,
): string | null {
  const urls = [...new Set(rows.map(archiveImageUrl).filter(Boolean))]
  if (urls.length < 2) return null
  return urls.slice(0, size).join('\n')
}

function weightedPick<T>(items: { item: T; weight: number }[]): T | null {
  if (!items.length) return null
  const total = items.reduce((sum, row) => sum + row.weight, 0)
  let cursor = Math.random() * total
  for (const row of items) {
    cursor -= row.weight
    if (cursor <= 0) return row.item
  }
  return items[items.length - 1]?.item ?? null
}

type ArchiveRow = {
  id: number
  url: string
  title: string | null
  image1: string | null
  source: string
  classificationData: unknown
  score: number
}

export function archiveBotForHandle(handle: string) {
  const canonical = canonicalOldeAiHandle(handle)
  return ARCHIVE_BOTS.find(bot => bot.handle === canonical) ?? null
}

const RADIO_COLOR_1 = '#FAF9FA'
const RADIO_COLOR_2 = '#1F1E1E'

/** Create any missing radio User + UserProfile (idempotent). */
export async function ensureArchiveBotProfiles() {
  const created: ArchiveBotHandle[] = []
  for (const bot of ARCHIVE_BOTS) {
    const existing = await prisma.userProfile.findFirst({
      where: { OR: oldeProfileSlugWhere(bot.handle) },
      select: { id: true },
    })
    if (existing) continue
    const email = `benpieratt+${bot.handle}@gmail.com`
    await prisma.user.create({
      data: {
        email,
        role: 'member',
        profile: {
          create: {
            username: bot.handle,
            slug: bot.handle,
            title: bot.name,
            color1: RADIO_COLOR_1,
            color2: RADIO_COLOR_2,
          },
        },
      },
    })
    created.push(bot.handle)
  }
  return created
}

/** Programming line shown under a radio's editable bio. Never written to UserProfile.description. */
export function archiveBotProgramLine(remaining: number, total: number, cadence: string) {
  return `${remaining}/${total}, ${cadence}`
}

function isPasteable(row: {
  url: string
  title?: string | null
  image1?: string | null
  source?: string | null
  classificationData?: unknown
}) {
  return Boolean(
    archiveHighlight(row)
    || archiveImageUrl(row)
    || isOldeVideoUrl(row.url)
    || archiveTweetUrl(row)
    || archiveInstagramUrl(row),
  )
}

export async function archiveBotResourceStats(handle: string) {
  const bot = archiveBotForHandle(handle)
  if (!bot) return null
  const used = new Set(
    (
      await prisma.archiveBotPost.findMany({
        where: { profile: { OR: oldeProfileSlugWhere(handle) } },
        select: { urlId: true },
      })
    ).map(row => row.urlId),
  )
  const pool = await loadPool(bot.keys, new Set())
  const pasteable = pool.filter(isPasteable)
  const remaining = pasteable.filter(row => !used.has(row.id)).length
  return {
    remaining,
    total: pasteable.length,
    cadence: bot.cadence,
    line: archiveBotProgramLine(remaining, pasteable.length, bot.cadence),
  }
}

export async function listArchiveClipDesignation() {
  const { designateClipPool } = await import('@/lib/archiveClip')
  const scored: {
    urlId: number
    handle: ArchiveBotHandle
    score: number
    imageUrl: string
  }[] = []
  for (const bot of ARCHIVE_BOTS) {
    const pool = await loadPool(bot.keys, new Set())
    for (const row of pool) {
      const imageUrl = archiveImageUrl(row)
      if (!imageUrl) continue
      scored.push({ urlId: row.id, handle: bot.handle, score: row.score, imageUrl })
    }
  }
  return designateClipPool(scored, ARCHIVE_BOTS.map(bot => bot.handle))
}

function asCandidate(
  row: {
    id: number
    url: string
    title: string | null
    image1: string | null
    source: string
    classificationData: unknown
  },
  keys: readonly string[],
): ArchiveRow | null {
  const score = archivePsychoScore(row.classificationData, keys)
  if (score < MIN_SCORE) return null
  return { ...row, score }
}

function poolForSlot(rows: ArchiveRow[], slot: ArchiveSlot): ArchiveRow[] {
  const preferred = rows.filter(row => row.score >= PREFERRED_SCORE)
  const source = preferred.length >= 8 ? preferred : rows
  if (slot === 'words') {
    return source.filter(row => archiveHighlight(row))
  }
  if (slot === 'video') {
    return source.filter(row => isOldeVideoUrl(row.url))
  }
  if (slot === 'tweets') {
    return source.filter(row => archiveTweetUrl(row))
  }
  if (slot === 'instagram') {
    return source.filter(row => archiveInstagramUrl(row))
  }
  return source.filter(row => archiveImageUrl(row) && !archiveInstagramUrl(row))
}

function weightOf(row: ArchiveRow): number {
  return Math.max(0.05, row.score) ** 2
}

async function loadBot(handle: string) {
  const profile = await prisma.userProfile.findFirst({
    where: { OR: oldeProfileSlugWhere(handle) },
    include: { user: true },
  })
  if (!profile?.user) return null
  const posts = await prisma.archiveBotPost.findMany({
    where: { profileId: profile.id },
    select: { urlId: true, slot: true },
  })
  return { profile, user: profile.user, posts }
}

async function usedUrlIds(): Promise<Set<number>> {
  const rows = await prisma.archiveBotPost.findMany({ select: { urlId: true } })
  return new Set(rows.map(row => row.urlId))
}

async function loadPool(keys: readonly string[], used: Set<number>): Promise<ArchiveRow[]> {
  const rows = await prisma.uRL.findMany({
    where: {
      classificationData: { not: Prisma.DbNull },
      isTrashed: false,
      ...(used.size ? { id: { notIn: [...used] } } : {}),
    },
    select: {
      id: true,
      url: true,
      title: true,
      image1: true,
      source: true,
      classificationData: true,
    },
  })
  const out: ArchiveRow[] = []
  for (const row of rows) {
    const candidate = asCandidate(row, keys)
    if (candidate) out.push(candidate)
  }
  return out
}

async function dropTextHeavy(rows: ArchiveRow[]): Promise<ArchiveRow[]> {
  const skip = await textHeavyUrlIds(rows.map(row => row.id))
  if (!skip.size) return rows
  return rows.filter(row => !skip.has(row.id))
}

async function filePaste(
  viewer: { id: string; profile: { id: number } },
  note: string,
  urlIds: number[],
  slot: ArchiveSlot,
  fields?: { authorName?: string; workTitle?: string },
): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const result = await createQuoteFromNote(viewer, {
    text: note,
    clientToken: randomUUID(),
    ...(slot === 'video' || slot === 'tweets' || slot === 'instagram' ? { links: true } : {}),
    ...(fields?.authorName ? { authorName: fields.authorName } : {}),
    ...(fields?.workTitle ? { workTitle: fields.workTitle } : {}),
  })
  if (!result.ok) return { ok: false, error: result.error }
  const quote = await prisma.quote.findUnique({
    where: { id: result.id },
    select: { id: true, text: true, imageUrl: true, links: true },
  })
  const pictures = quote ? oldeQuotePictures(quote) : []
  const hasLinks = Array.isArray(quote?.links) && quote.links.length > 0
  const bad =
    (slot === 'words' && !(quote?.text || '').trim())
    || (slot === 'images' && pictures.length < 1)
    || (slot === 'grid' && pictures.length < ARCHIVE_GRID_MIN)
    || ((slot === 'video' || slot === 'tweets' || slot === 'instagram') && !hasLinks)
  if (!quote || bad) {
    if (quote) await prisma.quote.delete({ where: { id: quote.id } }).catch(() => undefined)
    return { ok: false, error: 'slot_mismatch' }
  }
  await stampQuoteArchiveSources(result.id, urlIds)
  await prisma.archiveBotPost.createMany({
    data: urlIds.map(urlId => ({
      profileId: viewer.profile.id,
      urlId,
      quoteId: result.id,
      slot,
    })),
    skipDuplicates: true,
  })
  return { ok: true, id: result.id }
}

export type ArchiveTickResult = {
  handle: string
  slot: ArchiveSlot
  quoteId?: number
  pictures?: number
  via?: 'clip' | 'random'
  error?: string
  skipped?: string
}

export type ArchiveSuggestion =
  | {
      ok: true
      handle: ArchiveBotHandle
      slot: ArchiveSlot
      note: string
      urlIds: number[]
      via?: 'clip' | 'random'
      authorName?: string
      workTitle?: string
    }
  | {
      ok: false
      handle: ArchiveBotHandle
      slot: ArchiveSlot
      skipped: string
    }

export async function loadArchiveBot(handle: string) {
  return loadBot(handle)
}

/**
 * Pick a paste from the classified library without filing it.
 * `used` is whatever the caller wants to skip (radio posts or queue claims).
 */
export async function pickArchiveSuggestion(
  bot: (typeof ARCHIVE_BOTS)[number],
  used: Set<number>,
  opts: { slot?: ArchiveSlot; gridSize?: number } = {},
): Promise<ArchiveSuggestion> {
  const slot = opts.slot ?? 'words'
  const size = archiveGridSize(opts.gridSize)
  const rawPool = poolForSlot(await loadPool(bot.keys, used), slot === 'grid' ? 'images' : slot)
  const pool = slot === 'images' || slot === 'grid' ? await dropTextHeavy(rawPool) : rawPool
  if (!pool.length) {
    return { ok: false, handle: bot.handle, slot, skipped: 'empty_pool' }
  }

  const remaining = [...pool]

  if (slot === 'grid') {
    const picked: ArchiveRow[] = []
    const byId = new Map(remaining.map(row => [row.id, row]))
    const clipIds = await pickArchiveGridFromClip(bot.handle, remaining, size)
    if (clipIds) {
      for (const id of clipIds) {
        const row = byId.get(id)
        if (row) picked.push(row)
      }
    }
    const via = picked.length >= ARCHIVE_GRID_MIN ? 'clip' as const : 'random' as const
    if (picked.length < ARCHIVE_GRID_MIN) {
      picked.length = 0
      const want = size + 4
      while (picked.length < want && remaining.length) {
        const choice = weightedPick(remaining.map(item => ({ item, weight: weightOf(item) })))
        if (!choice) break
        picked.push(choice)
        const index = remaining.findIndex(row => row.id === choice.id)
        if (index >= 0) remaining.splice(index, 1)
      }
    }
    const note = pasteArchiveGrid(picked, size)
    if (!note || note.split('\n').length < ARCHIVE_GRID_MIN) {
      return { ok: false, handle: bot.handle, slot, skipped: 'no_grid' }
    }
    const inNote = new Set(note.split('\n'))
    const filedRows = picked.filter(row => inNote.has(archiveImageUrl(row)))
    return {
      ok: true,
      handle: bot.handle,
      slot,
      note,
      urlIds: filedRows.map(row => row.id),
      via,
    }
  }

  let lastError = 'unpasteable'
  let attempts = 0
  while (remaining.length && attempts < 8) {
    attempts += 1
    const picked = weightedPick(remaining.map(item => ({ item, weight: weightOf(item) })))
    if (!picked) break
    const index = remaining.findIndex(row => row.id === picked.id)
    if (index >= 0) remaining.splice(index, 1)
    const note = pasteArchiveNote(picked, slot)
    if (!note) {
      lastError = 'unpasteable'
      continue
    }
    const highlight = slot === 'words' ? archiveHighlight(picked) : null
    return {
      ok: true,
      handle: bot.handle,
      slot,
      note,
      urlIds: [picked.id],
      ...(highlight?.author ? { authorName: highlight.author } : {}),
      ...(highlight?.work ? { workTitle: highlight.work } : {}),
    }
  }
  return { ok: false, handle: bot.handle, slot, skipped: lastError }
}

async function tickOne(
  bot: (typeof ARCHIVE_BOTS)[number],
  used: Set<number>,
  opts: { slot?: ArchiveSlot; gridSize?: number } = {},
): Promise<ArchiveTickResult> {
  const loaded = await loadBot(bot.handle)
  if (!loaded) return { handle: bot.handle, slot: 'words', error: 'missing_profile' }
  const { profile, user, posts } = loaded
  const imagePostCount = posts.filter(post => post.slot === 'images' || post.slot === 'grid').length
  const slot = opts.slot ?? nextArchiveSlot(posts.length, imagePostCount)
  const pick = await pickArchiveSuggestion(bot, used, { slot, gridSize: opts.gridSize })
  if (!pick.ok) {
    return { handle: bot.handle, slot: pick.slot, skipped: pick.skipped }
  }
  const viewer = { id: user.id, profile: { id: profile.id } }
  let lastError = 'unpasteable'
  let current = pick
  for (let attempt = 0; attempt < 8; attempt++) {
    if (!current.ok) {
      return { handle: bot.handle, slot: current.slot, skipped: current.skipped }
    }
    const filed = await filePaste(viewer, current.note, current.urlIds, current.slot, {
      authorName: current.authorName,
      workTitle: current.workTitle,
    })
    if (!filed.ok) {
      lastError = filed.error
      for (const urlId of current.urlIds) used.add(urlId)
      current = await pickArchiveSuggestion(bot, used, { slot, gridSize: opts.gridSize })
      continue
    }
    for (const urlId of current.urlIds) used.add(urlId)
    if (current.slot === 'grid') {
      const quote = await prisma.quote.findUnique({
        where: { id: filed.id },
        select: { imageUrl: true, links: true },
      })
      return {
        handle: bot.handle,
        slot: current.slot,
        quoteId: filed.id,
        pictures: quote ? oldeQuotePictures(quote).length : undefined,
        via: current.via,
      }
    }
    return { handle: bot.handle, slot: current.slot, quoteId: filed.id }
  }
  return { handle: bot.handle, slot, skipped: lastError }
}

/**
 * One pass: each radio files one note through createQuoteFromNote.
 * `seed` runs three slots per bot (words, image, video) so the profiles
 * are readable immediately. `slot` forces every tick (grid tests).
 */
export async function runArchiveBots(opts: {
  seed?: boolean
  slot?: ArchiveSlot
  gridSize?: number
  handle?: ArchiveBotHandle
} = {}): Promise<ArchiveTickResult[]> {
  const used = await usedUrlIds()
  const results: ArchiveTickResult[] = []
  const bots = opts.handle
    ? ARCHIVE_BOTS.filter(bot => bot.handle === opts.handle)
    : [...ARCHIVE_BOTS]
  const rounds = opts.seed ? 3 : 1
  for (let round = 0; round < rounds; round++) {
    for (const bot of bots) {
      const result = await tickOne(bot, used, {
        slot: opts.seed ? undefined : opts.slot,
        gridSize: opts.gridSize,
      })
      results.push(result)
    }
  }
  return results
}
