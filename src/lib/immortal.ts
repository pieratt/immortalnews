import 'server-only'
import { promises as fs } from 'fs'
import os from 'os'
import path from 'path'
import { unstable_cache } from 'next/cache'
import { getArtifactAdminActor } from '@/lib/artifactAuth'
import { prisma } from '@/lib/prisma'
import {
  isOldeImageUrl,
  oldeInstagramShortcode,
  oldePostFeatureStills,
  oldeYoutubePoster,
  oldeYoutubeVideoId,
  parseOldeLinks,
  type OldeLink,
} from '@/lib/oldeLinks'
import { immortalInstagramSaid, immortalOpening, immortalTumblrBy } from '@/lib/immortalBylines'
import { immortalColorOrder, immortalHue, IMMORTAL_HUES, type ImmortalHue } from '@/lib/immortalColor'
import { immortalFooterOf } from '@/lib/immortalFooter'
import { immortalPortalItems } from '@/lib/immortalSyndicate'
import { immortalSigned } from '@/lib/immortalFaces'
import { immortalDated } from '@/lib/immortalDated'
import { immortalMadeAt } from '@/lib/immortalMade'
import { immortalColor, immortalLook, immortalRatio } from '@/lib/immortalMeasure'
import { IMMORTAL_BOOKS, IMMORTAL_QUOTES } from '@/lib/immortalQuotes'
import { IMMORTAL_SAID } from '@/lib/immortalSaid'
import { IMMORTAL_RATIOS, IMMORTAL_SEED_DAYS } from '@/lib/immortalSeed'
import { IMMORTAL_POST_COLORS } from '@/lib/immortalTags'
import { immortalAlike } from '@/lib/immortalLook'
import { IMMORTAL_POST_LOOKS } from '@/lib/immortalLooks'
import { IMMORTAL_THEMES, immortalThemesOf } from '@/lib/immortalThemes'
import {
  IMMORTAL_AUTO_FROM,
  IMMORTAL_LAUNCH,
  IMMORTAL_TODAY_MOST,
  immortalAdded,
  immortalByHand,
  immortalDateOf,
  immortalDayOf,
  immortalDayShift,
  immortalEvened,
  immortalNative,
  immortalNotToday,
  immortalTodayed,
  isImmortalPortal,
  immortalLayoutOf,
  immortalLayoutRefs,
  immortalMingled,
  immortalPortalled,
  immortalRecordOf,
  immortalRecordOut,
  immortalRecordSet,
  immortalRecordWithout,
  immortalSchedule,
  immortalWidened,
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

/** The day something was made, in New York. */
const immortalMadeOn = (made: string) => (made.length === 10 ? made : immortalDateOf(new Date(made)))

function host(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return ''
  }
}

/** What someone said on X, whole, less the short links X hangs on the end for a picture. */
function tweetWords(text: string) {
  return text.replace(/(?:\s*(?:https:\/\/t\.co|pic\.twitter\.com)\/\w+)+\s*$/, '').trim()
}

/** Who said it there: their name, their @, and their picture. */
function tweetBy(tweet: { name: string; handle: string; avatar: string | null }) {
  return { by: tweet.name?.trim() || `@${tweet.handle}`, handle: tweet.handle || null, avatar: tweet.avatar ?? null }
}

/**
 * Who posted a picture, wherever that was, and what they said with it.
 * On X that is everything they said; under an Instagram or a Tumblr
 * picture, where it can run on, how it begins. Null for a site that
 * does not say.
 */
function signed(link: OldeLink | null, source: string | null) {
  if (link?.tweet?.handle) return { ...tweetBy(link.tweet), text: tweetWords(link.tweet.text) }
  const code = link ? oldeInstagramShortcode(link.url)?.code : undefined
  if (link && code) {
    const told = immortalInstagramSaid(link.title, link.description)
    const found = IMMORTAL_SAID[code]
    const handle = link.instagram?.handle || told.handle || found?.handle || ''
    if (!handle) return { by: host(link.url), handle: null, avatar: link.instagram?.avatar ?? null, text: '' }
    return {
      by: told.name || found?.name || link.instagram?.name || handle,
      handle,
      avatar: link.instagram?.avatar ?? null,
      text: immortalOpening(told.text || found?.text || ''),
    }
  }
  const blog = immortalTumblrBy(link?.url ?? source ?? '')
  if (blog) return { by: blog.name, handle: blog.handle, avatar: blog.avatar, text: immortalOpening(link?.page?.text ?? '') }
  return null
}

