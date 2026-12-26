import 'server-only'
import { promises as fs } from 'fs'
import os from 'os'
import path from 'path'
import { unstable_cache } from 'next/cache'
import { getArtifactAdminActor } from '@/lib/artifactAuth'
import { prisma } from '@/lib/prisma'
import {
  isOldeImageUrl,
  oldePostFeatureStills,
  oldeYoutubePoster,
  oldeYoutubeVideoId,
  parseOldeLinks,
} from '@/lib/oldeLinks'
import { immortalRatio } from '@/lib/immortalMeasure'
import { IMMORTAL_BOOKS, IMMORTAL_QUOTES } from '@/lib/immortalQuotes'
import { IMMORTAL_RATIOS, IMMORTAL_SEED_DAYS } from '@/lib/immortalSeed'
import {
  IMMORTAL_AUTO_FROM,
  immortalDayOf,
  immortalDayShift,
  immortalLayoutOf,
  immortalLayoutRefs,
  immortalRecordOf,
  immortalSchedule,
  withImmortalRecord,
  type ImmortalItem,
  type ImmortalLayout,
  type ImmortalRecord,
  type ImmortalRef,
} from '@/lib/immortalShared'

/** The house profile: where the editor's record is kept. */
const HOUSE = 1

/* Who may edit. */

/**
 * Whether the reader is the editor: a site admin. On a machine that is
 * not production, `IMMORTAL_DEV_EDITOR=1` stands in for signing in, so
 * the editor's tools can be tried locally.
 */
export async function immortalEditor() {
  if (process.env.NODE_ENV !== 'production' && process.env.IMMORTAL_DEV_EDITOR === '1') return true
  return Boolean(await getArtifactAdminActor())
}

/* The editor's record. */

/**
 * Off production the record is a file in the temp folder, never the
 * database: a local machine is often wired to the live database, and
 * trying the editor's tools there must not rearrange the real site.
 */
const LOCAL = process.env.NODE_ENV !== 'production'
const LOCAL_FILE = path.join(os.tmpdir(), 'immortal-local-record.json')

async function readHistory(): Promise<unknown> {
  if (LOCAL) {
    try {
      return JSON.parse(await fs.readFile(LOCAL_FILE, 'utf8'))
    } catch {
      return []
    }
  }
  const house = await prisma.userProfile.findUnique({ where: { id: HOUSE }, select: { imageHistory: true } })
  return house?.imageHistory ?? []
}

export async function readImmortalRecord(): Promise<ImmortalRecord> {
  return immortalRecordOf(await readHistory())
}

/** Change the record and save it. Everything else kept beside it is left as it was. */
export async function changeImmortalRecord(change: (record: ImmortalRecord) => ImmortalRecord) {
  const history = await readHistory()
  const next = change(immortalRecordOf(history))
  const saved = withImmortalRecord(history, next)
  if (LOCAL) await fs.writeFile(LOCAL_FILE, JSON.stringify(saved))
  else await prisma.userProfile.update({ where: { id: HOUSE }, data: { imageHistory: saved as object[] } })
  return next
}

/* Posts and passages, as the page shows them. */

/** A post the page can draw on: public, and neither a reply nor a repost. */
const POOL = { visibility: 'public', replyToId: null, repostOfId: null } as const

const SELECT = {
  id: true,
  text: true,
  comment: true,
  imageUrl: true,
  links: true,
  author: { select: { name: true } },
  work: { select: { title: true } },
} as const

type Row = {
  id: number
  text: string
  comment: string | null
  imageUrl: string | null
  links: unknown
  author: { name: string } | null
  work: { title: string } | null
}

function host(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return ''
  }
}

/** One Wvrld post as the page shows it: a film, a picture, a passage, or a link, in that order of claim. */
export function immortalItemOf(row: Row): ImmortalItem {
  const links = parseOldeLinks(row.links)
  const base = { ref: row.id, key: String(row.id), work: '', youtube: null, clip: null, image: null, ratio: null } as const
  const said = row.text.trim() || row.comment?.trim() || ''

  const film = links.find(link => oldeYoutubeVideoId(link.url))
  if (film) {
    return {
      ...base,
      type: 'video',
      text: film.title?.trim() || said,
      by: film.creator?.trim() || 'YouTube',
      href: film.url,
      image: oldeYoutubePoster(film.url, film),
      youtube: oldeYoutubeVideoId(film.url),
    }
  }

  const pages = links.filter(link => !isOldeImageUrl(link.url))
  const from = pages[0] ?? null

  // A post on X that carried a clip is a film too: the clip itself, over its still.
  const clipped = pages.find(link => link.tweet?.video)
  if (clipped?.tweet?.video) {
    return {
      ...base,
      type: 'video',
      text: clipped.tweet.text.trim() || said,
      by: `@${clipped.tweet.handle}`,
      href: clipped.url,
      image: clipped.tweet.poster ?? null,
      clip: clipped.tweet.video,
    }
  }

  // Its picture: its own, or the first on the post it points at (X, Instagram, Tumblr).
  const picture = oldePostFeatureStills(row)[0] ?? null
  if (picture) {
    return {
      ...base,
      type: 'image',
      text: said,
      by: from?.tweet?.handle ? `@${from.tweet.handle}` : from ? host(from.url) : '',
      href: from?.url ?? links.find(link => link.source)?.source ?? null,
      image: picture,
      ratio: IMMORTAL_RATIOS[row.id] ?? null,
    }
  }

  // A post on X with no picture is what its author said.
  if (from?.tweet?.text?.trim()) {
    return {
      ...base,
      type: 'quote',
      text: from.tweet.text.trim(),
      by: from.tweet.name || `@${from.tweet.handle}`,
      href: from.url,
    }
  }

  if (row.text.trim() && (row.author || !from)) {
    return {
      ...base,
      type: 'quote',
      text: row.text.trim(),
      by: row.author?.name ?? '',
      work: row.work?.title ?? '',
      href: from?.url ?? `/quote/${row.id}`,
    }
  }

  return {
    ...base,
    type: 'link',
    text: from?.title?.trim() || said || (from ? host(from.url) : ''),
    by: from ? host(from.url) : '',
    href: from?.url ?? `/quote/${row.id}`,
    image: from?.image ?? null,
  }
}

