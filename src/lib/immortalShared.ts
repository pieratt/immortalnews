/**
 * IMMORTAL (`/`, `/immortal`): a front page for beauty and wisdom, in
 * the manner of the Drudge Report. Five plain columns of passages,
 * pictures and films, with one feature set across the first two. A page
 * is one day: today's is the front page, and each earlier day keeps its
 * own (`/immortal/2026-12-25`).
 *
 * What is on a day's page is decided in this order:
 *
 *   1. what an editor has set for that day, if anything;
 *   2. for the first four days, the starter pages (`immortalSeed`);
 *   3. otherwise, by rule (`immortalSchedule`): eight Wvrld posts and
 *      fifteen passages a day, so a new page makes itself every morning.
 *
 * Whichever it was, what was made on the day itself (a post on X or
 * Instagram put up that morning, and saved here while the page was up)
 * is on it, together at the head of a column under TODAY.
 *
 * A day's page goes out at eleven in the morning, New York time; until
 * then the day before's is still the front page. As it goes out, a
 * daily job writes it down as it stands, so that it stays as it was.
 *
 * What is set is one record on the house profile's `imageHistory`:
 *
 *   { type: 'immortal',
 *     days: { '2026-12-27': { feature: 1308, columns: [[…], […], […], […]] } },
 *     held: [641, 'k12'],
 *     out:  { '2026-12-27': '2026-12-27T16:04:11.000Z' },
 *     auto: ['2026-12-27'] }
 *
 * `held` is what the editor has deleted from the site: it is on no page.
 * The Wvrld post itself is never touched. `out` is when each page went
 * out, and `auto` the days whose page the rule made (an editor's change
 * to one takes it off that list).
 *
 * Everything in this file runs on the server and in the browser alike.
 */

import type { ImmortalPortal } from './immortalPortals'

/** What a thing on the page is known by: a Wvrld post's id, or a passage's place in `immortalQuotes` (`k12`). */
export type ImmortalRef = number | string

export function isImmortalRef(value: unknown): value is ImmortalRef {
  if (typeof value === 'number') return Number.isInteger(value) && value > 0
  return typeof value === 'string' && (/^k\d{1,6}$/.test(value) || isImmortalPortal(value))
}

/**
 * The house's other sites, each of which has a place in every day's
 * columns (`ImmortalPortal`). They are known by these, are on every
 * page unless an editor has taken them off the site, and are no post.
 */
export const IMMORTAL_PORTAL_REFS = ['gfe', 'daywreckers', 'bca'] as const
export type ImmortalPortalId = (typeof IMMORTAL_PORTAL_REFS)[number]

export function isImmortalPortal(ref: unknown): ref is ImmortalPortalId {
  return (IMMORTAL_PORTAL_REFS as readonly unknown[]).includes(ref)
}

export type ImmortalType = 'quote' | 'image' | 'video' | 'link' | 'portal'

export type ImmortalItem = {
  ref: ImmortalRef
  /** The ref as a string, for keys and lookups. */
  key: string
  type: ImmortalType
  /** A passage, a caption, or a headline. */
  text: string
  /** Who said it, made it, or published it. */
  by: string
  /** For a post on X: its author's name there, without the @, and their picture. */
  handle: string | null
  avatar: string | null
  /** The book or work a passage is from. */
  work: string
  /** Where a click goes. */
  href: string | null
  /** A picture: the item itself, or a film's still. */
  image: string | null
  /** The picture's height over its width, where that is known. */
  ratio: number | null
  /** A film kept as a file (a clip from a post on X), which plays in place. */
  clip: string | null
  /** The YouTube id, for a film that plays in place. */
  youtube: string | null
  /** When it was first put up, wherever that was: a moment, or only a day. Null where nothing says (`immortalMade.ts`). */
  made?: string | null
  /** What one of the house's other sites shows that day. */
  portal?: ImmortalPortal
}

/* Days. */

/** The page's clock is New York's, and a day's page goes out at this hour of its morning. */
const ZONE = 'America/New_York'
export const IMMORTAL_HOUR = 11
/** The same, as the page says it. */
export const IMMORTAL_HOUR_SAID = '11AM ET'

/** The day the site opened, which is the first there is a page for; and the first day made by rule. */
export const IMMORTAL_LAUNCH = '2026-12-26'
export const IMMORTAL_AUTO_FROM = '2026-12-27'

/** How many days the nav reaches back, today included; and how far ahead an editor's reaches. */
export const IMMORTAL_NAV_DAYS = 7
export const IMMORTAL_AHEAD = 3
/** The furthest ahead an editor can open and set a page, in days. */
export const IMMORTAL_AHEAD_MOST = 30

function clock(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(date)
  const part = (type: string) => parts.find(each => each.type === type)?.value ?? ''
  return { day: `${part('year')}-${part('month')}-${part('day')}`, hour: Number(part('hour')) }
}

/**
 * The day whose page a moment belongs to, as `2026-12-26`: the day in
 * New York, or the one before it until that morning's page is out.
 */
export function immortalDayOf(date: Date) {
  const { day, hour } = clock(date)
  return hour < IMMORTAL_HOUR ? immortalDayShift(day, -1) : day
}

/** The calendar's day in New York at a moment, whatever the hour. */
export function immortalDateOf(date: Date) {
  return clock(date).day
}

/**
 * Whether a thing was made on a day: put up that day, by the calendar
 * in New York, wherever it was put up. When it was saved here is
 * nothing to do with it.
 */
export function immortalNative(item: ImmortalItem | undefined, day: string) {
  if (!item?.made) return false
  return (item.made.length === 10 ? item.made : immortalDateOf(new Date(item.made))) === day
}

/** The moment a day's page goes out. */
export function immortalOutAt(day: string) {
  // New York is four or five hours behind Greenwich; whichever makes it the hour there.
  for (const behind of [4, 5]) {
    const at = new Date(`${day}T${String(IMMORTAL_HOUR + behind).padStart(2, '0')}:00:00Z`)
    const there = clock(at)
    if (there.day === day && there.hour === IMMORTAL_HOUR) return at
  }
  return new Date(`${day}T${String(IMMORTAL_HOUR + 5).padStart(2, '0')}:00:00Z`)
}

/** The moment the next page goes out. */
export function immortalNextOut(now: Date) {
  return immortalOutAt(immortalDayShift(immortalDayOf(now), 1))
}

/** How many days running there has been a page, up to and counting this one. */
export function immortalRun(day: string) {
  const days = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${IMMORTAL_LAUNCH}T12:00:00Z`)) / 86_400_000)
  return Math.max(0, days + 1)
}

/** `16h 42m`, or `42m`: how long until a moment. */
export function immortalWait(until: Date, now: Date) {
  const minutes = Math.max(0, Math.ceil((until.getTime() - now.getTime()) / 60_000))
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours}h ${String(minutes % 60).padStart(2, '0')}m` : `${minutes}m`
}

export function isImmortalDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

/** The day so many days after this one (before it, for a negative number). */
export function immortalDayShift(day: string, by: number) {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + by)
  return date.toISOString().slice(0, 10)
}

/** `Today`, `Tomorrow`, or `Fri, Dec 25`. */
export function immortalDayLabel(day: string, today: string) {
  if (day === today) return 'Today'
  if (day === immortalDayShift(today, 1)) return 'Tomorrow'
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
    .format(new Date(`${day}T12:00:00Z`))
}