/** One Wvrld post as the page shows it: a film, a picture, a passage, or a link, in that order of claim. */
export function immortalItemOf(row: Row): ImmortalItem {
  const item = shownAs(row)
  return { ...item, made: immortalMadeAt(item.href) }
}

function shownAs(row: Row): ImmortalItem {
  const links = parseOldeLinks(row.links)
  const base = {
    ref: row.id, key: String(row.id), work: '', youtube: null, clip: null, image: null, ratio: null, handle: null, avatar: null,
  } as const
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
      text: tweetWords(clipped.tweet.text) || said,
      ...tweetBy(clipped.tweet),
      href: clipped.url,
      image: clipped.tweet.poster ?? null,
      clip: clipped.tweet.video,
    }
  }

  // Its picture: its own, or the first on the post it points at (X, Instagram, Tumblr).
  const picture = oldePostFeatureStills(row)[0] ?? null
  if (picture) {
    const source = links.find(link => link.source)?.source ?? null
    const who = signed(from, source)
    return {
      ...base,
      type: 'image',
      ...(who ?? { by: from ? host(from.url) : '' }),
      text: who?.text || said,
      href: from?.url ?? source,
      image: picture,
      ratio: IMMORTAL_RATIOS[row.id] ?? null,
    }
  }

  // A post on X with no picture is what its author said.
  if (from?.tweet?.text?.trim()) {
    return {
      ...base,
      type: 'quote',
      text: tweetWords(from.tweet.text),
      ...tweetBy(from.tweet),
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
    handle: null,
    avatar: null,
    image: null,
    ratio: null,
    clip: null,
    youtube: null,
  }
}

/**
 * The items for some refs, by key. One that is gone (a post deleted or
 * made private) is left out. With `measure`, a picture whose shape was
 * never written down is measured, so the columns can be dealt level,
 * and a post filed without its author's face or words gets them. With
 * `day`, one saved about then whose date its address does not tell is
 * asked for it.
 */
export async function immortalItems(refs: ImmortalRef[], measure = false, day: string | null = null): Promise<Record<string, ImmortalItem>> {
  const items: Record<string, ImmortalItem> = {}
  const ids = refs.filter((ref): ref is number => typeof ref === 'number')
  const rows = ids.length ? await prisma.quote.findMany({ where: { id: { in: ids }, ...POOL }, select: { ...SELECT, createdAt: true } }) : []
  await Promise.all(rows.map(async row => {
    const item = immortalItemOf(row)
    items[String(row.id)] = item
    // What was made on a day cannot have been saved before it.
    if (day && !item.made && immortalDayShift(immortalDayOf(row.createdAt), 1) >= day) item.made = await immortalDated(item.href)
  }))
  for (const ref of refs) {
    const passage = typeof ref === 'string' ? immortalPassage(ref) : null
    if (passage) items[ref] = passage
  }
  if (measure) {
    await immortalSigned(Object.values(items))
    await Promise.all(Object.values(items).map(async item => {
      if (item.type === 'image' && item.image && item.ratio === null) item.ratio = await immortalRatio(item.image)
    }))
  }
  return items
}

/* A day's page. */

type Listed = {
  id: number
  /** The day it was made, by the page's clock. */
  day: string
  type: ImmortalItem['type']
  /** Where it is from, as the queue names it: `@someone`, a site, a channel. */
  source: string
  /** When what it holds was first put up, where that is known: not when it was saved here. */
  made: string | null
  /** Its picture, where its color or its look has yet to be read. */
  image: string | null
}

/**
 * Every post there is, oldest first, with what the rule and the queue
 * need to know of it. Read afresh every few minutes; a day draws only
 * on the days before it, so nothing is missed.
 */
