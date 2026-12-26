/**
 * Admin-only suggestion queue. Radios pick single archive items that
 * file under the same folders as the front page (tweets, Instagram,
 * YouTube, Kindle, pictures). No handmade CLIP grids. Approving
 * publishes as the signed-in admin. ArchiveBotPost stays separate.
 */

import { randomUUID } from 'crypto'
import { prisma } from '@/lib/prisma'
import { createQuoteFromNote } from '@/lib/createQuote'
import { invalidateOldeFeedCatalog } from '@/lib/oldeFeedLoad'
import {
  quoteInclude,
  canonicalOldeQueuePostAs,
  canonicalOldeAiHandle,
  oldeQueueTimestampMix,
  oldeProfileSlugWhere,
  oldeAiLookupSlugs,
} from '@/lib/oldeTechShared'
import { oldeQuotePictures } from '@/lib/oldeLinks'
import {
  ARCHIVE_BOTS,
  ARCHIVE_GRID_MIN,
  loadArchiveBot,
  pickArchiveSuggestion,
  type ArchiveBotHandle,
  type ArchiveSlot,
} from '@/lib/archiveBot'

export const QUEUE_OWNER_HANDLE = 'pieratt'
/** Same desks as the front-page folders — no handmade CLIP grids. */
export const QUEUE_SLOTS: ArchiveSlot[] = ['tweets', 'instagram', 'video', 'words', 'images']
/** Each front-page folder stays this full; Yes/No refill the same desk. */
export const QUEUE_SEED_PER_SLOT = 40
/** Opening dump — empty / thin desk fills to this many drafts. */
export const QUEUE_SEED_TARGET = QUEUE_SEED_PER_SLOT * QUEUE_SLOTS.length
export const QUEUE_TARGET_PER_HANDLE = 70
export const QUEUE_MAX_PER_HANDLE = 90
export const QUEUE_HANDLES = ARCHIVE_BOTS.map(bot => bot.handle)
const QUEUE_FROM_VALUES = [
  ...new Set([
    QUEUE_OWNER_HANDLE,
    ...QUEUE_HANDLES.flatMap(handle => oldeAiLookupSlugs(handle)),
  ]),
]
/** Stop the 10-minute drip once the desk is this full. */
export const QUEUE_DRIP_CAP = 220
/** One API round of the opening dump — the page loops until the target. */
export const QUEUE_SEED_BATCH = 8

export function nextQueueSlot(filedCount: number): ArchiveSlot {
  return QUEUE_SLOTS[((filedCount % QUEUE_SLOTS.length) + QUEUE_SLOTS.length) % QUEUE_SLOTS.length]
}

export function nextQueueSlotAfter(slot: ArchiveSlot): ArchiveSlot {
  const index = QUEUE_SLOTS.indexOf(slot)
  return QUEUE_SLOTS[(index + 1) % QUEUE_SLOTS.length]
}

export function queueReplaceSlot(slot?: string | null): ArchiveSlot | undefined {
  if (!slot) return undefined
  return QUEUE_SLOTS.includes(slot as ArchiveSlot) ? (slot as ArchiveSlot) : undefined
}

export function emptyQueueSlotCounts(): Record<ArchiveSlot, number> {
  return Object.fromEntries(QUEUE_SLOTS.map(slot => [slot, 0])) as Record<ArchiveSlot, number>
}

/** Prefer the folder that is furthest below its floor so the mosaic stays even. */
export function thinnestQueueSlot(
  counts: Record<string, number>,
  floor = QUEUE_SEED_PER_SLOT,
): ArchiveSlot | undefined {
  let best: ArchiveSlot | undefined
  let lowest = Infinity
  for (const slot of QUEUE_SLOTS) {
    const n = counts[slot] ?? 0
    if (n >= floor) continue
    if (n < lowest) {
      lowest = n
      best = slot
    }
  }
  return best
}

export function queueFillRounds(
  pending: number,
  opts: { perHandle?: number; upToTarget?: boolean } = {},
) {
  const batch = Math.max(1, opts.perHandle ?? 1)
  const cap = opts.upToTarget ? QUEUE_TARGET_PER_HANDLE : QUEUE_MAX_PER_HANDLE
  const room = Math.max(0, cap - pending)
  return opts.upToTarget ? room : Math.min(batch, room)
}

export function queueSeedRoom(pending: number, target = QUEUE_SEED_TARGET) {
  return Math.max(0, target - pending)
}