/** What a day's own things are headed: `Today`, or once its page has had its day, `Saturday`. */
export function immortalDayName(day: string, today: string) {
  if (day >= today) return 'Today'
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' }).format(new Date(`${day}T12:00:00Z`))
}

/** `December 26`. */
export function immortalDayDate(day: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric' }).format(new Date(`${day}T12:00:00Z`))
}

/** `Saturday, December 26, 2026`. */
export function immortalDayFull(day: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
    .format(new Date(`${day}T12:00:00Z`))
}

/** Whether there is a page for this day: any day from the first to today, and for an editor the days ahead. */
export function immortalDayOpen(day: string, today: string, editor: boolean) {
  if (!isImmortalDay(day) || day < IMMORTAL_LAUNCH) return false
  return day <= (editor ? immortalDayShift(today, IMMORTAL_AHEAD_MOST) : today)
}

/** The days in the nav, newest first: today and the few before it; for an editor, the next few as well. */
export function immortalNavDays(today: string, editor: boolean) {
  const days: string[] = []
  for (let by = editor ? IMMORTAL_AHEAD : 0; by > -IMMORTAL_NAV_DAYS; by--) {
    const day = immortalDayShift(today, by)
    if (day >= IMMORTAL_LAUNCH) days.push(day)
  }
  return days
}

export function immortalDayPath(day: string, today: string) {
  return day === today ? '/' : `/immortal/${day}`
}

/** The day after a page's and the day before it, for the way on at its foot. Null where there is none a reader can open. */
export function immortalTurns(day: string, today: string) {
  const [newer, older] = [immortalDayShift(day, 1), immortalDayShift(day, -1)]
  return { newer: newer <= today ? newer : null, older: older >= IMMORTAL_LAUNCH ? older : null }
}

/* A page's layout. */

/** How many columns the page is set in. */
export const IMMORTAL_COLUMNS = 5

/**
 * How many columns the page stands in, by how wide the window is: at
 * most so many px, so many columns. Wider than the last, all of them.
 * One means the columns fall away and the page is read straight down.
 * The stylesheet's breaks are these.
 */
export const IMMORTAL_NARROW: readonly (readonly [number, number])[] = [[620, 1], [820, 2], [1240, 3]]

/** The columns a picture two columns wide can begin at: the first two (under the feature), the next two, or the last two. */
export const IMMORTAL_WIDE_AT = [0, 2, 3] as const

/** Which of those a picture standing in this column would begin at. */
export function immortalWideAt(column: number) {
  return column < 2 ? 0 : column === 2 ? 2 : 3
}

/**
 * Where everything on a day's page stands: one feature across the first
 * two columns, a picture two columns wide, and the columns. There is
 * always a picture two columns wide, if there is a picture: it is the
 * feature, or else it is `wide`, at the head of two of the columns
 * (`immortalWidened`). A page set before there was such a thing has no
 * `wide` at all, which is how it is known.
 */
export type ImmortalLayout = {
  feature: ImmortalRef | null
  wide?: { ref: ImmortalRef; column: number } | null
  columns: ImmortalRef[][]
  /**
   * What was made on the day itself, under a heading that says so, at
   * the head of a column (`immortalTodayAt`). A page whose things have
   * not yet been sorted for it has no `today` at all.
   */
  today?: ImmortalRef[]
  /** What an editor has taken off the day, so that being made on it does not bring it back. */
  off?: ImmortalRef[]
}

/** The most the day's own things may be, before the rest are left for another day. */
export const IMMORTAL_TODAY_MOST = 8

/**
 * The column the day's own things are at the head of: one with nothing
 * across its top, so they are always at the top of the page. In fewer
 * columns, the last of three and the first of two.
 */
export function immortalTodayAt(wide: { column: number } | null | undefined, count = IMMORTAL_COLUMNS) {
  if (count < IMMORTAL_COLUMNS) return count === 3 ? 2 : 0
  return wide?.column === 2 ? 4 : 2
}

export function immortalEmptyLayout(): ImmortalLayout {
  return { feature: null, wide: null, columns: Array.from({ length: IMMORTAL_COLUMNS }, () => []) }
}

/**
 * Read a layout from stored or posted JSON: every column the page has,
 * every ref once. Null if it is not one. A page set when there were
 * fewer columns keeps what it had where it was, and the columns it
 * lacks are filled from the foot of the longest, one thing at a time,
 * until each holds its share.
 */
export function immortalCleanLayout(value: unknown): ImmortalLayout | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as { feature?: unknown; wide?: unknown; columns?: unknown; today?: unknown; off?: unknown }
  if (!Array.isArray(raw.columns)) return null
  const seen = new Set<string>()
  const once = (ref: unknown): ref is ImmortalRef => {
    if (!isImmortalRef(ref) || seen.has(String(ref))) return false
    seen.add(String(ref))
    return true
  }
  const feature = once(raw.feature) ? raw.feature : null
  const across = raw.wide as { ref?: unknown; column?: unknown } | null | undefined
  const wide = across && typeof across === 'object' && once(across.ref)
    ? { ref: across.ref, column: immortalWideAt(Number(across.column) || 0) }
    : null
  const today = Array.isArray(raw.today) ? { today: raw.today.filter((ref: unknown): ref is ImmortalRef => !isImmortalPortal(ref) && once(ref)) } : {}
  const off = Array.isArray(raw.off) && raw.off.length ? { off: raw.off.filter(isImmortalRef) } : {}
  const given = raw.columns.length
  const columns = Array.from({ length: IMMORTAL_COLUMNS }, (_, nth) => {
    const column: unknown = (raw.columns as unknown[])[nth]
    return Array.isArray(column) ? column.filter(once) : []
  })
  const share = Math.floor(columns.reduce((sum, column) => sum + column.length, 0) / IMMORTAL_COLUMNS)
  for (let nth = Math.max(1, given); nth < IMMORTAL_COLUMNS; nth++) {
    while (columns[nth].length < share) {
      const before = columns.slice(0, nth)
      const most = Math.max(...before.map(column => column.length))
      const from = before.map(column => column.length).lastIndexOf(most)
      columns[nth].unshift(columns[from].pop() as ImmortalRef)
    }
  }
  return { feature, ...(raw.wide === undefined ? {} : { wide }), columns, ...today, ...off }
}

/**
 * Everything on a page, in page order: the day's own things, the
 * feature, the picture two columns wide, then the columns read across,
 * a row at a time. On a one-column screen this is the page.
 */
export function immortalLayoutRefs(layout: ImmortalLayout): ImmortalRef[] {
  const refs: ImmortalRef[] = [...(layout.today ?? []), ...(layout.feature === null ? [] : [layout.feature])]
  if (layout.wide) refs.push(layout.wide.ref)
  const rows = Math.max(0, ...layout.columns.map(column => column.length))
  for (let row = 0; row < rows; row++) {
    for (const column of layout.columns) if (row < column.length) refs.push(column[row])
  }
  return refs
}

/**
 * A page read straight down, on a screen too narrow for its columns:
 * what is across the top first, then the passages and the rest spread
 * evenly among each other, each in page order. The columns' own heads
 * may all be passages, which read down one column would be a wall.
 * The day's own things are not in it: they stand together, over it all.
 */