const catalog = unstable_cache(
  async (): Promise<Listed[]> => {
    const rows = await prisma.quote.findMany({ where: POOL, select: { ...SELECT, createdAt: true }, orderBy: { id: 'asc' } })
    // A film's or an article's date has to be asked for, and only a day's own things want one: so only the latest are.
    const lately = Date.now() - 2 * 24 * 60 * 60 * 1000
    return Promise.all(rows.map(async row => {
      const item = immortalItemOf(row)
      const pictured = item.type === 'image' || item.type === 'video'
      return {
        id: row.id,
        day: immortalDayOf(row.createdAt),
        type: item.type,
        // Someone on X by name; everything from Instagram together, as few there are posted from twice.
        source: item.href && oldeInstagramShortcode(item.href) ? 'instagram.com' : item.handle ? `@${item.handle}` : item.by,
        made: item.made ?? (row.createdAt.getTime() > lately ? await immortalDated(item.href) : null),
        image: pictured && !(IMMORTAL_POST_COLORS[row.id] && IMMORTAL_POST_LOOKS[row.id]) ? item.image : null,
      }
    }))
  },
  ['immortal-catalog-4'],
  { revalidate: 300 },
)

/**
 * The posts a page can take by rule: the pictures and the films. A post
 * that is only words or a link waits in the queue for an editor to choose it.
 */
async function pool() {
  return (await catalog()).filter(post => post.type === 'image' || post.type === 'video')
}

/**
 * The posts that are a day's own, by day: put up that very day,
 * wherever they were, and saved here before the next day's page went
 * out. Not one deleted from the site, nor taken off the day by an
 * editor, nor set on a later one.
 */
async function natives(record: ImmortalRecord) {
  const held = new Set(record.held.map(String))
  const last = new Map<string, string>()
  for (const [day, layout] of Object.entries(record.days)) {
    for (const ref of immortalLayoutRefs(layout)) if ((last.get(String(ref)) ?? '') < day) last.set(String(ref), day)
  }
  const days = new Map<string, ImmortalRef[]>()
  for (const post of await catalog()) {
    if (!post.made || held.has(String(post.id))) continue
    const day = immortalMadeOn(post.made)
    if (day < IMMORTAL_LAUNCH || post.day > day || (last.get(String(post.id)) ?? '') > day) continue
    if (record.days[day]?.off?.some(ref => String(ref) === String(post.id))) continue
    const mine = days.get(day) ?? []
    if (mine.length < IMMORTAL_TODAY_MOST) days.set(day, [...mine, post.id])
  }
  return days
}

/** The pages made by rule, from the first of them up to a day, given what has been set and deleted. */
async function scheduled(upTo: string, record: ImmortalRecord) {
  if (upTo < IMMORTAL_AUTO_FROM) return new Map<string, ImmortalRef[]>()
  const set: Record<string, ImmortalRef[]> = {}
  for (const [day, layout] of Object.entries(record.days)) set[day] = immortalLayoutRefs(layout)
  // A starter day that is written down is counted by what is on it, like any other.
  const taken = new Set(Object.entries(IMMORTAL_SEED_DAYS).filter(([day]) => !set[day]).flatMap(([, refs]) => refs.map(String)))
  for (const refs of (await natives(record)).values()) for (const ref of refs) taken.add(String(ref))
  const posts = (await pool()).map(post => ({ id: post.id, day: post.day, still: post.type === 'image' }))
  return immortalSchedule(posts, IMMORTAL_QUOTES.length, taken, upTo, set, new Set(record.held.map(String)))
}

export type ImmortalDayPage = {
  day: string
  layout: ImmortalLayout
  items: Record<string, ImmortalItem>
  /** Whether an editor has set this day; otherwise it is a starter page or made by rule. */
  edited: boolean
}

/**
 * One day's page: as it was set (by an editor, or written down as it
 * went out), else its starter page, else by rule. Whatever is deleted
 * from the site or gone from Wvrld is left off. What was made on the
 * day itself is on it, together (`today`). The house's other sites
 * are put among its columns, unless it is wanted `bare`; `patience` is
 * how long to wait for them, in ms.
 */
