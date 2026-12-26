/**
 * IMMORTAL (`/immortal`): a front page
 * for beauty and wisdom, in the manner of the Drudge Report. Four plain
 * columns of passages, pictures, films and links, newest first, with
 * one feature set across the first two. A page is one day: today's is
 * the front page, and each earlier day keeps its own (`/immortal/2026-12-25`).
 *
 * What is on it is ordinary Wvrld posts. A post goes on the page when
 * an editor pastes it there (or adds it by id); the list of them is one
 * record on the house profile's `imageHistory`:
 *
 *   { type: 'immortal', items: [1311, 1308, …] }   newest first
 *
 * Under those, the page opens with a starter set kept in the code
 * (`immortalSeed.ts`): passages from Kindle notes, and a few posts.
 *
 * This file is the part both the server and the browser read: what an
 * item is, which day it belongs to, and how a day is set out as a page.
 */

export type ImmortalType = 'quote' | 'image' | 'video' | 'link'

export type ImmortalItem = {
  key: string
  /** The Wvrld post this is, when it is one. Starter passages are not. */
  post: number | null
  type: ImmortalType
  /** The passage, the caption, the film's title, or the headline. */
  text: string
  /** Who said it, made it, or posted it. */
  by: string
  /** The book or work it is from. */
  work: string
  /** Where it leads. */
  href: string | null
  image: string | null
  /** The picture's height over its width, where that is known. */
  ratio: number | null
  /** A film kept as a file (a clip from a post on X), which plays in place. */
  clip: string | null
  /** The YouTube id, for a film that plays in place. */
  youtube: string | null
  /** An editor put it here and may take it off. */
  placed: boolean
  /** The day's page it is on: `2026-12-26`. */
  day: string
}

/** The page keeps the clock of New York: a day turns over at midnight there. */
const ZONE = 'America/New_York'

/** The day a moment falls on, as `2026-12-26`. */
export function immortalDayOf(when: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(when)
}

/** A day so many days before another. */
export function immortalDayBefore(day: string, back: number): string {
  const at = new Date(`${day}T00:00:00Z`)
  at.setUTCDate(at.getUTCDate() - back)
  return at.toISOString().slice(0, 10)
}

export function isImmortalDay(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
}

/** A day as the nav says it: `Today`, or `Fri, Dec 25`. */
export function immortalDayLabel(day: string, today: string) {
  if (day === today) return 'Today'
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
    .format(new Date(`${day}T00:00:00Z`))
}

/** A day in full, under the masthead: `Saturday, December 26, 2026`. */
export function immortalDayFull(day: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
    .format(new Date(`${day}T00:00:00Z`))
}

/** How many days the nav along the top reaches back, the newest included. */
export const IMMORTAL_NAV_DAYS = 7

/** The days that have a page, newest first. */
export function immortalDays(items: ImmortalItem[]): string[] {
  return [...new Set(items.map(item => item.day))].sort().reverse()
}

export function immortalDayPath(day: string, newest: string) {
  return day === newest ? '/immortal' : `/immortal/${day}`
}

/** How many columns the page is set in. */
export const IMMORTAL_COLUMNS = 4

/** An item in a column, and its place in page order: on one-column screens that order is the page. */
export type ImmortalPlaced = { item: ImmortalItem; at: number }

export type ImmortalFront = {
  /** The day's feature, set across the first two columns at the top: a passage or a picture. */
  feature: ImmortalItem | null
  /** The rest, dealt into columns. Each column is newest first. */
  columns: ImmortalPlaced[][]
}

/** A passage or a picture can be the feature. A film or a link cannot. */
export function immortalCanFeature(item: ImmortalItem) {
  return item.type === 'quote' || (item.type === 'image' && Boolean(item.image))
}

/** About how wide a column is, in px, and the space around what is in it. For the sums below only. */
const WIDE = 290
const AROUND = 36

/**
 * About how tall an item stands in a column, in px. Only for dealing
 * items out so the columns end near level: nothing is sized by it.
 * A picture is as wide as its column; where its shape is not known it
 * is taken to be a little taller than it is wide.
 */