export function immortalReading(layout: ImmortalLayout, items: Record<string, ImmortalItem>): ImmortalRef[] {
  const refs = immortalLayoutRefs({ ...layout, today: [] })
  const top = refs.splice(0, (layout.feature === null ? 0 : 1) + (layout.wide ? 1 : 0))
  const said = refs.filter(ref => items[String(ref)]?.type === 'quote')
  const others = refs.filter(ref => items[String(ref)]?.type !== 'quote')
  const last = top.length ? items[String(top[top.length - 1])] : undefined
  return [...top, ...(last?.type === 'quote' ? immortalMingled(others, said) : immortalMingled(said, others))]
}

/** A passage or a picture can be the feature. A film or a link cannot. */
export function immortalCanFeature(item: ImmortalItem) {
  return item.type === 'quote' || (item.type === 'image' && Boolean(item.image))
}

/** A link's address the way it is said aloud: no scheme, no www, no slash on the end. */
export function immortalBareUrl(href: string) {
  return href.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '')
}

/**
 * About how wide a column's contents are, in px, between what they are
 * at full width (292) and in a smaller window (243 at 1440); and the
 * space around a thing. For the sums below only.
 */
const WIDE = 266
const AROUND = 36

/**
 * About how tall an item stands in a column, in px. Only for dealing
 * items out so the columns end near level: nothing is sized by it.
 * A picture is as wide as its column; where its shape is not known it
 * is taken to be a little taller than it is wide. `wide` is the width
 * of what is in a column, where that is known to differ from the usual.
 */
export function immortalHeight(item: ImmortalItem, wide = WIDE) {
  const across = Math.max(12, Math.round(44 * wide / 290))
  // Each line someone broke counts, and a wide character (kana, kanji) counts as two.
  const lines = (text: string) => text.trim().split('\n').reduce((sum, line) => {
    const chars = Array.from(line).reduce((count, char) => count + (char > '\u2e7f' ? 2 : 1), 0)
    return sum + Math.max(1, Math.ceil(chars / across))
  }, 0) * 21
  if (item.portal) return Math.round(portalHeight(item.portal, wide)) + AROUND
  const credit = 24
  if (item.type === 'video') return Math.round(wide * 9 / 16) + (item.clip && item.text ? lines(item.text) + 8 : 0) + credit + AROUND
  if (item.type === 'image') {
    return Math.round(wide * (item.ratio ?? 1.25)) + (item.text ? lines(item.text) + 8 : 0) + credit + AROUND
  }
  if (item.type === 'link') return (item.image ? Math.round(wide * 0.69) : 0) + lines(item.text) + credit + AROUND
  return lines(item.text) + credit + AROUND
}

/** The same for a window onto another site: its name on a line or two, then what it shows. The stylesheet's sums. */
function portalHeight(portal: ImmortalPortal, wide: number) {
  const lines = (text: string, each: number, tall: number) => (text ? Math.max(1, Math.ceil(text.length * each / wide)) * tall : 0)
  const head = (portal.id === 'daywreckers' ? 1 : 2) * wide * 0.082 + 52
  if (portal.id === 'bca') return head + wide * (portal.ratio ?? 1.5) + 10 + lines(portal.title, 7, 21)
  if (portal.id === 'gfe') {
    const { first, rows } = portal.wall
    return head + wide / first.ratio + rows.reduce((sum, row) => sum + 6 + wide / row.ratio, 0)
      + 10 + lines(portal.name, 7, 21) + 4 + lines(portal.about, 6, 17) + 21
  }
  return head + portal.links.reduce((sum, link) => (
    sum + (link.image ? wide / 1.9 + 8 : 0) + lines(immortalBareUrl(link.href), 7.4, 21) + lines(link.title, 6, 17) + 12
  ), 0) + 18 * (portal.links.length - 1)
}

/** About how tall the feature stands across its two columns: a passage in large type, or a picture twice as wide. */
export function immortalFeatureHeight(item: ImmortalItem) {
  const credit = 30
  if (item.type === 'image') return Math.round((2 * WIDE + 44) * (item.ratio ?? 0.75)) + credit + AROUND
  return Math.max(1, Math.ceil(item.text.trim().length / 36)) * 40 + credit + AROUND + 16
}

/** About how tall the day's own things stand, under their heading. */
export function immortalTodayHeight(today: ImmortalItem[], wide = WIDE) {
  return today.length ? wide * 0.07 + 52 + today.reduce((sum, item) => sum + immortalHeight(item, wide), 0) : 0
}

/** How much is over each column before anything is in it: the feature over the first two, a wide picture over its own two, the day's own things over theirs. */
export function immortalTops(feature: ImmortalItem | null, wide: ImmortalItem | null = null, column = 0, today: ImmortalItem[] = []) {
  const theirs = immortalTodayAt(wide ? { column } : null)
  return Array.from({ length: IMMORTAL_COLUMNS }, (_, nth) => (
    (feature && nth < 2 ? immortalFeatureHeight(feature) : 0)
    + (wide && (nth === column || nth === column + 1) ? immortalFeatureHeight(wide) : 0)
    + (nth === theirs ? immortalTodayHeight(today) : 0)
  ))
}

/** Whether a thing is a picture, which can stand two columns wide. A film or a link cannot. */
export function immortalPictured(item: ImmortalItem | undefined) {
  return item !== undefined && item.type === 'image' && Boolean(item.image)
}

/** The picture to stand two columns wide: the first that is not much taller than it is wide, else the least tall. */
function widest(items: ImmortalItem[]): ImmortalItem | null {
  const pictures = items.filter(immortalPictured)
  const tall = (item: ImmortalItem) => item.ratio ?? 1.25
  return pictures.find(item => tall(item) <= 1.1)
    ?? pictures.reduce<ImmortalItem | null>((least, item) => (least && tall(least) <= tall(item) ? least : item), null)
}

/** Each to the shortest so far of the columns named, in the order given. */
function deal(list: ImmortalItem[], into: ImmortalItem[][], tall: number[], among: number[]) {
  for (const item of list) {
    let to = among[0]
    for (const nth of among) if (tall[nth] < tall[to]) to = nth
    into[to].push(item)
    tall[to] += immortalHeight(item)
  }
}

/** A list in so many parts, in order, as near one size as they go. No part is empty. */
function parts<T>(list: T[], count: number): T[][] {
  const many = Math.min(count, list.length)
  const out: T[][] = []
  let at = 0
  for (let nth = 0; nth < many; nth++) {
    const size = Math.ceil((list.length - at) / (many - nth))
    out.push(list.slice(at, at + size))
    at += size
  }
  return out
}

/**
 * One column's passages set among the rest of what is in it: so many
 * together at most, with something else between one group and the
 * next. `first` says whether the column opens on a passage.
 */
export function immortalWoven(others: ImmortalItem[], passages: ImmortalItem[], together: number, first: boolean): ImmortalItem[] {
  const said = parts(passages, Math.ceil(passages.length / Math.max(1, together)))
  if (!said.length || !others.length) return [...others, ...said.flat()]
  // Something between each group and the next comes first; then something
  // over the first group, unless the column opens on it; then something under the last.
  let over = !first
  let under = true
  let places = said.length - 1 + (over ? 1 : 0) + 1
  if (others.length < places) { under = false; places-- }
  if (others.length < places && over) { over = false; places-- }
  const between = parts(others, Math.max(1, places))
  const out: ImmortalItem[] = []
  if (over) out.push(...(between.shift() ?? []))
  said.forEach((group, nth) => {
    out.push(...group)
    if (nth < said.length - 1 || under) out.push(...(between.shift() ?? []))
  })
  return [...out, ...between.flat()]
}