export async function loadImmortalDay(
  day: string,
  given?: ImmortalRecord,
  { bare = false, patience }: { bare?: boolean; patience?: number } = {},
): Promise<ImmortalDayPage> {
  const record = given ?? (await readImmortalRecord())
  const own = (await natives(record)).get(day) ?? []
  const [page, more, portals] = await Promise.all([
    dayAsSet(day, record),
    immortalItems(own, true, day),
    bare ? [] : immortalPortalItems(day, immortalFooterOf(record.footer), patience),
  ])
  const items = { ...page.items, ...more, ...Object.fromEntries(portals.map(item => [item.key, item])) }
  return { ...page, items, layout: immortalPortalled(immortalTodayed(page.layout, items, day, own, !page.edited), items) }
}

async function dayAsSet(day: string, record: ImmortalRecord): Promise<ImmortalDayPage> {
  const held = new Set(record.held.map(String))
  const set = record.days[day]
  if (set) {
    const items = await immortalItems(immortalLayoutRefs(set), true, day)
    const here = (ref: ImmortalRef) => isImmortalPortal(ref) || (!held.has(String(ref)) && Boolean(items[String(ref)]))
    const edited = immortalByHand(record, day)
    if (!edited && set.wide === undefined) {
      // Written down by the rule before pages were set as they are now: the same things, set afresh.
      const refs = immortalLayoutRefs(set).filter(ref => here(ref) && !isImmortalPortal(ref))
      const [posts, passages] = [refs.filter(ref => typeof ref === 'number'), refs.filter(ref => typeof ref === 'string')]
      const order: ImmortalRef[] = typeof refs[0] === 'number' ? immortalMingled<ImmortalRef>(posts, passages) : immortalMingled<ImmortalRef>(passages, posts)
      return { day, layout: immortalLayoutOf(order.map(ref => items[String(ref)])), items, edited }
    }
    const layout = {
      feature: set.feature !== null && here(set.feature) ? set.feature : null,
      wide: set.wide && here(set.wide.ref) ? set.wide : null,
      columns: set.columns.map(column => column.filter(here)),
      ...(set.today ? { today: set.today.filter(here) } : {}),
      ...(set.off ? { off: set.off } : {}),
    }
    return { day, layout: immortalWidened(layout, items), items, edited }
  }
  // A starter page gives up whatever an editor has since put on a day of their own.
  const elsewhere = new Set(Object.values(record.days).flatMap(layout => immortalLayoutRefs(layout)).map(String))
  const refs = (IMMORTAL_SEED_DAYS[day]?.filter(ref => !elsewhere.has(String(ref))) ?? (await scheduled(day, record)).get(day) ?? [])
    .filter(ref => !held.has(String(ref)))
  const items = await immortalItems(refs, true, day)
  const layout = immortalLayoutOf(refs.map(ref => items[String(ref)]).filter(Boolean))
  return { day, layout, items, edited: false }
}

/**
 * The daily job: write down, as it stands, the page of every day that
 * has gone out and was not yet written down. After that a page stays as
 * it was, whatever is posted, deleted or rearranged later; but for what
 * was made on the day itself, which goes on arriving until the next
 * page is out, and is written down then. Safe to run
 * any number of times. Answers with the days it stamped.
 */
export async function immortalPutOut(now = new Date()) {
  const today = immortalDayOf(now)
  const stamped: string[] = []
  for (let day = IMMORTAL_LAUNCH; day <= today; day = immortalDayShift(day, 1)) {
    const record = await readImmortalRecord()
    if (record.out[day]) continue
    const page = await loadImmortalDay(day, record, { patience: 20_000 })
    await changeImmortalRecord(latest => immortalRecordOut(latest, day, page.layout, now.toISOString()))
    stamped.push(day)
  }
  // Yesterday's own things, now that there will be no more of them.
  const eve = immortalDayShift(today, -1)
  const before = await readImmortalRecord()
  const set = before.days[eve]
  if (set) {
    const { layout } = await loadImmortalDay(eve, before, { patience: 20_000 })
    if (JSON.stringify(layout.today ?? []) !== JSON.stringify(set.today ?? [])) {
      await changeImmortalRecord(latest => (
        JSON.stringify(latest.days[eve]) === JSON.stringify(set) ? { ...latest, days: { ...latest.days, [eve]: layout } } : latest
      ))
    }
  }
  // Tomorrow's links and cover are read a day early, so its first reader finds them there.
  await loadImmortalDay(immortalDayShift(today, 1), undefined, { patience: 20_000 })
  return { today, stamped }
}

