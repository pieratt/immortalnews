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
 *   3. otherwise, by rule (`immortalSchedule`): fifteen Wvrld posts and
 *      fifteen passages a day, so a new page makes itself every morning.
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
export const IMMORTAL_COLUMNS = 5

/**
 * How many columns the page stands in, by how wide the window is: at
 * most so many px, so many columns. Wider than the last, all of them.
 * One means the columns fall away and the page is read straight down.
 * The stylesheet's breaks are these.
 */
export const IMMORTAL_NARROW: readonly (readonly [number, number])[] = [[620, 1], [820, 2], [1240, 3]]

/** Where everything on a day's page stands: one feature across the first two columns, and the columns. */
export type ImmortalLayout = { feature: ImmortalRef | null; columns: ImmortalRef[][] }

export function immortalEmptyLayout(): ImmortalLayout {
  return { feature: null, columns: Array.from({ length: IMMORTAL_COLUMNS }, () => []) }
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
  const raw = value as { feature?: unknown; columns?: unknown }
  if (!Array.isArray(raw.columns)) return null
  const seen = new Set<string>()
  const once = (ref: unknown): ref is ImmortalRef => {
    if (!isImmortalRef(ref) || seen.has(String(ref))) return false
    seen.add(String(ref))
    return true
  }
  const feature = once(raw.feature) ? raw.feature : null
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

/** A link's address the way it is said aloud: no scheme, no www, no slash on the end. */
export function immortalBareUrl(href: string) {
  return href.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '')
}

/** About how wide a column is, in px, and the space around what is in it. For the sums below only. */
const WIDE = 290
const AROUND = 36

/**
 * About how tall an item stands in a column, in px. Only for dealing
 * items out so the columns end near level: nothing is sized by it.
 * A picture is as wide as its column; where its shape is not known it
 * is taken to be a little taller than it is wide. `wide` is the width
 * of what is in a column, where that is known to differ from the usual.
 */
export function immortalHeight(item: ImmortalItem, wide = WIDE) {
  const across = Math.max(12, Math.round(44 * wide / WIDE))
  // Each line someone broke counts, and a wide character (kana, kanji) counts as two.
  const lines = (text: string) => text.trim().split('\n').reduce((sum, line) => {
    const chars = Array.from(line).reduce((count, char) => count + (char > '\u2e7f' ? 2 : 1), 0)
    return sum + Math.max(1, Math.ceil(chars / across))
  }, 0) * 21
  const credit = 24
  if (item.type === 'video') return Math.round(wide * 9 / 16) + credit + AROUND
  if (item.type === 'image') {
    return Math.round(wide * (item.ratio ?? 1.25)) + (item.text ? lines(item.text) + 8 : 0) + credit + AROUND
  }
  if (item.type === 'link') return (item.image ? Math.round(wide * 0.69) : 0) + lines(item.text) + credit + AROUND
  return lines(item.text) + credit + AROUND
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
  return dealt(feature, feature ? items.filter(item => item !== feature) : items, IMMORTAL_COLUMNS, WIDE)
}

/** The dealing and levelling above, for a feature already chosen, any number of columns, and columns so wide. */
function dealt(feature: ImmortalItem | null, rest: ImmortalItem[], count: number, wide: number): ImmortalLayout {
  type Placed = { item: ImmortalItem; at: number }
  const columns: Placed[][] = Array.from({ length: count }, () => [])
  const under = feature ? immortalFeatureHeight(feature) : 0
  const tall = columns.map((_, nth) => (nth < 2 ? under : 0))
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
  return { feature: feature?.ref ?? null, columns: columns.map(column => column.map(placed => placed.item.ref)) }
}

/**
 * A day's page for a window too narrow for all its columns: the same
 * things in fewer columns, set afresh so the columns end near level.
 * Nothing is saved; it is how the page is shown.
 *
 * A passage across the top stays there. A picture does not: across two
 * columns of three or of two it would be most of the page, so it heads
 * the first column as one more thing.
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
  const refs = poured ? [...(layout.feature === null ? [] : [layout.feature]), ...layout.columns.flat()] : immortalLayoutRefs(layout)
  const all = refs.map(ref => items[String(ref)]).filter(Boolean)
  const top = layout.feature !== null ? items[String(layout.feature)] : undefined
  const feature = top && top.type === 'quote' ? top : null
  const rest = all.filter(item => item !== feature)
  if (!poured) return dealt(feature, rest, count, wide)
  const under = feature ? immortalFeatureHeight(feature) : 0
  const over = Array.from({ length: count }, (_, nth) => (nth < 2 ? under : 0))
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
  return { feature: feature?.ref ?? null, columns: columns.map(column => column.map(item => item.ref)) }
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

export type ImmortalRecord = {
  days: Record<string, ImmortalLayout>
  held: ImmortalRef[]
  /** When each day's page went out, as the daily job stamped it. */
  out: Record<string, string>
  /** The days whose page the rule made, written down as it went out. */
  auto: string[]
}

export function immortalEmptyRecord(): ImmortalRecord {
  return { days: {}, held: [], out: {}, auto: [] }
}

const RECORD = 'immortal'

/** The record, out of the house profile's `imageHistory`. Empty where there is none. */
export function immortalRecordOf(history: unknown): ImmortalRecord {
  const record = immortalEmptyRecord()
  if (!Array.isArray(history)) return record
  for (const entry of history) {
    if (!entry || typeof entry !== 'object' || (entry as { type?: unknown }).type !== RECORD) continue
    const raw = entry as { days?: unknown; held?: unknown; out?: unknown; auto?: unknown }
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
  return [...rest, { type: RECORD, days: record.days, held: record.held, out: record.out, auto: record.auto }]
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
  posts: { id: number; day: string }[],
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
    const mine = take([...fresh, ...older], post => String(post.id), IMMORTAL_POSTS_A_DAY, day).map(post => post.id)
    const said = take(passages, ref => ref, IMMORTAL_QUOTES_A_DAY, day)
    // A picture leads one day and a passage the next.
    const [first, second]: ImmortalRef[][] = turn % 2 ? [said, mine] : [mine, said]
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
  const who = item.handle ? [item.by, `@${item.handle}`].filter(Boolean).join(' ') : item.by
  const credit = [who, item.work].filter(Boolean).join(', ')
  if (item.type === 'quote') return `“${item.text.trim()}”${credit ? `\n— ${credit}` : ''}`
  if (item.type === 'video') return item.href ?? item.text
  if (item.type === 'image') return [item.text.trim(), credit, item.image ?? item.href ?? ''].filter(Boolean).join('\n')
  return [item.text.trim(), item.href ?? ''].filter(Boolean).join('\n')
}