/**
 * The passages and the rest shared out among the columns, kept apart:
 * the rest first, one to every column before any has two, then each to
 * the shortest; then the passages, each to the shortest that has room
 * for it, `together` at a time. So no column is left to the passages
 * alone while there is a picture to give it. `tops` is how much is over
 * each column already; `among`, the columns to use, if not all.
 */
export function immortalShared(rest: ImmortalItem[], tops: number[], pour: boolean, together: number, among = tops.map((_, nth) => nth)) {
  const others: ImmortalItem[][] = tops.map(() => [])
  const passages: ImmortalItem[][] = tops.map(() => [])
  const tall = tops.slice()
  const pictured = rest.filter(item => item.type !== 'quote')
  const said = rest.filter(item => item.type === 'quote')
  if (pour) {
    // In the order given, down a column and on into the next: each column its share of them.
    const all = rest.reduce((sum, item) => sum + immortalHeight(item), 0)
    const theirs = pictured.reduce((sum, item) => sum + immortalHeight(item), 0)
    const level = (among.reduce((sum, nth) => sum + tops[nth], 0) + all) / among.length
    const share = (nth: number) => Math.max(0, level - tops[among[nth]]) * (all ? theirs / all : 0)
    let at = 0
    let held = 0
    pictured.forEach((item, nth) => {
      const height = immortalHeight(item)
      const left = pictured.length - nth
      while (at < among.length - 1 && others[among[at]].length > 0
        && (held + height / 2 > share(at) || left <= among.length - 1 - at)) {
        at++
        held = 0
      }
      others[among[at]].push(item)
      held += height
      tall[among[at]] += height
    })
  } else {
    pictured.slice(0, among.length).forEach((item, nth) => {
      others[among[nth]].push(item)
      tall[among[nth]] += immortalHeight(item)
    })
    deal(pictured.slice(among.length), others, tall, among)
  }
  // A column takes no more passages than what else is in it can part.
  for (const item of said) {
    const room = among.filter(nth => passages[nth].length < together * (others[nth].length + 1))
    deal([item], passages, tall, room.length ? room : among)
  }
  return { others, passages }
}

/**
 * What was shared out, brought nearer level: while it helps, one thing
 * goes to another column, or two change places. A column keeps one
 * thing at least that is not a passage, if it has one, and no more
 * passages than the rest can part.
 */
export function immortalLevelled(dealtOut: { others: ImmortalItem[][]; passages: ImmortalItem[][] }, tops: number[], together: number) {
  const others = dealtOut.others.map(column => column.slice())
  const passages = dealtOut.passages.map(column => column.slice())
  const height = (item: ImmortalItem | null) => (item ? immortalHeight(item) : 0)
  const tall = tops.map((top, nth) => top + [...others[nth], ...passages[nth]].reduce((sum, item) => sum + height(item), 0))
  for (let turn = 0; turn < 40; turn++) {
    let best: { kind: ImmortalItem[][]; from: number; to: number; give: ImmortalItem; take: ImmortalItem | null } | null = null
    let most = 1
    for (const kind of [others, passages]) {
      kind.forEach((column, from) => column.forEach(give => kind.forEach((into, to) => {
        if (to === from) return
        for (const take of [null, ...into]) {
          if (!take && kind === passages && into.length >= together * (others[to].length + 1)) continue
          if (!take && kind === others && (column.length < 2 || passages[from].length > together * column.length)) continue
          // What the exchange takes off the sum of the squares of the heights: the more, the nearer level.
          const change = height(give) - height(take)
          const gain = 2 * change * (tall[from] - tall[to] - change)
          if (gain > most) {
            most = gain
            best = { kind, from, to, give, take }
          }
        }
      })))
    }
    if (!best) break
    const { kind, from, to, give, take } = best as { kind: ImmortalItem[][]; from: number; to: number; give: ImmortalItem; take: ImmortalItem | null }
    if (take) {
      kind[from][kind[from].indexOf(give)] = take
      kind[to][kind[to].indexOf(take)] = give
    } else {
      kind[from] = kind[from].filter(item => item !== give)
      kind[to].push(give)
    }
    tall[from] -= height(give) - height(take)
    tall[to] += height(give) - height(take)
  }
  return { others, passages }
}

/**
 * Lay out a day's items, given in page order, where no editor has. The
 * feature is the first passage or picture, if one is among the first
 * few; it stands across the first two columns. If it is not a picture,
 * a picture stands two columns wide at the head of some other two, or
 * under it: which, the picture's own number decides. The rest are
 * shared out, so every column has a picture or a film while there are
 * enough, no more than two passages stand together, and the columns end
 * near level. Nothing is dropped.
 */
export function immortalLayoutOf(items: ImmortalItem[]): ImmortalLayout {
  const found = items.slice(0, IMMORTAL_COLUMNS).findIndex(immortalCanFeature)
  const feature = found >= 0 ? items[found] : null
  const wide = immortalPictured(feature ?? undefined) ? null : widest(items.filter(item => item !== feature))
  const column = wide ? IMMORTAL_WIDE_AT[immortalRank(wide.ref) % IMMORTAL_WIDE_AT.length] : 0
  const rest = items.filter(item => item !== feature && item !== wide)
  const tops = immortalTops(feature, wide, column)
  const { others, passages } = immortalLevelled(immortalShared(rest, tops, false, 2), tops, 2)
  return {
    feature: feature?.ref ?? null,
    wide: wide ? { ref: wide.ref, column } : null,
    columns: tops.map((_, nth) => {
      // Not a picture under a picture, nor a passage under a passage; and heads that differ along the top.
      const under = wide && (nth === column || nth === column + 1) ? wide : nth < 2 ? feature : null
      const first = under ? under.type !== 'quote' : nth % 2 === 1
      return immortalWoven(others[nth], passages[nth], 2, first).map(item => item.ref)
    }),
  }
}

/**
 * Things dealt in page order into any number of columns, so wide. Each
 * goes to the column that is shortest so far (the leftmost of equals),
 * each counted from under what is `over` it. Then the columns are
 * levelled: while it brings them nearer level, one thing moves to
 * another column or two change places, each keeping its turn within its
 * column.
 */