/**
 * Where everything stands: for each ref, the day whose page it is on,
 * as far as some weeks ahead. The days that are set first, then the
 * starter days, then the rule.
 */
export async function immortalWhereabouts(today: string) {
  const record = await readImmortalRecord()
  const where = new Map<string, string>()
  // In order, so that of two days a thing stands on, the later is the one named.
  for (const [day, layout] of Object.entries(record.days).sort(([a], [b]) => (a < b ? -1 : 1))) {
    for (const ref of immortalLayoutRefs(layout)) where.set(String(ref), day)
  }
  const later = (pages: Iterable<[string, ImmortalRef[]]>) => {
    for (const [day, refs] of pages) {
      if (record.days[day]) continue
      for (const ref of refs) if (!where.has(String(ref))) where.set(String(ref), day)
    }
  }
  for (const [day, refs] of await natives(record)) for (const ref of refs) if (!where.has(String(ref))) where.set(String(ref), day)
  later(Object.entries(IMMORTAL_SEED_DAYS))
  later(await scheduled(immortalDayShift(today, 60), record))
  return { where, held: new Set(record.held.map(String)) }
}

/* The editor's queue. */

export type ImmortalQueued = { item: ImmortalItem; on: string | null; held: boolean; themes: string[] }

export type ImmortalQueueAsk = {
  kind: 'media' | 'quotes'
  /** Only what carries this theme. */
  theme: string | null
  /** Only pictures of this color. */
  hue: ImmortalHue | null
  /** Only what is from here: `@someone` or a site for a post, a book's place in the list for a passage. */
  source: string | null
  /** Pictures through the spectrum, in place of newest first. */
  byColor: boolean
  /** A post: the pictures most like its picture, the most alike first, whatever else is asked. */
  like: number | null
  /** How many to pass over: where the last screenful ended. */
  from: number
}

const SCREEN = 48

/** The colors of the pictures, by post. One never measured is measured now, a few at a time, and kept. */
async function colors(posts: Listed[]) {
  const known = new Map<number, string>()
  const unknown: Listed[] = []
  for (const post of posts) {
    const color = IMMORTAL_POST_COLORS[post.id]
    if (color) known.set(post.id, color)
    else if (post.image) unknown.push(post)
  }
  await Promise.all(unknown.slice(-40).map(async post => {
    const color = await immortalColor(post.image!)
    if (color) known.set(post.id, color)
  }))
  return known
}

/** How the pictures look, by post. One never read is read now, a few at a time, and kept. */
async function looks(posts: Listed[]) {
  const known = new Map<number, string>()
  const unknown: Listed[] = []
  for (const post of posts) {
    const look = IMMORTAL_POST_LOOKS[post.id]
    if (look) known.set(post.id, look)
    else if (post.image) unknown.push(post)
  }
  await Promise.all(unknown.slice(-40).map(async post => {
    const look = await immortalLook(post.image!)
    if (look) known.set(post.id, look)
  }))
  return known
}

/**
 * A screenful of the queue: pictures and films newest first (or through
 * the spectrum), or the passages in the order of their list; narrowed,
 * if asked, to a theme, a color, or where they are from. Or, asked for
 * what is like one picture: that picture, then every other, the most
 * like it first.
 */
