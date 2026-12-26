/**
 * IMMORTAL (`/`, `/immortal`): a front page for beauty and wisdom, in
 * the manner of the Drudge Report. Four plain columns of passages,
 * pictures and films, with one feature set across the first two. A page
 * is one day: today's is the front page, and each earlier day keeps its
 * own (`/immortal/2026-12-25`).
 *
 * What is on a day's page is decided in this order:
 *
 *   1. what an editor has set for that day, if anything;
 *   2. for the first four days, the starter pages (`immortalSeed`);
 *   3. otherwise, by rule (`immortalSchedule`): fifteen Wvrld posts and
 *      fifteen passages a day, so a new page makes itself every morning.
 *
 * What an editor sets is one record on the house profile's `imageHistory`:
 *
 *   { type: 'immortal',
 *     days: { '2026-12-27': { feature: 1308, columns: [[…], […], […], […]] } },
 *     held: [641, 'k12'] }
 *
 * `held` is what the editor has deleted from the site: it is on no page.
 * The Wvrld post itself is never touched.
 *
 * Everything in this file runs on the server and in the browser alike.
 */

/** What a thing on the page is known by: a Wvrld post's id, or a passage's place in `immortalQuotes` (`k12`). */
export type ImmortalRef = number | string

export function isImmortalRef(value: unknown): value is ImmortalRef {
  if (typeof value === 'number') return Number.isInteger(value) && value > 0
  return typeof value === 'string' && /^k\d{1,6}$/.test(value)
}

export type ImmortalType = 'quote' | 'image' | 'video' | 'link'

export type ImmortalItem = {
  ref: ImmortalRef
  /** The ref as a string, for keys and lookups. */
  key: string
  type: ImmortalType
  /** A passage, a caption, or a headline. */
  text: string
  /** Who said it, made it, or published it. */
  by: string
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
}

/* Days. */

/** The page's clock: a day turns over at midnight in New York. */
const ZONE = 'America/New_York'

/** The first day there is a page for, and the first one made by rule. */
export const IMMORTAL_LAUNCH = '2026-12-23'
export const IMMORTAL_AUTO_FROM = '2026-12-27'

/** How many days the nav reaches back, today included; and how far ahead an editor's reaches. */
export const IMMORTAL_NAV_DAYS = 7
export const IMMORTAL_AHEAD = 3
/** The furthest ahead an editor can open and set a page, in days. */
export const IMMORTAL_AHEAD_MOST = 30