function dealt(rest: ImmortalItem[], over: number[], wide: number): ImmortalRef[][] {
  type Placed = { item: ImmortalItem; at: number }
  const columns: Placed[][] = over.map(() => [])
  const tall = over.slice()
  rest.forEach((item, at) => {
    const to = tall.indexOf(Math.min(...tall))
    columns[to].push({ item, at })
    tall[to] += immortalHeight(item, wide)
  })
  // Level them. Each turn, make the one move or exchange that leaves the
  // columns nearest level, until none brings them nearer.
  const height = (placed: Placed) => immortalHeight(placed.item, wide)
  const apart = (heights: number[]) => Math.max(...heights) - Math.min(...heights)
  const settle = (column: Placed[], placed: Placed) => {
    const before = column.findIndex(other => other.at > placed.at)
    column.splice(before < 0 ? column.length : before, 0, placed)
  }
  for (let turn = 0; turn < rest.length * 2; turn++) {
    let best: { from: number; nth: number; to: number; other: number } | null = null
    let least = apart(tall)
    columns.forEach((column, from) => {
      // A column's head stays where it is.
      column.forEach((placed, nth) => {
        if (nth === 0) return
        columns.forEach((into, to) => {
          if (to === from) return
          // Alone (-1), or in exchange for one of the other column's.
          for (let other = -1; other < into.length; other++) {
            if (other === 0 || (other > 0 && to < from)) continue
            const change = height(placed) - (other > 0 ? height(into[other]) : 0)
            const after = tall.slice()
            after[from] -= change
            after[to] += change
            if (apart(after) < least) {
              least = apart(after)
              best = { from, nth, to, other }
            }
          }
        })
      })
    })
    if (!best) break
    const { from, nth, to, other } = best as { from: number; nth: number; to: number; other: number }
    const [moved] = columns[from].splice(nth, 1)
    const [back] = other > 0 ? columns[to].splice(other, 1) : []
    settle(columns[to], moved)
    if (back) settle(columns[from], back)
    const change = height(moved) - (back ? height(back) : 0)
    tall[from] -= change
    tall[to] += change
  }
  return columns.map(column => column.map(placed => placed.item.ref))
}

/**
 * A day's page for a window too narrow for all its columns: the same
 * things in fewer columns, set afresh so the columns end near level.
 * Nothing is saved; it is how the page is shown.
 *
 * A passage across the top stays there. A picture does not: across two
 * columns of three or of two it would be most of the page, so it is one
 * more thing in a column, and so is one two columns wide elsewhere.
 *
 * The page as it was set is dealt out in page order. A shuffled page
 * (`poured`) is run down one column and on into the next instead, in
 * the order of its own columns, so what the shuffle stood together
 * stays together; it is cut where the cuts leave the columns nearest
 * level, and then a thing or two may cross to even their feet. `wide`
 * is how wide the things in a column will be, in px.
 */
export function immortalNarrowed(
  layout: ImmortalLayout,
  items: Record<string, ImmortalItem>,
  count: number,
  poured: boolean,
  wide = WIDE,
): ImmortalLayout {
  const refs = poured ? immortalPoured(layout) : immortalReading(layout, items)
  const own = (layout.today ?? []).map(ref => items[String(ref)]).filter(Boolean)
  const all = refs.map(ref => items[String(ref)]).filter(Boolean)
  const top = layout.feature !== null ? items[String(layout.feature)] : undefined
  const feature = top && top.type === 'quote' ? top : null
  const rest = all.filter(item => item !== feature)
  const under = feature ? immortalFeatureHeight(feature) : 0
  const theirs = immortalTodayAt(null, count)
  const over = Array.from({ length: count }, (_, nth) => (nth < 2 ? under : 0) + (nth === theirs ? immortalTodayHeight(own, wide) : 0))
  const out = (columns: ImmortalRef[][]): ImmortalLayout => ({ feature: feature?.ref ?? null, wide: null, columns, today: own.map(item => item.ref) })
  if (!poured) return out(dealt(rest, over, wide))
  // How far down the run each thing ends.
  const ends = [0]
  for (const item of rest) ends.push(ends[ends.length - 1] + immortalHeight(item, wide))
  const level = (over.reduce((sum, height) => sum + height, 0) + ends[rest.length]) / count
  // least[k][to]: the least the first k columns can be off level, holding the first `to` things; cut[k][to]: where the kth begins.
  const least = Array.from({ length: count + 1 }, () => new Array<number>(rest.length + 1).fill(Infinity))
  const cut = Array.from({ length: count + 1 }, () => new Array<number>(rest.length + 1).fill(0))
  least[0][0] = 0
  for (let nth = 1; nth <= count; nth++) {
    for (let to = 0; to <= rest.length; to++) {
      for (let from = 0; from <= to; from++) {
        const off = least[nth - 1][from] + (over[nth - 1] + ends[to] - ends[from] - level) ** 2
        if (off < least[nth][to]) {
          least[nth][to] = off
          cut[nth][to] = from
        }
      }
    }
  }
  const columns: ImmortalItem[][] = []
  for (let nth = count, to = rest.length; nth >= 1; nth--) {
    const from = cut[nth][to]
    columns.unshift(rest.slice(from, to))
    to = from
  }
  // A cut can only fall between two things, and some are tall. So, a few times,
  // one thing goes from the tallest column to the foot of the shortest: the one
  // nearest half of what they are apart.
  const tall = columns.map((column, nth) => over[nth] + column.reduce((sum, item) => sum + immortalHeight(item, wide), 0))
  for (let turn = 0; turn < 4; turn++) {
    const most = tall.indexOf(Math.max(...tall))
    const fewest = tall.indexOf(Math.min(...tall))
    const apart = tall[most] - tall[fewest]
    if (apart < 100) break
    const fits = columns[most].filter(item => immortalHeight(item, wide) < apart)
    if (!fits.length) break
    const off = (item: ImmortalItem) => Math.abs(immortalHeight(item, wide) - apart / 2)
    const moved = fits.reduce((best, item) => (off(item) < off(best) ? item : best))
    columns[most] = columns[most].filter(item => item !== moved)
    columns[fewest].push(moved)
    tall[most] -= immortalHeight(moved, wide)
    tall[fewest] += immortalHeight(moved, wide)
  }
  return out(columns.map(column => column.map(item => item.ref)))
}

/* An editor's changes to a layout. Each returns a new layout. */

const same = (a: ImmortalRef | null, b: ImmortalRef) => a !== null && String(a) === String(b)

export function immortalHas(layout: ImmortalLayout, ref: ImmortalRef) {
  return same(layout.feature, ref) || same(layout.wide?.ref ?? null, ref)
    || [layout.today ?? [], ...layout.columns].some(column => column.some(other => same(other, ref)))
}

/** Take a thing off the page. */
export function immortalWithout(layout: ImmortalLayout, ref: ImmortalRef): ImmortalLayout {
  return {
    ...layout,
    feature: same(layout.feature, ref) ? null : layout.feature,
    ...(layout.wide && same(layout.wide.ref, ref) ? { wide: null } : {}),
    ...(layout.today ? { today: layout.today.filter(other => !same(other, ref)) } : {}),
    columns: layout.columns.map(column => column.filter(other => !same(other, ref))),
  }
}

/** Take a thing off the page for good: made that day or not, it is not put back by rule. */
export function immortalNotToday(layout: ImmortalLayout, ref: ImmortalRef): ImmortalLayout {
  return { ...immortalWithout(layout, ref), off: [...(layout.off ?? []).filter(other => !same(other, ref)), ref] }
}

/** A page with nothing two columns wide but its feature: what stood so goes to the head of the column it began at. */
export function immortalFolded(layout: ImmortalLayout): ImmortalLayout {
  const { wide } = layout
  if (!wide) return { ...layout, wide: null }
  return { ...layout, wide: null, columns: layout.columns.map((column, nth) => (nth === wide.column ? [wide.ref, ...column] : column)) }
}

/** Everything on a page read down each column in turn, the feature first; all but the day's own things, which stand together. */
export function immortalPoured(layout: ImmortalLayout): ImmortalRef[] {
  return [...(layout.feature === null ? [] : [layout.feature]), ...immortalFolded(layout).columns.flat()]
}

/**
 * The page with one picture two columns wide, wherever on it that is.
 * A picture that is the feature is the one, and there is no other.
 * Otherwise what is wide already stays so; and if nothing is, a picture
 * is taken out of its column and stood at the head of two, about where
 * it was. A page with no picture has none.
 */