export type QueueTickResult = {
  handle: ArchiveBotHandle
  slot: ArchiveSlot
  quoteId?: number
  pictures?: number
  via?: 'clip' | 'random'
  error?: string
  skipped?: string
}

const QUEUE_WHERE = {
  visibility: 'private' as const,
  queueFrom: { in: QUEUE_FROM_VALUES },
}

export async function claimedQueueUrlIds(): Promise<Set<number>> {
  const rows = await prisma.archiveQueueClaim.findMany({ select: { urlId: true } })
  return new Set(rows.map(row => row.urlId))
}

export async function listQueueQuotes() {
  return prisma.quote.findMany({
    where: QUEUE_WHERE,
    include: quoteInclude,
    orderBy: { createdAt: 'desc' },
    take: 500,
  })
}

/** Roots plus any comments filed on them, for the desk thread. */
export async function listQueueThreads() {
  const quotes = await listQueueQuotes()
  const ids = quotes.map(quote => quote.id)
  const replies = ids.length
    ? await prisma.quote.findMany({
        where: { replyToId: { in: ids } },
        include: quoteInclude,
        orderBy: { createdAt: 'asc' },
      })
    : []
  return { quotes, replies }
}

export async function pendingQueueCount(handle?: ArchiveBotHandle) {
  return prisma.quote.count({
    where: handle
      ? { visibility: 'private', queueFrom: { in: oldeAiLookupSlugs(handle) } }
      : QUEUE_WHERE,
  })
}

export async function pendingQueueBySlot(): Promise<Record<ArchiveSlot, number>> {
  const counts = emptyQueueSlotCounts()
  const rows = await prisma.archiveQueueClaim.groupBy({
    by: ['slot'],
    where: { status: 'pending' },
    _count: true,
  })
  for (const row of rows) {
    const slot = queueReplaceSlot(row.slot)
    if (slot) counts[slot] = row._count
  }
  return counts
}

async function loadPoster(handle: string) {
  const profile = await prisma.userProfile.findFirst({
    where: { OR: oldeProfileSlugWhere(handle) },
    include: { user: true },
  })
  if (!profile?.user) return null
  return { profile, user: profile.user }
}

async function filedCountForHandle(handle: ArchiveBotHandle): Promise<number> {
  const rows = await prisma.archiveQueueClaim.findMany({
    where: { handle, status: { in: ['pending', 'posted'] } },
    select: { quoteId: true },
  })
  return new Set(rows.map(row => row.quoteId).filter((id): id is number => id != null)).size
}

async function fileQueuePaste(
  handle: ArchiveBotHandle,
  viewer: { id: string; profile: { id: number } },
  note: string,
  urlIds: number[],
  slot: ArchiveSlot,
  fields?: { authorName?: string; workTitle?: string },
): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const result = await createQuoteFromNote(
    viewer,
    {
      text: note,
      clientToken: randomUUID(),
      ...(slot === 'video' || slot === 'tweets' || slot === 'instagram' ? { links: true } : {}),
      ...(fields?.authorName ? { authorName: fields.authorName } : {}),
      ...(fields?.workTitle ? { workTitle: fields.workTitle } : {}),
    },
    { visibility: 'private', queueFrom: handle },
  )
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
  await prisma.archiveQueueClaim.createMany({
    data: urlIds.map(urlId => ({
      handle,
      urlId,
      quoteId: result.id,
      slot,
      status: 'pending',
    })),
    skipDuplicates: true,
  })
  return { ok: true, id: result.id }
}