/** A passage from the list, by its ref (`k12`). */
export function immortalPassage(ref: string): ImmortalItem | null {
  const quote = IMMORTAL_QUOTES[Number(ref.slice(1))]
  const book = quote && IMMORTAL_BOOKS[quote.book]
  if (!quote || !book) return null
  return {
    ref,
    key: ref,
    type: 'quote',
    text: quote.text,
    by: book.by,
    work: book.work,
    href: book.href,
    image: null,
    ratio: null,
    clip: null,
    youtube: null,
  }
}

/**
 * The items for some refs, by key. One that is gone (a post deleted or
 * made private) is left out. With `measure`, a picture whose shape was
 * never written down is measured, so the columns can be dealt level.
 */
export async function immortalItems(refs: ImmortalRef[], measure = false): Promise<Record<string, ImmortalItem>> {
  const items: Record<string, ImmortalItem> = {}
  const ids = refs.filter((ref): ref is number => typeof ref === 'number')
  const rows = ids.length ? await prisma.quote.findMany({ where: { id: { in: ids }, ...POOL }, select: SELECT }) : []
  for (const row of rows) items[String(row.id)] = immortalItemOf(row)
  for (const ref of refs) {
    const passage = typeof ref === 'string' ? immortalPassage(ref) : null
    if (passage) items[ref] = passage
  }
  if (measure) {
    await Promise.all(Object.values(items).map(async item => {
      if (item.type === 'image' && item.image && item.ratio === null) item.ratio = await immortalRatio(item.image)
    }))
  }
  return items
}

/* A day's page. */

const SEEDED = new Set(Object.values(IMMORTAL_SEED_DAYS).flat().map(String))

/**
 * Every post a page can take by rule, oldest first, with the day it was
 * made: the pictures and the films. A post that is only words or a link
 * waits in the queue for an editor to choose it. Read afresh every few
 * minutes; a day draws only on the days before it, so nothing is missed.
 */
const pool = unstable_cache(
  async () => {
    const rows = await prisma.quote.findMany({ where: POOL, select: { ...SELECT, createdAt: true }, orderBy: { id: 'asc' } })
    return rows
      .filter(row => ['image', 'video'].includes(immortalItemOf(row).type))
      .map(row => ({ id: row.id, day: immortalDayOf(row.createdAt) }))
  },
  ['immortal-pool'],
  { revalidate: 300 },
)

/** The pages made by rule, from the first of them up to a day. */
async function scheduled(upTo: string) {
  if (upTo < IMMORTAL_AUTO_FROM) return new Map<string, ImmortalRef[]>()
  return immortalSchedule(await pool(), IMMORTAL_QUOTES.length, SEEDED, upTo)
}

export type ImmortalDayPage = {
  day: string
  layout: ImmortalLayout
  items: Record<string, ImmortalItem>
  /** Whether an editor has set this day; otherwise it is a starter page or made by rule. */
  edited: boolean
}

/**
 * One day's page: as an editor set it, else its starter page, else by
 * rule. Whatever is deleted from the site, gone from Wvrld, or set by
 * an editor on some other day is left off.
 */
export async function loadImmortalDay(day: string): Promise<ImmortalDayPage> {
  const record = await readImmortalRecord()
  const held = new Set(record.held.map(String))
  const set = record.days[day]
  if (set) {
    const items = await immortalItems(immortalLayoutRefs(set), true)
    const here = (ref: ImmortalRef) => !held.has(String(ref)) && Boolean(items[String(ref)])
    const layout = {
      feature: set.feature !== null && here(set.feature) ? set.feature : null,
      columns: set.columns.map(column => column.filter(here)),
    }
    return { day, layout, items, edited: true }
  }
  const elsewhere = new Set(Object.values(record.days).flatMap(layout => immortalLayoutRefs(layout)).map(String))
  const refs = (IMMORTAL_SEED_DAYS[day] ?? (await scheduled(day)).get(day) ?? [])
    .filter(ref => !held.has(String(ref)) && !elsewhere.has(String(ref)))
  const items = await immortalItems(refs, true)
  const layout = immortalLayoutOf(refs.map(ref => items[String(ref)]).filter(Boolean))
  return { day, layout, items, edited: false }
}