export function immortalWidened(layout: ImmortalLayout, items: Record<string, ImmortalItem>): ImmortalLayout {
  if (layout.feature !== null && immortalPictured(items[String(layout.feature)])) return immortalFolded(layout)
  if (layout.wide && immortalPictured(items[String(layout.wide.ref)])) return layout
  const folded = immortalFolded(layout)
  const found = widest(immortalLayoutRefs({ ...folded, today: [] }).map(ref => items[String(ref)]).filter(Boolean))
  if (!found) return folded
  const stood = folded.columns.findIndex(column => column.some(other => same(other, found.ref)))
  return { ...immortalWithout(folded, found.ref), wide: { ref: found.ref, column: immortalWideAt(stood) } }
}

/** Where a thing is dropped: on the feature, on the picture two columns wide, or in a column before the thing now at `index` (the column's length for its foot). The day's own things are the column `IMMORTAL_TODAY`. */
export const IMMORTAL_TODAY = -1
export type ImmortalSpot = 'feature' | 'wide' | { column: number; index: number }

/**
 * Move a thing, or put a new one, at a spot. Dropped on the feature it
 * becomes the feature, and the one it replaces goes to the head of the
 * first column; on the wide picture, it is the wide one, and the other
 * goes to the head of its column. `index` counts the column as it stood before the move.
 */
export function immortalMoved(layout: ImmortalLayout, ref: ImmortalRef, to: ImmortalSpot): ImmortalLayout {
  if (to === 'feature') {
    if (same(layout.feature, ref)) return layout
    const old = layout.feature
    const next = immortalWithout(layout, ref)
    const columns = next.columns.map((column, nth) => (nth === 0 && old !== null ? [old, ...column] : column))
    return { ...next, feature: ref, columns }
  }
  if (to === 'wide') {
    if (same(layout.wide?.ref ?? null, ref)) return layout
    const { columns } = immortalFolded(layout)
    return { ...immortalWithout({ ...layout, columns }, ref), wide: { ref, column: layout.wide?.column ?? 2 } }
  }
  if (to.column === IMMORTAL_TODAY) {
    const own = layout.today ?? []
    const was = own.findIndex(other => same(other, ref))
    const index = was >= 0 && was < to.index ? to.index - 1 : to.index
    const next = immortalWithout(layout, ref)
    const today = own.filter(other => !same(other, ref))
    today.splice(Math.min(Math.max(0, index), today.length), 0, ref)
    return { ...next, today }
  }
  const column = Math.min(Math.max(0, to.column), IMMORTAL_COLUMNS - 1)
  const was = layout.columns[column].findIndex(other => same(other, ref))
  const index = was >= 0 && was < to.index ? to.index - 1 : to.index
  const next = immortalWithout(layout, ref)
  const into = next.columns[column].slice()
  into.splice(Math.min(Math.max(0, index), into.length), 0, ref)
  return { ...next, columns: next.columns.map((other, nth) => (nth === column ? into : other)) }
}

/**
 * The page after an editor lets go of a thing. A picture that stood two
 * columns wide, put down in a column, still does: at the head of that
 * column and the one beside it. Whatever was moved, the page ends with
 * a picture two columns wide.
 */
export function immortalDropped(layout: ImmortalLayout, items: Record<string, ImmortalItem>, ref: ImmortalRef, to: ImmortalSpot) {
  const wide = same(layout.wide?.ref ?? null, ref) || (same(layout.feature, ref) && immortalPictured(items[String(ref)]))
  if (wide && typeof to === 'object' && to.column !== IMMORTAL_TODAY) {
    return immortalWidened({ ...immortalWithout(layout, ref), wide: { ref, column: immortalWideAt(to.column) } }, items)
  }
  return immortalWidened(immortalMoved(layout, ref, to), items)
}

/** About how far down the page each column reaches, in px, with whatever stands over it. */
export function immortalFeet(layout: ImmortalLayout, items: Record<string, ImmortalItem>) {
  const at = (ref: ImmortalRef | null | undefined) => (ref === null || ref === undefined ? null : items[String(ref)] ?? null)
  const own = (layout.today ?? []).map(at).filter((item): item is ImmortalItem => item !== null)
  const tops = immortalTops(at(layout.feature), at(layout.wide?.ref), layout.wide?.column, own)
  return layout.columns.map((column, nth) => column.reduce<number>((sum, ref) => {
    const item = at(ref)
    return sum + (item ? immortalHeight(item) : 0)
  }, tops[nth]))
}

/** How far apart the columns' feet may be before anything is moved to even them, in px. */
const EVEN = 240
/** The same for a page as an editor arranged it: room for a thing or two put where they want it, not for a column to run out. */
export const IMMORTAL_LOOSE = 900

/**
 * A page whose columns end too far apart, evened: a few things go to
 * another column, or change places with something there, until the feet
 * are near level. The rest stay where they are, and so do the feature,
 * the wide picture and the thing `kept`, if one is named. A page that
 * is not out by more than `loose` is left alone.
 */
export function immortalEvened(
  layout: ImmortalLayout,
  items: Record<string, ImmortalItem>,
  loose = EVEN,
  kept: ImmortalRef | null = null,
): ImmortalLayout {
  const tall = immortalFeet(layout, items)
  const apart = () => Math.max(...tall) - Math.min(...tall)
  if (apart() <= loose) return layout
  const height = (ref: ImmortalRef) => (items[String(ref)] ? immortalHeight(items[String(ref)]) : 0)
  const passage = (ref: ImmortalRef) => items[String(ref)]?.type === 'quote'
  /** What stays where it is: the thing named, and the windows onto the other sites, which are tall and stand one to a column. */
  const stays = (ref: ImmortalRef) => (kept !== null && same(kept, ref)) || isImmortalPortal(ref)
  /** The most passages in a row, two being no fault. */
  const run = (column: ImmortalRef[]) => {
    let [most, now] = [2, 0]
    for (const ref of column) {
      now = passage(ref) ? now + 1 : 0
      most = Math.max(most, now)
    }
    return most
  }
  const columns = layout.columns.map(column => column.slice())
  /** A column with one more thing in it: as low as it can go without passages piling up. */
  const taking = (column: ImmortalRef[], ref: ImmortalRef) => {
    let best: ImmortalRef[] | null = null
    for (let at = column.length; at >= 0; at--) {
      const next = [...column.slice(0, at), ref, ...column.slice(at)]
      if (!best || run(next) < run(best)) best = next
    }
    return best as ImmortalRef[]
  }
  for (let turn = 0; turn < 80 && apart() > EVEN; turn++) {
    let best: { from: number; to: number; give: ImmortalRef[]; take: ImmortalRef[]; change: number } | null = null
    let most = 1
    columns.forEach((column, from) => column.forEach((ref, nth) => {
      if (stays(ref)) return
      columns.forEach((into, to) => {
        if (to === from || tall[from] <= tall[to]) return
        for (let other = -1; other < into.length; other++) {
          const back = other < 0 ? null : into[other]
          if (back !== null && (stays(back) || passage(back) !== passage(ref))) continue
          const change = height(ref) - (back === null ? 0 : height(back))
          // What it takes off the sum of the squares of the heights: the more, the nearer level.
          const gain = 2 * change * (tall[from] - tall[to] - change)
          if (gain <= most) continue
          const give = back === null ? column.filter((_, at) => at !== nth) : column.map((each, at) => (at === nth ? back : each))
          const take = back === null ? taking(into, ref) : into.map((each, at) => (at === other ? ref : each))
          if (!give.length || run(give) > run(column) || run(take) > run(into)) continue
          most = gain
          best = { from, to, give, take, change }
        }
      })
    }))
    if (!best) break
    const { from, to, give, take, change } = best as { from: number; to: number; give: ImmortalRef[]; take: ImmortalRef[]; change: number }
    columns[from] = give
    columns[to] = take
    tall[from] -= change
    tall[to] += change
  }
  return { ...layout, columns }
}