export async function immortalQueue(ask: ImmortalQueueAsk, today: string) {
  const { where, held } = await immortalWhereabouts(today)
  const queued = (item: ImmortalItem): ImmortalQueued => ({
    item, on: where.get(item.key) ?? null, held: held.has(item.key), themes: immortalThemesOf(item.ref),
  })
  const carries = (ref: ImmortalRef) => !ask.theme || immortalThemesOf(ref).includes(ask.theme)

  if (ask.kind === 'quotes') {
    const book = ask.source === null ? null : Number(ask.source)
    const refs: string[] = []
    IMMORTAL_QUOTES.forEach((quote, nth) => {
      if ((book === null || quote.book === book) && carries(`k${nth}`)) refs.push(`k${nth}`)
    })
    const items = refs.slice(ask.from, ask.from + SCREEN).map(immortalPassage).filter((item): item is ImmortalItem => Boolean(item)).map(queued)
    return { items, next: ask.from + SCREEN < refs.length ? ask.from + SCREEN : null, total: refs.length }
  }

  if (ask.like !== null) {
    const pictured = (await catalog()).filter(post => post.type === 'image' || post.type === 'video')
    const look = await looks(pictured)
    const known = (post: Listed) => ({ look: look.get(post.id) ?? null, themes: immortalThemesOf(post.id), source: post.source })
    const one = pictured.find(post => post.id === ask.like)
    if (!one || !look.has(one.id)) return { items: [], next: null, total: 0 }
    const mine = known(one)
    const ranked = pictured
      .filter(post => post.id !== one.id && look.has(post.id))
      .map(post => ({ id: post.id, apart: immortalAlike(mine, known(post)) }))
      .sort((a, b) => a.apart - b.apart || b.id - a.id)
    const ids = [one.id, ...ranked.map(post => post.id)].slice(ask.from, ask.from + SCREEN)
    const items = await immortalItems(ids)
    return {
      items: ids.map(id => items[String(id)]).filter(Boolean).map(queued),
      next: ask.from + SCREEN < ranked.length + 1 ? ask.from + SCREEN : null,
      total: ranked.length + 1,
    }
  }

  let posts = (await catalog()).filter(post => carries(post.id) && (ask.source === null || post.source === ask.source))
  if (ask.hue || ask.byColor) {
    const color = await colors(posts)
    posts = posts.filter(post => color.has(post.id) && (!ask.hue || immortalHue(color.get(post.id)!) === ask.hue))
    posts.sort((a, b) => immortalColorOrder(color.get(a.id)!) - immortalColorOrder(color.get(b.id)!) || b.id - a.id)
  } else {
    posts.reverse()
  }
  const ids = posts.slice(ask.from, ask.from + SCREEN).map(post => post.id)
  const items = await immortalItems(ids)
  return {
    items: ids.map(id => items[String(id)]).filter(Boolean).map(queued),
    next: ask.from + SCREEN < posts.length ? ask.from + SCREEN : null,
    total: posts.length,
  }
}

export type ImmortalFacets = {
  /** The themes, with how many pictures and how many passages carry each. */
  themes: { id: string; name: string; media: number; quotes: number }[]
  /** How many pictures there are of each color. */
  hues: { hue: ImmortalHue; count: number }[]
  /** Where the posts are from, the most often first: those with three or more. */
  sources: { source: string; count: number }[]
  /** The books, the most marked first. */
  books: { source: string; name: string; count: number }[]
}