async function tickQueueOne(
  bot: (typeof ARCHIVE_BOTS)[number],
  used: Set<number>,
  opts: { slot?: ArchiveSlot } = {},
): Promise<QueueTickResult> {
  const loaded = await loadArchiveBot(bot.handle)
  if (!loaded) return { handle: bot.handle, slot: 'words', error: 'missing_profile' }
  const owner = await loadPoster(QUEUE_OWNER_HANDLE)
  if (!owner) return { handle: bot.handle, slot: 'words', error: 'missing_owner' }
  const forced = Boolean(opts.slot)
  let slot = opts.slot ?? nextQueueSlot(await filedCountForHandle(bot.handle))
  const viewer = { id: owner.user.id, profile: { id: owner.profile.id } }
  const tried = new Set<ArchiveSlot>()
  let lastSkip = 'unpasteable'
  while (!tried.has(slot)) {
    tried.add(slot)
    let lastError = 'unpasteable'
    for (let attempt = 0; attempt < 8; attempt++) {
      const pick = await pickArchiveSuggestion(bot, used, { slot })
      if (!pick.ok) {
        lastSkip = pick.skipped
        break
      }
      const filed = await fileQueuePaste(bot.handle, viewer, pick.note, pick.urlIds, pick.slot, {
        authorName: pick.authorName,
        workTitle: pick.workTitle,
      })
      if (!filed.ok) {
        lastError = filed.error
        lastSkip = filed.error
        for (const urlId of pick.urlIds) used.add(urlId)
        continue
      }
      for (const urlId of pick.urlIds) used.add(urlId)
      if (pick.slot === 'grid') {
        const quote = await prisma.quote.findUnique({
          where: { id: filed.id },
          select: { imageUrl: true, links: true },
        })
        return {
          handle: bot.handle,
          slot: pick.slot,
          quoteId: filed.id,
          pictures: quote ? oldeQuotePictures(quote).length : undefined,
          via: pick.via,
        }
      }
      return { handle: bot.handle, slot: pick.slot, quoteId: filed.id }
    }
    if (forced) return { handle: bot.handle, slot, skipped: lastSkip }
    slot = nextQueueSlotAfter(slot)
  }
  return { handle: bot.handle, slot, skipped: lastSkip }
}

/** Pick one radio. `random` is injectable so tests can pin a face. */
export function pickRandomQueueHandle(random: () => number = Math.random): ArchiveBotHandle {
  const index = Math.min(
    QUEUE_HANDLES.length - 1,
    Math.max(0, Math.floor(random() * QUEUE_HANDLES.length)),
  )
  return QUEUE_HANDLES[index]
}

/**
 * One drip for the 10-minute cadence: a single draft from a random radio.
 * Does not reshuffle the rest of the desk.
 */
export async function tickQueueRandom(
  random: () => number = Math.random,
): Promise<QueueTickResult | { skipped: string }> {
  const pending = await pendingQueueCount()
  if (pending >= QUEUE_DRIP_CAP) return { skipped: 'full' }
  const handle = pickRandomQueueHandle(random)
  const bot = ARCHIVE_BOTS.find(row => row.handle === handle)
  if (!bot) return { skipped: 'missing_bot' }
  if ((await pendingQueueCount(bot.handle)) >= QUEUE_MAX_PER_HANDLE) {
    return { handle: bot.handle, slot: 'words', skipped: 'full' }
  }
  const used = await claimedQueueUrlIds()
  return tickQueueOne(bot, used)
}

/**
 * Opening dump: rotate radios until the desk has `target` drafts.
 * `batch` caps one API round so the page can loop without timing out.
 */
export async function seedArchiveQueue(opts: {
  target?: number
  batch?: number
  handle?: ArchiveBotHandle
  slot?: ArchiveSlot
} = {}): Promise<QueueTickResult[]> {
  const target = Math.max(1, opts.target ?? QUEUE_SEED_TARGET)
  const pending = await pendingQueueCount()
  const want = Math.min(opts.batch ?? queueSeedRoom(pending, target), queueSeedRoom(pending, target))
  if (want <= 0) return []
  const used = await claimedQueueUrlIds()
  const counts = await pendingQueueBySlot()
  const results: QueueTickResult[] = []
  const bots = opts.handle
    ? ARCHIVE_BOTS.filter(bot => bot.handle === opts.handle)
    : [...ARCHIVE_BOTS]
  if (!bots.length) return results
  let botIndex = 0
  let idle = 0
  for (let n = 0; n < want && idle < bots.length * QUEUE_SLOTS.length; ) {
    const bot = bots[botIndex % bots.length]
    botIndex += 1
    const slot = opts.slot ?? thinnestQueueSlot(counts)
    const result = await tickQueueOne(bot, used, slot ? { slot } : {})
    results.push(result)
    if (result.skipped || result.error) {
      idle += 1
      continue
    }
    idle = 0
    n += 1
    if (result.slot) counts[result.slot] = (counts[result.slot] ?? 0) + 1
  }
  return results
}

/**
 * File more private drafts. `upToTarget` dumps to QUEUE_SEED_TARGET;
 * otherwise adds `perHandle` (capped at QUEUE_MAX_PER_HANDLE). `slot` forces
 * every tick (CLIP grids for the desk).
 */