/**
 * The page with the day's own things sorted out of it: whatever on it
 * was made that very day, and whatever else that was (`more`), stood
 * together under one heading. The latest is first, but a picture or a
 * film comes before words. Once a page has been sorted, what is where
 * is an editor's business, and only what is new is added; `whole` puts
 * all of it in order again, for a page no editor has touched. What
 * went is made up for: a picture still stands two columns wide, and the
 * columns are evened.
 */
export function immortalTodayed(
  layout: ImmortalLayout,
  items: Record<string, ImmortalItem>,
  day: string,
  more: ImmortalRef[],
  whole: boolean,
): ImmortalLayout {
  const off = new Set((layout.off ?? []).map(String))
  const there = layout.today ? [] : immortalLayoutRefs(layout).filter(ref => immortalNative(items[String(ref)], day))
  const fresh = [...there, ...more.filter(ref => items[String(ref)] && !off.has(String(ref)) && !immortalHas(layout, ref))]
  const words = (ref: ImmortalRef) => (['image', 'video'].includes(items[String(ref)]?.type) ? 0 : 1)
  const made = (ref: ImmortalRef) => items[String(ref)]?.made ?? ''
  const ordered = (refs: ImmortalRef[]) => refs.slice().sort((a, b) => words(a) - words(b) || (made(a) < made(b) ? 1 : made(a) > made(b) ? -1 : 0))
  const own = layout.today ?? []
  if (!fresh.length) return { ...layout, today: whole ? ordered(own) : own }
  const today = whole ? ordered([...fresh, ...own]) : [...ordered(fresh), ...own]
  const cleared = fresh.reduce<ImmortalLayout>(immortalWithout, layout)
  return immortalEvened(immortalWidened({ ...cleared, today }, items), items)
}

/** How far down its column each of the other sites goes, as a part of it, so they are spread down the page. */
const DOWN = [0.1, 0.4, 0.7]

/**
 * The page with the other sites in its columns: those among `items`,
 * and no others. One the page already has stays where it is. Another
 * goes into the column that ends soonest, each to a column of its own
 * and further down it than the last, and then the columns are evened
 * round them.
 */
export function immortalPortalled(layout: ImmortalLayout, items: Record<string, ImmortalItem>): ImmortalLayout {
  let columns = layout.columns.map(column => column.filter(ref => !isImmortalPortal(ref) || Boolean(items[ref])))
  const missing = IMMORTAL_PORTAL_REFS.filter(ref => items[ref] && !columns.some(column => column.includes(ref)))
  missing.forEach((ref, nth) => {
    const feet = immortalFeet({ ...layout, columns }, items)
    const free = columns.map((_, at) => at).filter(at => !columns[at].some(isImmortalPortal))
    const to = (free.length ? free : columns.map((_, at) => at)).reduce((a, b) => (feet[b] < feet[a] ? b : a))
    const at = Math.min(columns[to].length, Math.max(1, Math.round(columns[to].length * DOWN[nth])))
    columns = columns.map((column, each) => (each === to ? [...column.slice(0, at), ref, ...column.slice(at)] : column))
  })
  const even = immortalEvened({ ...layout, columns }, items, missing.length ? EVEN : IMMORTAL_LOOSE)
  // What was over one may have gone to another column: a new one does not open its own.
  return {
    ...even,
    columns: even.columns.map(([head, next, ...rest]) => (
      head === undefined ? [] : next === undefined ? [head] : missing.some(ref => ref === head) ? [next, head, ...rest] : [head, next, ...rest]
    )),
  }
}

/**
 * Put a new thing on the page: at the head of the column that ends
 * soonest, or, if it is one of the day's `own`, at the head of those;
 * and then the columns are evened round it. Already there, it stays put.
 */
export function immortalAdded(layout: ImmortalLayout, ref: ImmortalRef, items: Record<string, ImmortalItem>, own = false): ImmortalLayout {
  if (immortalHas(layout, ref)) return layout
  if (own) return immortalEvened(immortalMoved(layout, ref, { column: IMMORTAL_TODAY, index: 0 }), items)
  const feet = immortalFeet(layout, items)
  return immortalEvened(immortalMoved(layout, ref, { column: feet.indexOf(Math.min(...feet)), index: 0 }), items, EVEN, ref)
}

/* The editor's record. */

export type ImmortalRecord = {
  days: Record<string, ImmortalLayout>
  held: ImmortalRef[]
  /** When each day's page went out, as the daily job stamped it. */
  out: Record<string, string>
  /** The days whose page the rule made, written down as it went out. */
  auto: string[]
  /** The editor's changes to the foot of the page, as stored. `immortalFooterOf` reads them. */
  footer?: unknown
}

export function immortalEmptyRecord(): ImmortalRecord {
  return { days: {}, held: [], out: {}, auto: [] }
}

const RECORD = 'immortal'

/**
 * A page the rule made when a day took fifteen pictures and films, with
 * as many as one takes now: the first ones on it. The rest are free for
 * another day. A page an editor set is theirs, however many it has.
 */
function thinned(layout: ImmortalLayout): ImmortalLayout {
  const over = immortalLayoutRefs(layout).filter(ref => typeof ref === 'number').slice(IMMORTAL_POSTS_A_DAY)
  return over.reduce<ImmortalLayout>(immortalWithout, layout)
}

/** The record, out of the house profile's `imageHistory`. Empty where there is none. */
export function immortalRecordOf(history: unknown): ImmortalRecord {
  const record = immortalEmptyRecord()
  if (!Array.isArray(history)) return record
  for (const entry of history) {
    if (!entry || typeof entry !== 'object' || (entry as { type?: unknown }).type !== RECORD) continue
    const raw = entry as { days?: unknown; held?: unknown; out?: unknown; auto?: unknown; footer?: unknown }
    if (raw.footer && typeof raw.footer === 'object') record.footer = raw.footer
    if (raw.days && typeof raw.days === 'object') {
      for (const [day, value] of Object.entries(raw.days as Record<string, unknown>)) {
        const layout = isImmortalDay(day) ? immortalCleanLayout(value) : null
        if (layout) record.days[day] = layout
      }
    }
    if (Array.isArray(raw.held)) record.held = [...new Map(raw.held.filter(isImmortalRef).map(ref => [String(ref), ref])).values()]
    if (raw.out && typeof raw.out === 'object') {
      for (const [day, at] of Object.entries(raw.out as Record<string, unknown>)) {
        if (isImmortalDay(day) && typeof at === 'string') record.out[day] = at
      }
    }
    if (Array.isArray(raw.auto)) {
      record.auto = [...new Set(raw.auto.filter((day): day is string => typeof day === 'string' && Boolean(record.days[day])))]
      for (const day of record.auto) if (record.days[day].wide === undefined) record.days[day] = thinned(record.days[day])
    }
    return record
  }
  return record
}