/** What the queue can be narrowed to, and how much there is of each. */
export async function immortalFacets(): Promise<ImmortalFacets> {
  const posts = await catalog()
  const media = new Map<string, number>()
  const quotes = new Map<string, number>()
  const sources = new Map<string, number>()
  const hues = new Map<ImmortalHue, number>()
  for (const post of posts) {
    for (const theme of immortalThemesOf(post.id)) media.set(theme, (media.get(theme) ?? 0) + 1)
    if (post.source) sources.set(post.source, (sources.get(post.source) ?? 0) + 1)
    const color = IMMORTAL_POST_COLORS[post.id]
    if (color) hues.set(immortalHue(color), (hues.get(immortalHue(color)) ?? 0) + 1)
  }
  const books = new Map<number, number>()
  IMMORTAL_QUOTES.forEach((quote, nth) => {
    for (const theme of immortalThemesOf(`k${nth}`)) quotes.set(theme, (quotes.get(theme) ?? 0) + 1)
    books.set(quote.book, (books.get(quote.book) ?? 0) + 1)
  })
  return {
    themes: IMMORTAL_THEMES.map(theme => ({ ...theme, media: media.get(theme.id) ?? 0, quotes: quotes.get(theme.id) ?? 0 })),
    hues: IMMORTAL_HUES.map(hue => ({ hue, count: hues.get(hue) ?? 0 })),
    sources: [...sources].filter(([, count]) => count >= 3).sort((a, b) => b[1] - a[1]).map(([source, count]) => ({ source, count })),
    books: [...books].sort((a, b) => b[1] - a[1]).map(([book, count]) => ({
      source: String(book), name: `${IMMORTAL_BOOKS[book].work}, ${IMMORTAL_BOOKS[book].by}`, count,
    })),
  }
}

/* The feed. */

/** The last so many days that have a page, newest first, each with its page. */
export async function immortalLatestDays(many: number, now = new Date()) {
  const today = immortalDayOf(now)
  const record = await readImmortalRecord()
  const days: string[] = []
  for (let day = today; day >= IMMORTAL_LAUNCH && days.length < many; day = immortalDayShift(day, -1)) days.push(day)
  return Promise.all(days.map(day => loadImmortalDay(day, record, { bare: true })))
}

/**
 * Put a post or a passage on a day's page, keeping the rest of the page
 * as it stands (so adding to one made by rule keeps what the rule put
 * there). It comes off any other coming day it was set on; a page that
 * has already gone out keeps it. If it had been deleted, it is back.
 */
export async function immortalPutOn(day: string, ref: ImmortalRef, today: string) {
  const [page, added] = await Promise.all([loadImmortalDay(day), immortalItems([ref], true, day)])
  const items = { ...page.items, ...added }
  await changeImmortalRecord(record => {
    const cleared = immortalRecordWithout(record, ref, today < day ? today : day)
    const stands = immortalTodayed(immortalWidened(immortalByHand(cleared, day) ? cleared.days[day] : page.layout, items), items, day, [], false)
    const asked = { ...stands, ...(stands.off ? { off: stands.off.filter(other => String(other) !== String(ref)) } : {}) }
    const put = immortalRecordSet(cleared, day, immortalAdded(asked, ref, items, immortalNative(items[String(ref)], day)))
    return { ...put, held: put.held.filter(other => String(other) !== String(ref)) }
  })
}

/**
 * Take a thing off a day's page and leave the rest, evened up. It is
 * not deleted: another day may have it. Answers with the day it is on
 * now, if the rule or an editor has it on one.
 */
export async function immortalTakeOff(day: string, ref: ImmortalRef, today: string) {
  const page = await loadImmortalDay(day)
  await changeImmortalRecord(record => {
    const stands = immortalTodayed(immortalByHand(record, day) ? record.days[day] : page.layout, page.items, day, [], false)
    return immortalRecordSet(record, day, immortalEvened(immortalWidened(immortalNotToday(stands, ref), page.items), page.items))
  })
  return (await immortalWhereabouts(today)).where.get(String(ref)) ?? null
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
}

/**
 * Two lists read out of what has been kept: the books with the most
 * marked passages, and the people on X whose posts were saved most
 * often (the members' own accounts aside). Equal counts go to the more
 * recent. Worked out once a day.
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
    for (const row of rows) {
      for (const link of parseOldeLinks(row.links)) {
        if (link.tweet?.handle) {
          const key = link.tweet.handle.toLowerCase()
          if (ours.has(key)) continue
          const person = people.get(key) ?? { handle: link.tweet.handle, count: 0 }
          person.count++
          people.set(key, person)
        }
      }
    }
    return {
      books,
      people: [...people.values()].sort((a, b) => b.count - a.count).slice(0, 20).map(person => ({ handle: person.handle })),
    }
  },
  ['immortal-resources-4'],
  { revalidate: 60 * 60 * 24 },
)