export async function fillArchiveQueue(opts: {
  perHandle?: number
  handle?: ArchiveBotHandle
  slot?: ArchiveSlot
  upToTarget?: boolean
  batch?: number
} = {}): Promise<QueueTickResult[]> {
  if (opts.upToTarget) {
    return seedArchiveQueue({
      handle: opts.handle,
      slot: opts.slot,
      batch: opts.batch,
    })
  }
  const batch = Math.max(1, opts.perHandle ?? 1)
  const used = await claimedQueueUrlIds()
  const results: QueueTickResult[] = []
  const bots = opts.handle
    ? ARCHIVE_BOTS.filter(bot => bot.handle === opts.handle)
    : [...ARCHIVE_BOTS]
  for (const bot of bots) {
    const pending = await pendingQueueCount(bot.handle)
    const rounds = queueFillRounds(pending, { perHandle: batch })
    for (let round = 0; round < rounds; round++) {
      const result = await tickQueueOne(bot, used, { slot: opts.slot })
      results.push(result)
      if (result.skipped || result.error) break
    }
  }
  await mixQueueTimestamps()
  return results
}

/**
 * Pull every live radio post into the private queue so the radios
 * start empty and Pieratt can approve or delete from one desk.
 * Already-queued drafts are left alone.
 */
export async function parkArchiveBotPostsInQueue() {
  const profiles = await prisma.userProfile.findMany({
    where: {
      OR: QUEUE_HANDLES.flatMap(handle => oldeProfileSlugWhere(handle)),
    },
    select: { id: true, slug: true, username: true },
  })
  const seen = new Set<number>()
  const results: { handle: ArchiveBotHandle; count: number }[] = []
  for (const profile of profiles) {
    const handle = canonicalOldeAiHandle(profile.slug || profile.username)
    if (!handle || seen.has(profile.id)) continue
    seen.add(profile.id)
    const updated = await prisma.quote.updateMany({
      where: {
        userProfileId: profile.id,
        NOT: {
          visibility: 'private',
          queueFrom: { in: QUEUE_FROM_VALUES },
        },
      },
      data: {
        visibility: 'private',
        queueFrom: handle,
      },
    })
    results.push({ handle, count: updated.count })
  }
  return results
}

export async function publishQueueQuote(quoteId: number, as: string = QUEUE_OWNER_HANDLE) {
  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    select: { id: true, visibility: true, queueFrom: true },
  })
  if (!quote || quote.visibility !== 'private' || !quote.queueFrom) {
    return { ok: false as const, error: 'not_queue', status: 404 }
  }
  const handle = as.trim() || QUEUE_OWNER_HANDLE
  const owner = await loadPoster(handle)
  if (!owner) return { ok: false as const, error: 'missing_profile', status: 500 }
  await prisma.quote.update({
    where: { id: quoteId },
    data: {
      userId: owner.user.id,
      userProfileId: owner.profile.id,
      visibility: 'public',
      queueFrom: null,
      createdAt: new Date(),
    },
  })
  await prisma.quote.updateMany({
    where: { replyToId: quoteId, visibility: 'private' },
    data: { visibility: 'public' },
  })
  await prisma.archiveQueueClaim.updateMany({
    where: { quoteId, status: 'pending' },
    data: { status: 'posted' },
  })
  invalidateOldeFeedCatalog()
  return { ok: true as const, id: quoteId, as }
}

export function queueFromForRecall(slug?: string | null, username?: string | null): string {
  return canonicalOldeQueuePostAs(slug || username) ?? QUEUE_OWNER_HANDLE
}

/** Pull a live public post back onto the private suggestion desk. */
export async function recallQuoteToQueue(quoteId: number) {
  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    select: {
      id: true,
      visibility: true,
      queueFrom: true,
      userProfile: { select: { slug: true, username: true } },
    },
  })
  if (!quote || quote.visibility !== 'public') {
    return { ok: false as const, error: 'not_public', status: 404 }
  }
  const queueFrom = queueFromForRecall(quote.userProfile?.slug, quote.userProfile?.username)
  await prisma.quote.update({
    where: { id: quoteId },
    data: {
      visibility: 'private',
      queueFrom,
    },
  })
  await prisma.quote.updateMany({
    where: { replyToId: quoteId, visibility: 'public' },
    data: { visibility: 'private' },
  })
  invalidateOldeFeedCatalog()
  return { ok: true as const, id: quoteId, queueFrom }
}