/** The house profile's `imageHistory` with the record set, everything else in it left alone. */
export function withImmortalRecord(history: unknown, record: ImmortalRecord): unknown[] {
  const rest = Array.isArray(history)
    ? history.filter(entry => !entry || typeof entry !== 'object' || (entry as { type?: unknown }).type !== RECORD)
    : []
  return [...rest, {
    type: RECORD, days: record.days, held: record.held, out: record.out, auto: record.auto, ...(record.footer ? { footer: record.footer } : {}),
  }]
}

/**
 * Every set day a thing stands on, cleared of it; with `from`, only
 * that day and the ones after, so a page that has gone out keeps it.
 */
export function immortalRecordWithout(record: ImmortalRecord, ref: ImmortalRef, from = ''): ImmortalRecord {
  const days: Record<string, ImmortalLayout> = {}
  for (const [day, layout] of Object.entries(record.days)) days[day] = day >= from ? immortalWithout(layout, ref) : layout
  return { ...record, days }
}

/** A day's page as an editor has now set it: from here on it is theirs, not the rule's. */
export function immortalRecordSet(record: ImmortalRecord, day: string, layout: ImmortalLayout): ImmortalRecord {
  return { ...record, days: { ...record.days, [day]: layout }, auto: record.auto.filter(each => each !== day) }
}

/**
 * A day's page written down as it goes out. One an editor set is left
 * as they set it; one the rule made is kept as it stood, and marked so.
 * A day already out is not stamped again.
 */
export function immortalRecordOut(record: ImmortalRecord, day: string, layout: ImmortalLayout, at: string): ImmortalRecord {
  if (record.out[day]) return record
  const mine = Boolean(record.days[day])
  return {
    ...record,
    days: mine ? record.days : { ...record.days, [day]: layout },
    out: { ...record.out, [day]: at },
    auto: mine ? record.auto : [...record.auto, day],
  }
}

/** Whether a day's page is an editor's own doing. */
export function immortalByHand(record: ImmortalRecord, day: string) {
  return Boolean(record.days[day]) && !record.auto.includes(day)
}

/* The rule that makes a day's page when no editor has. */

export const IMMORTAL_POSTS_A_DAY = 8
export const IMMORTAL_QUOTES_A_DAY = 15

/** A fixed, scattered number for a ref: the same every time, unrelated to its neighbours'. */
export function immortalRank(ref: ImmortalRef) {
  let hash = 2166136261
  for (const char of `immortal:${ref}`) {
    hash ^= char.charCodeAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/** Two lists run into one, each spread evenly down it, beginning with the first of the first. */
export function immortalMingled<T>(first: T[], second: T[]): T[] {
  return [
    ...first.map((each, nth) => ({ each, at: nth / first.length })),
    ...second.map((each, nth) => ({ each, at: (nth + 0.5) / second.length })),
  ].sort((a, b) => a.at - b.at).map(({ each }) => each)
}

/**
 * Make the pages from `IMMORTAL_AUTO_FROM` up to a day, by rule. Each
 * day takes eight posts and fifteen passages nobody has had yet:
 *
 *   - posts made the day before come first, newest first, so what went
 *     up on Wvrld yesterday is on today's page;
 *   - then older posts, in a fixed scattered order;
 *   - passages in the order of their list.
 *
 * They are spread evenly among each other down the page. One of the
 * posts at least is a picture (`still`), for the page to show two
 * columns wide. A day only draws on posts made before
 * it, so a page that has been seen does not change when something new
 * is posted.
 *
 * `taken` is what the starter days already used. `set` is what stands
 * on the days an editor set or that have gone out: the rule makes no
 * page for those, and gives nothing on them to another day. `skip` is
 * what has been deleted from the site.
 *
 * When everything has had its day, the rule starts round again rather
 * than send out a thin page: so there is a full one every day.
 */
export function immortalSchedule(
  posts: { id: number; day: string; still?: boolean }[],
  quotes: number,
  taken: ReadonlySet<string>,
  upTo: string,
  set: Readonly<Record<string, ImmortalRef[]>> = {},
  skip: ReadonlySet<string> = new Set(),
): Map<string, ImmortalRef[]> {
  const pages = new Map<string, ImmortalRef[]>()
  const ranked = posts.filter(post => !skip.has(String(post.id))).sort((a, b) => immortalRank(a.id) - immortalRank(b.id))
  const passages: string[] = []
  for (let nth = 0; nth < quotes; nth++) if (!skip.has(`k${nth}`)) passages.push(`k${nth}`)
  const used = new Set<string>([...taken, ...Object.values(set).flat().map(String)])
  /** What stands on a set day still to come: spoken for, however many times round. */
  const ahead = (day: string) => new Set(Object.entries(set).filter(([each]) => each > day).flatMap(([, refs]) => refs.map(String)))
  /** So many of the unused; and if there are too few, everything not spoken for is unused again. */
  const take = <T,>(from: T[], key: (each: T) => string, many: number, day: string) => {
    const mine = from.filter(each => !used.has(key(each))).slice(0, many)
    if (mine.length < many) {
      const kept = ahead(day)
      const got = new Set(mine.map(key))
      const again = from.filter(each => !got.has(key(each)) && !kept.has(key(each)))
      for (const each of again) used.delete(key(each))
      mine.push(...again.slice(0, many - mine.length))
    }
    for (const each of mine) used.add(key(each))
    return mine
  }
  let turn = 0
  for (let day = IMMORTAL_AUTO_FROM; day <= upTo; day = immortalDayShift(day, 1), turn++) {
    if (set[day]) continue
    const eve = immortalDayShift(day, -1)
    const fresh = ranked.filter(post => post.day === eve).sort((a, b) => b.id - a.id)
    const older = ranked.filter(post => post.day < eve)
    const chosen = take([...fresh, ...older], post => String(post.id), IMMORTAL_POSTS_A_DAY, day)
    if (chosen.length && chosen.every(post => post.still === false)) {
      // All films: the last gives its place to the next picture there is.
      const still = older.find(post => post.still !== false && !used.has(String(post.id)))
      if (still) {
        used.delete(String(chosen[chosen.length - 1].id))
        used.add(String(still.id))
        chosen[chosen.length - 1] = still
      }
    }
    const mine = chosen.map(post => post.id)
    const said = take(passages, ref => ref, IMMORTAL_QUOTES_A_DAY, day)
    // A picture leads one day and a passage the next.
    const [first, second]: ImmortalRef[][] = turn % 2 ? [said, mine] : [mine, said]
    pages.set(day, immortalMingled(first, second))
  }
  return pages
}

/* Sharing. */

/** What the Share button puts on the clipboard where it cannot put the thing itself. */
export function immortalShareText(item: ImmortalItem) {
  const who = item.handle ? [item.by, `@${item.handle}`].filter(Boolean).join(' ') : item.by
  const credit = [who, item.work].filter(Boolean).join(', ')
  if (item.type === 'quote') return `“${item.text.trim()}”${credit ? `\n— ${credit}` : ''}`
  if (item.type === 'video') return item.href ?? item.text
  if (item.type === 'image') return [item.text.trim(), credit, item.image ?? item.href ?? ''].filter(Boolean).join('\n')
  return [item.text.trim(), item.href ?? ''].filter(Boolean).join('\n')
}