export function immortalHeight(item: ImmortalItem) {
  const lines = (chars: number) => Math.max(1, Math.ceil(chars / 44)) * 21
  const credit = item.by || item.work ? 24 : 0
  if (item.type === 'video') return Math.round(WIDE * 9 / 16) + AROUND
  if (item.type === 'image') {
    return Math.round(WIDE * (item.ratio ?? 1.25)) + (item.text ? lines(item.text.length) : 0) + credit + AROUND
  }
  if (item.type === 'link') return (item.image ? 200 : 0) + lines(item.text.length) + credit + AROUND
  return lines(item.text.trim().length) + credit + AROUND
}

/** About how tall the feature stands across its two columns: a passage in large type, or a picture twice as wide. */
export function immortalFeatureHeight(item: ImmortalItem) {
  const credit = item.by || item.work ? 30 : 0
  if (item.type === 'image') return Math.round((2 * WIDE + 44) * (item.ratio ?? 0.75)) + credit + AROUND
  return Math.max(1, Math.ceil(item.text.trim().length / 36)) * 40 + credit + AROUND + 16
}

/**
 * Set one day's items, newest first, as a page. The feature is the
 * newest passage or picture, if one is among the first few; it stands
 * across the first two columns. Each of the rest goes, in turn, to the
 * column that is shortest so far (the leftmost of equals), the first
 * two counted from under the feature: so the newest head the columns
 * and every column runs newest first. Then the columns are levelled:
 * while it brings them nearer level, one thing moves to another column
 * or two change places, each taking its place by age, so every column
 * still runs newest first. Nothing is dropped.
 */
export function immortalFront(items: ImmortalItem[]): ImmortalFront {
  const found = items.slice(0, IMMORTAL_COLUMNS).findIndex(immortalCanFeature)
  const feature = found >= 0 ? items[found] : null
  const rest = feature ? items.filter(item => item !== feature) : items
  const columns: ImmortalPlaced[][] = Array.from({ length: IMMORTAL_COLUMNS }, () => [])
  const under = feature ? immortalFeatureHeight(feature) : 0
  const tall = columns.map((_, nth) => (nth < 2 ? under : 0))
  rest.forEach((item, at) => {
    const to = tall.indexOf(Math.min(...tall))
    columns[to].push({ item, at })
    tall[to] += immortalHeight(item)
  })
  // Level them. Each turn, make the one move or exchange that leaves the
  // columns nearest level, until none brings them nearer.
  const height = (placed: ImmortalPlaced) => immortalHeight(placed.item)
  const apart = (heights: number[]) => Math.max(...heights) - Math.min(...heights)
  const settle = (column: ImmortalPlaced[], placed: ImmortalPlaced) => {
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
  return { feature, columns }
}

const RECORD = 'immortal'
/** The most posts the page keeps. Older ones fall off the end of the list. */
export const IMMORTAL_MAX = 400

/** The posts editors have put on the page, newest first. */
export function immortalSaved(profile: { imageHistory?: unknown } | null | undefined): number[] {
  const all = Array.isArray(profile?.imageHistory) ? profile.imageHistory : []
  const record = all.find(
    rec => rec && typeof rec === 'object' && (rec as { type?: unknown }).type === RECORD,
  ) as { items?: unknown } | undefined
  if (!Array.isArray(record?.items)) return []
  const seen = new Set<number>()
  return record.items.filter((id): id is number => {
    if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0 || seen.has(id)) return false
    seen.add(id)
    return true
  })
}

/** The profile's records with the page's list replaced. Every other record is left as it was. */
export function withImmortal(history: unknown, items: number[]): unknown[] {
  const all = Array.isArray(history) ? history : []
  const rest = all.filter(
    rec => !(rec && typeof rec === 'object' && (rec as { type?: unknown }).type === RECORD),
  )
  const kept = [...new Set(items)].slice(0, IMMORTAL_MAX)
  return kept.length ? [...rest, { type: RECORD, items: kept }] : rest
}