export async function rejectQueueQuote(quoteId: number) {
  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    select: { id: true, visibility: true, queueFrom: true },
  })
  if (!quote || quote.visibility !== 'private' || !quote.queueFrom) {
    return { ok: false as const, error: 'not_queue', status: 404 }
  }
  await prisma.quote.deleteMany({ where: { replyToId: quoteId } })
  await prisma.archiveQueueClaim.updateMany({
    where: { quoteId, status: 'pending' },
    data: { status: 'deleted' },
  })
  await prisma.quote.delete({ where: { id: quoteId } })
  return { ok: true as const }
}

async function fileQueueReplacement(
  claim: { slot?: string | null; handle?: string | null } | null,
  createdAt?: Date,
) {
  const used = await claimedQueueUrlIds()
  const preferred = canonicalOldeAiHandle(claim?.handle)
  const bots = [
    ...ARCHIVE_BOTS.filter(bot => bot.handle === preferred),
    ...ARCHIVE_BOTS.filter(bot => bot.handle !== preferred),
  ]
  const slot = queueReplaceSlot(claim?.slot)
  let filed: QueueTickResult | undefined
  for (const bot of bots) {
    filed = await tickQueueOne(bot, used, slot ? { slot } : {})
    if (filed.quoteId) break
  }
  if (!filed?.quoteId && slot) {
    for (const bot of bots) {
      filed = await tickQueueOne(bot, used)
      if (filed.quoteId) break
    }
  }
  const next = filed ?? { handle: bots[0]?.handle ?? QUEUE_HANDLES[0], slot: slot ?? 'words', skipped: 'empty' }
  if (next.quoteId && createdAt) {
    await prisma.quote.update({
      where: { id: next.quoteId },
      data: { createdAt },
    })
  }
  return next
}

/**
 * Yes: publish, then file another from the same desk into the same
 * mosaic hole (same createdAt so sort order does not jump).
 */
export async function approveQueueDraft(quoteId: number, as: string = QUEUE_OWNER_HANDLE) {
  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    select: { createdAt: true },
  })
  const claim = await prisma.archiveQueueClaim.findFirst({
    where: { quoteId },
    select: { slot: true, handle: true },
  })
  const published = await publishQueueQuote(quoteId, as)
  if (!published.ok) return published
  const replaced = await fileQueueReplacement(claim, quote?.createdAt)
  return { ...published, replaced }
}

/**
 * No: drop the draft and file another from the same archive desk
 * so the mosaic hole fills immediately.
 */
export async function replaceQueueDraft(quoteId: number) {
  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    select: { createdAt: true },
  })
  const claim = await prisma.archiveQueueClaim.findFirst({
    where: { quoteId },
    select: { slot: true, handle: true },
  })
  const rejected = await rejectQueueQuote(quoteId)
  if (!rejected.ok) return rejected
  const replaced = await fileQueueReplacement(claim, quote?.createdAt)
  return { ok: true as const, replaced }
}

/** If a queue draft is deleted through the ordinary quote API, keep the claim. */
export async function markQueueClaimsDeleted(quoteId: number) {
  await prisma.archiveQueueClaim.updateMany({
    where: { quoteId, status: 'pending' },
    data: { status: 'deleted' },
  })
}

/**
 * Undo every waiting draft. Pending claims go with them so those
 * archive URLs can be filed again as single front-page posts.
 * Posted / deleted claims stay consumed.
 */
export async function clearPendingQueueDrafts() {
  const quotes = await prisma.quote.findMany({
    where: QUEUE_WHERE,
    select: { id: true },
  })
  const ids = quotes.map(quote => quote.id)
  if (ids.length) {
    await prisma.quote.deleteMany({ where: { replyToId: { in: ids } } })
    await prisma.archiveQueueClaim.deleteMany({ where: { quoteId: { in: ids } } })
    await prisma.quote.deleteMany({ where: { id: { in: ids } } })
  }
  await prisma.archiveQueueClaim.deleteMany({ where: { status: 'pending' } })
  return ids.length
}

/**
 * Drop pending drafts and file a fresh opening dump.
 */
export async function rebootArchiveQueue() {
  await clearPendingQueueDrafts()
  return fillArchiveQueue({ upToTarget: true })
}

/** Scatter pending drafts so the desk is not one radio in a row. */
export async function mixQueueTimestamps() {
  const quotes = await prisma.quote.findMany({
    where: QUEUE_WHERE,
    select: { id: true },
    orderBy: { id: 'asc' },
  })
  const mixed = oldeQueueTimestampMix(quotes.map(quote => quote.id))
  for (const row of mixed) {
    await prisma.quote.update({
      where: { id: row.id },
      data: { createdAt: row.createdAt },
    })
  }
  return mixed.length
}