/** The day a moment falls on, as `2026-12-26`. */
export function immortalDayOf(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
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

/** `Today`, or `Fri, Dec 25`. */
export function immortalDayLabel(day: string, today: string) {
  if (day === today) return 'Today'
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
    .format(new Date(`${day}T12:00:00Z`))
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

/* A page's layout. */

/** How many columns the page is set in. */
export const IMMORTAL_COLUMNS = 4

/** Where everything on a day's page stands: one feature across the first two columns, and the columns. */
export type ImmortalLayout = { feature: ImmortalRef | null; columns: ImmortalRef[][] }

export function immortalEmptyLayout(): ImmortalLayout {
  return { feature: null, columns: Array.from({ length: IMMORTAL_COLUMNS }, () => []) }
}

/** Read a layout from stored or posted JSON: four columns, every ref once. Null if it is not one. */
export function immortalCleanLayout(value: unknown): ImmortalLayout | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as { feature?: unknown; columns?: unknown }
  if (!Array.isArray(raw.columns)) return null
  const seen = new Set<string>()
  const once = (ref: unknown): ref is ImmortalRef => {
    if (!isImmortalRef(ref) || seen.has(String(ref))) return false
    seen.add(String(ref))
    return true
  }
  const feature = once(raw.feature) ? raw.feature : null
  const columns = Array.from({ length: IMMORTAL_COLUMNS }, (_, nth) => {
    const column: unknown = raw.columns && (raw.columns as unknown[])[nth]
    return Array.isArray(column) ? column.filter(once) : []
  })
  return { feature, columns }
}

/**
 * Everything on a page, in page order: the feature, then the columns
 * read across, a row at a time. On a one-column screen this is the page.
 */
export function immortalLayoutRefs(layout: ImmortalLayout): ImmortalRef[] {
  const refs: ImmortalRef[] = layout.feature === null ? [] : [layout.feature]
  const rows = Math.max(0, ...layout.columns.map(column => column.length))
  for (let row = 0; row < rows; row++) {
    for (const column of layout.columns) if (row < column.length) refs.push(column[row])
  }
  return refs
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
  const credit = 24
  if (item.type === 'video') return Math.round(WIDE * 9 / 16) + credit + AROUND
  if (item.type === 'image') {
    return Math.round(WIDE * (item.ratio ?? 1.25)) + (item.text ? lines(item.text.length) : 0) + credit + AROUND
  }
  if (item.type === 'link') return (item.image ? 200 : 0) + lines(item.text.length) + credit + AROUND
  return lines(item.text.trim().length) + credit + AROUND
}

/** About how tall the feature stands across its two columns: a passage in large type, or a picture twice as wide. */
export function immortalFeatureHeight(item: ImmortalItem) {
  const credit = 30
  if (item.type === 'image') return Math.round((2 * WIDE + 44) * (item.ratio ?? 0.75)) + credit + AROUND
  return Math.max(1, Math.ceil(item.text.trim().length / 36)) * 40 + credit + AROUND + 16
}

/**
 * Lay out a day's items, given in page order, where no editor has. The
 * feature is the first passage or picture, if one is among the first
 * few; it stands across the first two columns. Each of the rest goes,
 * in turn, to the column that is shortest so far (the leftmost of
 * equals), the first two counted from under the feature. Then the
 * columns are levelled: while it brings them nearer level, one thing
 * moves to another column or two change places, each keeping its turn
 * within its column. Nothing is dropped.
 */
export function immortalLayoutOf(items: ImmortalItem[]): ImmortalLayout {
  const found = items.slice(0, IMMORTAL_COLUMNS).findIndex(immortalCanFeature)
  const feature = found >= 0 ? items[found] : null
  const rest = feature ? items.filter(item => item !== feature) : items
  type Placed = { item: ImmortalItem; at: number }
  const columns: Placed[][] = Array.from({ length: IMMORTAL_COLUMNS }, () => [])
  const under = feature ? immortalFeatureHeight(feature) : 0
  const tall = columns.map((_, nth) => (nth < 2 ? under : 0))
  rest.forEach((item, at) => {
    const to = tall.indexOf(Math.min(...tall))
    columns[to].push({ item, at })
    tall[to] += immortalHeight(item)
  })
  // Level them. Each turn, make the one move or exchange that leaves the
  // columns nearest level, until none brings them nearer.
  const height = (placed: Placed) => immortalHeight(placed.item)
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
  return { feature: feature?.ref ?? null, columns: columns.map(column => column.map(placed => placed.item.ref)) }
}

/* An editor's changes to a layout. Each returns a new layout. */

const same = (a: ImmortalRef | null, b: ImmortalRef) => a !== null && String(a) === String(b)

export function immortalHas(layout: ImmortalLayout, ref: ImmortalRef) {
  return same(layout.feature, ref) || layout.columns.some(column => column.some(other => same(other, ref)))
}

/** Take a thing off the page. */
export function immortalWithout(layout: ImmortalLayout, ref: ImmortalRef): ImmortalLayout {
  return {
    feature: same(layout.feature, ref) ? null : layout.feature,
    columns: layout.columns.map(column => column.filter(other => !same(other, ref))),
  }
}

/** Where a thing is dropped: on the feature, or in a column before the thing now at `index` (the column's length for its foot). */
export type ImmortalSpot = 'feature' | { column: number; index: number }

/**
 * Move a thing, or put a new one, at a spot. Dropped on the feature it
 * becomes the feature, and the one it replaces goes to the head of the
 * first column. `index` counts the column as it stood before the move.
 */
export function immortalMoved(layout: ImmortalLayout, ref: ImmortalRef, to: ImmortalSpot): ImmortalLayout {
  if (to === 'feature') {
    if (same(layout.feature, ref)) return layout
    const old = layout.feature
    const next = immortalWithout(layout, ref)
    const columns = next.columns.map((column, nth) => (nth === 0 && old !== null ? [old, ...column] : column))
    return { feature: ref, columns }
  }
  const column = Math.min(Math.max(0, to.column), IMMORTAL_COLUMNS - 1)
  const was = layout.columns[column].findIndex(other => same(other, ref))
  const index = was >= 0 && was < to.index ? to.index - 1 : to.index
  const next = immortalWithout(layout, ref)
  const into = next.columns[column].slice()
  into.splice(Math.min(Math.max(0, index), into.length), 0, ref)
  return { feature: next.feature, columns: next.columns.map((other, nth) => (nth === column ? into : other)) }
}

/** Put a new thing on the page: at the head of the column with the fewest in it. Already there, it stays put. */
export function immortalAdded(layout: ImmortalLayout, ref: ImmortalRef): ImmortalLayout {
  if (immortalHas(layout, ref)) return layout
  const fewest = Math.min(...layout.columns.map(column => column.length))
  const column = layout.columns.findIndex(other => other.length === fewest)
  return immortalMoved(layout, ref, { column, index: 0 })
}

/* The editor's record. */

export type ImmortalRecord = { days: Record<string, ImmortalLayout>; held: ImmortalRef[] }

const RECORD = 'immortal'

/** The record, out of the house profile's `imageHistory`. Empty where there is none. */
export function immortalRecordOf(history: unknown): ImmortalRecord {
  const record: ImmortalRecord = { days: {}, held: [] }
  if (!Array.isArray(history)) return record
  for (const entry of history) {
    if (!entry || typeof entry !== 'object' || (entry as { type?: unknown }).type !== RECORD) continue
    const raw = entry as { days?: unknown; held?: unknown }
    if (raw.days && typeof raw.days === 'object') {
      for (const [day, value] of Object.entries(raw.days as Record<string, unknown>)) {
        const layout = isImmortalDay(day) ? immortalCleanLayout(value) : null
        if (layout) record.days[day] = layout
      }
    }
    if (Array.isArray(raw.held)) record.held = [...new Map(raw.held.filter(isImmortalRef).map(ref => [String(ref), ref])).values()]
    return record
  }
  return record
}

/** The house profile's `imageHistory` with the record set, everything else in it left alone. */
export function withImmortalRecord(history: unknown, record: ImmortalRecord): unknown[] {
  const rest = Array.isArray(history)
    ? history.filter(entry => !entry || typeof entry !== 'object' || (entry as { type?: unknown }).type !== RECORD)
    : []
  return [...rest, { type: RECORD, days: record.days, held: record.held }]
}

/** Every explicit day a thing stands on, cleared of it. */
export function immortalRecordWithout(record: ImmortalRecord, ref: ImmortalRef): ImmortalRecord {
  const days: Record<string, ImmortalLayout> = {}
  for (const [day, layout] of Object.entries(record.days)) days[day] = immortalWithout(layout, ref)
  return { ...record, days }
}

/* The rule that makes a day's page when no editor has. */

export const IMMORTAL_POSTS_A_DAY = 15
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

/**
 * Make the pages from `IMMORTAL_AUTO_FROM` up to a day, by rule. Each
 * day takes fifteen posts and fifteen passages nobody has had yet:
 *
 *   - posts made the day before come first, newest first, so what went
 *     up on Wvrld yesterday is on today's page;
 *   - then older posts, in a fixed scattered order;
 *   - passages in the order of their list.
 *
 * They alternate down the page. A day only draws on posts made before
 * it, so a page that has been seen does not change when something new
 * is posted. `taken` is what the starter days already used.
 */
export function immortalSchedule(
  posts: { id: number; day: string }[],
  quotes: number,
  taken: ReadonlySet<string>,
  upTo: string,
): Map<string, ImmortalRef[]> {
  const pages = new Map<string, ImmortalRef[]>()
  let free = posts.filter(post => !taken.has(String(post.id))).sort((a, b) => immortalRank(a.id) - immortalRank(b.id))
  const passages: string[] = []
  for (let nth = 0; nth < quotes; nth++) if (!taken.has(`k${nth}`)) passages.push(`k${nth}`)
  let turn = 0
  for (let day = IMMORTAL_AUTO_FROM; day <= upTo; day = immortalDayShift(day, 1), turn++) {
    const eve = immortalDayShift(day, -1)
    const fresh = free.filter(post => post.day === eve).sort((a, b) => b.id - a.id)
    const older = free.filter(post => post.day < eve)
    const mine = [...fresh, ...older].slice(0, IMMORTAL_POSTS_A_DAY)
    const gone = new Set(mine.map(post => post.id))
    free = free.filter(post => !gone.has(post.id))
    const said = passages.splice(0, IMMORTAL_QUOTES_A_DAY)
    // A picture leads one day and a passage the next.
    const [first, second]: ImmortalRef[][] = turn % 2 ? [said, mine.map(post => post.id)] : [mine.map(post => post.id), said]
    const page: ImmortalRef[] = []
    for (let nth = 0; nth < Math.max(first.length, second.length); nth++) {
      if (nth < first.length) page.push(first[nth])
      if (nth < second.length) page.push(second[nth])
    }
    pages.set(day, page)
  }
  return pages
}

/* Sharing. */

/** What the Share button puts on the clipboard where it cannot put the thing itself. */
export function immortalShareText(item: ImmortalItem) {
  const credit = [item.by, item.work].filter(Boolean).join(', ')
  if (item.type === 'quote') return `“${item.text.trim()}”${credit ? `\n— ${credit}` : ''}`
  if (item.type === 'video') return item.href ?? item.text
  if (item.type === 'image') return [item.text.trim(), credit, item.image ?? item.href ?? ''].filter(Boolean).join('\n')
  return [item.text.trim(), item.href ?? ''].filter(Boolean).join('\n')
}