/**
 * Where everything stands: for each ref, the day whose page it is on,
 * as far as some weeks ahead. An editor's days first, then the starter
 * days, then the rule.
 */
export async function immortalWhereabouts(today: string) {
  const record = await readImmortalRecord()
  const where = new Map<string, string>()
  for (const [day, layout] of Object.entries(record.days)) {
    for (const ref of immortalLayoutRefs(layout)) where.set(String(ref), day)
  }
  const later = (pages: Iterable<[string, ImmortalRef[]]>) => {
    for (const [day, refs] of pages) {
      if (record.days[day]) continue
      for (const ref of refs) if (!where.has(String(ref))) where.set(String(ref), day)
    }
  }
  later(Object.entries(IMMORTAL_SEED_DAYS))
  later(await scheduled(immortalDayShift(today, 90)))
  return { where, held: new Set(record.held.map(String)) }
}

export type ImmortalQueued = { item: ImmortalItem; on: string | null; held: boolean }

/** A screenful of the queue: posts newest first, or passages in the order of their list. */
export async function immortalQueue(kind: 'media' | 'quotes', before: number | null, today: string) {
  const { where, held } = await immortalWhereabouts(today)
  const queued = (item: ImmortalItem): ImmortalQueued => ({ item, on: where.get(item.key) ?? null, held: held.has(item.key) })
  if (kind === 'quotes') {
    const from = before ?? 0
    const items: ImmortalQueued[] = []
    for (let nth = from; nth < Math.min(from + 60, IMMORTAL_QUOTES.length); nth++) {
      const passage = immortalPassage(`k${nth}`)
      if (passage) items.push(queued(passage))
    }
    const next = from + 60 < IMMORTAL_QUOTES.length ? from + 60 : null
    return { items, next }
  }
  const rows = await prisma.quote.findMany({
    where: { ...POOL, ...(before ? { id: { lt: before } } : {}) },
    select: SELECT,
    orderBy: { id: 'desc' },
    take: 48,
  })
  return { items: rows.map(row => queued(immortalItemOf(row))), next: rows.length === 48 ? rows[rows.length - 1].id : null }
}

/** Whether a ref names something that can go on a page. */
export async function immortalExists(ref: ImmortalRef) {
  if (typeof ref === 'string') return Boolean(immortalPassage(ref))
  return Boolean(await prisma.quote.findFirst({ where: { id: ref, ...POOL }, select: { id: true } }))
}

/* The lists at the foot of the page. */

export type ImmortalResources = {
  books: { by: string; work: string; href: string }[]
  people: { handle: string }[]
  sites: { host: string }[]
}

/** Places everything comes through, which say nothing about taste. */
const PLATFORMS = /(^|\.)(x|twitter|t|twimg|cloudinary|instagram|amazon|youtube|youtu|spotify|chatgpt|apple|google|tumblr)\.(com|co|be)$|^share\.google$/

/**
 * Three lists read out of what has been kept: the books with the most
 * marked passages, the people on X whose posts were saved most often
 * (the members' own accounts aside), and the sites linked to most, the
 * big platforms aside. Equal counts go to the more recent. Worked out
 * once a day.
 */
export const immortalResources = unstable_cache(
  async (): Promise<ImmortalResources> => {
    const books = [...IMMORTAL_BOOKS].sort((a, b) => b.count - a.count).slice(0, 20)
      .map(book => ({ by: book.by, work: book.work, href: book.href }))
    const [rows, members] = await Promise.all([
      prisma.quote.findMany({ where: POOL, select: { links: true }, orderBy: { id: 'desc' } }),
      prisma.userProfile.findMany({ select: { slug: true } }),
    ])
    const ours = new Set(members.map(member => member.slug.toLowerCase()))
    // A Map keeps the order things were first seen in, newest first, and a sort keeps it among equals.
    const people = new Map<string, { handle: string; count: number }>()
    const sites = new Map<string, number>()
    for (const row of rows) {
      for (const link of parseOldeLinks(row.links)) {
        if (link.tweet?.handle) {
          const key = link.tweet.handle.toLowerCase()
          if (ours.has(key)) continue
          const person = people.get(key) ?? { handle: link.tweet.handle, count: 0 }
          person.count++
          people.set(key, person)
        } else if (!isOldeImageUrl(link.url)) {
          const at = host(link.url)
          if (at && !PLATFORMS.test(at)) sites.set(at, (sites.get(at) ?? 0) + 1)
        }
      }
    }
    return {
      books,
      people: [...people.values()].sort((a, b) => b.count - a.count).slice(0, 20).map(person => ({ handle: person.handle })),
      sites: [...sites.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([at]) => ({ host: at })),
    }
  },
  ['immortal-resources-3'],
  { revalidate: 60 * 60 * 24 },
)
