/**
 * A member's arrangement of their page on the Shelves site (`/shelves`).
 *
 * The page is a list of shelves. Each shelf holds its own things, in
 * order, and may carry a title. What is on a shelf stays on that shelf
 * at every screen width: a narrow screen draws the same shelf smaller.
 *
 *   { title: 'Summer', items: [123, 'space', 456] }
 *
 *   123       a thing (the post's id)
 *   'space'   one thing's width of nothing
 *   []        a whole shelf of nothing
 *
 * It is kept with the member's other page preferences, as one record in
 * `UserProfile.imageHistory`:
 * `{ type: 'shelvesOrder', shelves: [...], binned: [...] }`.
 * No record means newest first, packed onto shelves as they fill.
 *
 * `binned` is the things the member dragged to the bin. They are left
 * off this page and nothing else: the posts themselves are untouched,
 * so the bin can always be undone.
 *
 * An earlier version saved one flat run (`order: [123, 'space', 'shelf']`)
 * that wrapped to fit the window. That is still read, and packed onto
 * shelves the first time it is shown.
 */

export const SHELVES_SPACE = 'space'
export type ShelvesItem = number | typeof SHELVES_SPACE
/**
 * How one hung picture is drawn: its size against the usual, how far
 * above the shelf, and how far to one side of its place (left is less
 * than nothing). Lift and shift are in shelf heights.
 */
export type ShelvesLook = { scale: number; lift: number; shift: number }
export const SHELVES_LOOK: ShelvesLook = { scale: 1, lift: 0.2, shift: 0 }
export const SHELVES_SCALE = [0.4, 2.6] as const
/** Below nothing, a picture dips under the shelf's edge: something peering over it. */
export const SHELVES_LIFT = [-0.7, 0.9] as const
export const SHELVES_SHIFT = [-1.5, 1.5] as const

export type ShelvesRowSaved = {
  title: string
  items: ShelvesItem[]
  /** Widths of the spaces on this shelf, by their place in `items`, in shelf heights. Unset is `SHELVES_WIDE`. */
  wides?: Record<string, number>
  /** Looks of the pictures on this shelf, by their place in `items`: [scale, lift, shift]. */
  looks?: Record<string, [number, number, number]>
}

/** How wide a space is unless it was dragged, and how narrow and wide it can go. */
export const SHELVES_WIDE = 0.8
export const SHELVES_WIDE_RANGE = [0.1, 4.5] as const

const clamp = (value: number, [low, high]: readonly [number, number]) => Math.max(low, Math.min(high, value))

function cleanWides(raw: unknown, items: readonly ShelvesItem[]): Record<string, number> | null {
  if (!raw || typeof raw !== 'object') return null
  const out: Record<string, number> = {}
  for (const [at, wide] of Object.entries(raw as Record<string, unknown>)) {
    const index = Number(at)
    if (!Number.isInteger(index) || items[index] !== SHELVES_SPACE) continue
    if (typeof wide !== 'number' || !Number.isFinite(wide)) continue
    out[index] = Math.round(clamp(wide, SHELVES_WIDE_RANGE) * 100) / 100
  }
  return Object.keys(out).length ? out : null
}

function cleanLooks(raw: unknown, items: readonly ShelvesItem[]): Record<string, [number, number, number]> | null {
  if (!raw || typeof raw !== 'object') return null
  const out: Record<string, [number, number, number]> = {}
  for (const [at, look] of Object.entries(raw as Record<string, unknown>)) {
    const index = Number(at)
    if (!Number.isInteger(index) || typeof items[index] !== 'number') continue
    if (!Array.isArray(look) || look.length < 2) continue
    if (!look.every(part => typeof part === 'number' && Number.isFinite(part))) continue
    out[index] = [
      Math.round(clamp(look[0] as number, SHELVES_SCALE) * 100) / 100,
      Math.round(clamp(look[1] as number, SHELVES_LIFT) * 100) / 100,
      // Saved before pictures could move sideways: in its place.
      Math.round(clamp((look[2] as number | undefined) ?? 0, SHELVES_SHIFT) * 100) / 100,
    ]
  }
  return Object.keys(out).length ? out : null
}

/** A whole empty shelf, in the old flat run. */
const LEGACY_EMPTY = 'shelf'
type LegacyToken = ShelvesItem | typeof LEGACY_EMPTY

export const SHELVES_ROWS_MAX = 200
export const SHELVES_ITEMS_MAX = 800
export const SHELVES_TITLE_MAX = 80
/**
 * The most one shelf holds, spaces counted. It shows them a few at a
 * time (`SHELVES_FACE`), so this is only a ceiling on how long one
 * shelf can get.
 */
export const SHELVES_SHELF_MAX = 40
/** How many of them show at once. A shelf with more turns to show the next few. */
export const SHELVES_FACE = 5

const RECORD = 'shelvesOrder'

/* ---------- how much a shelf holds ---------- */

/**
 * Widths at full size, in px, of the drawing in `shelves.css`: a shelf
 * has 912 of room, things stand 184 tall at most, 15 apart. A book is
 * taken at a typical cover's shape; its real one is not known here.
 */
const ROOM = 912
const APART = 15
const WIDTH: Record<string, number> = { amazon: 126, music: 160, video: 196, art: 150, space: 147 }

const widthOf = (piece: { kind: string } | typeof SHELVES_SPACE): number => (
  piece === SHELVES_SPACE ? WIDTH.space : WIDTH[piece.kind] ?? WIDTH.music
)

/* ---------- reading and writing the record ---------- */

function cleanItems(raw: unknown, budget: { left: number }): ShelvesItem[] {
  if (!Array.isArray(raw)) return []
  const out: ShelvesItem[] = []
  for (const token of raw) {
    if (budget.left <= 0) break
    // The same thing may stand in more than one place: a member can copy it.
    if (token === SHELVES_SPACE || (typeof token === 'number' && Number.isInteger(token) && token > 0)) {
      out.push(token)
      budget.left -= 1
    }
  }
  return out
}

/** Anything → valid shelves. A thing may be listed more than once: it was copied. */
export function cleanShelvesRows(raw: unknown): ShelvesRowSaved[] {
  if (!Array.isArray(raw)) return []
  const budget = { left: SHELVES_ITEMS_MAX }
  const rows: ShelvesRowSaved[] = []
  for (const row of raw.slice(0, SHELVES_ROWS_MAX)) {
    if (!row || typeof row !== 'object') continue
    const { title, items, looks, wides } = row as { title?: unknown; items?: unknown; looks?: unknown; wides?: unknown }
    const kept = cleanItems(items, budget)
    const keptLooks = cleanLooks(looks, kept)
    const keptWides = cleanWides(wides, kept)
    rows.push({
      title: typeof title === 'string' ? title.replace(/\s+/g, ' ').trim().slice(0, SHELVES_TITLE_MAX) : '',
      items: kept,
      ...(keptLooks ? { looks: keptLooks } : {}),
      ...(keptWides ? { wides: keptWides } : {}),
    })
  }
  return rows
}

function cleanLegacy(raw: unknown): LegacyToken[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<number>()
  const out: LegacyToken[] = []
  for (const token of raw.slice(0, SHELVES_ITEMS_MAX)) {
    if (token === SHELVES_SPACE || token === LEGACY_EMPTY) out.push(token)
    else if (typeof token === 'number' && Number.isInteger(token) && token > 0 && !seen.has(token)) {
      seen.add(token)
      out.push(token)
    }
  }
  return out
}

/** Anything → the ids in the bin. `placed` are on a shelf, so not in it. */
export function cleanShelvesBinned(raw: unknown, placed: ReadonlySet<number> = new Set()): number[] {
  if (!Array.isArray(raw)) return []
  const out = new Set<number>()
  for (const id of raw.slice(0, SHELVES_ITEMS_MAX)) {
    if (typeof id === 'number' && Number.isInteger(id) && id > 0 && !placed.has(id)) out.add(id)
  }
  return [...out]
}

const placedIn = (rows: readonly ShelvesRowSaved[]) => new Set(
  rows.flatMap(row => row.items.filter((item): item is number => typeof item === 'number')),
)

export type ShelvesSaved = {
  /** The member's shelves. Null when they have not arranged any. */
  rows: ShelvesRowSaved[] | null
  /** Things the member put in the bin: left off the page, not deleted. */
  binned: number[]
  /** Pictures the member has added as art. Their other picture posts are not on the shelves. */
  art: number[]
  /** The old flat run, when that is all there is. */
  legacy: LegacyToken[]
}

/** What the member has saved, in whichever shape it was saved. */
export function shelvesSaved(profile?: { imageHistory?: unknown } | null): ShelvesSaved {
  const history = Array.isArray(profile?.imageHistory) ? profile.imageHistory : []
  const found = history.find(
    rec => rec && typeof rec === 'object' && (rec as { type?: unknown }).type === RECORD,
  ) as { shelves?: unknown; order?: unknown; binned?: unknown; art?: unknown } | undefined
  const art = cleanShelvesBinned(found?.art)
  if (Array.isArray(found?.shelves)) {
    const rows = cleanShelvesRows(found.shelves)
    return { rows, binned: cleanShelvesBinned(found.binned, placedIn(rows)), art, legacy: [] }
  }
  return { rows: null, binned: [], art, legacy: cleanLegacy(found?.order) }
}

/**
 * `imageHistory` with the shelves and the bin set. The list of art is
 * carried over as it was: arranging does not change what is art.
 */
export function withShelvesRows(history: unknown, rows: ShelvesRowSaved[], binned: number[] = []): unknown[] {
  const all = Array.isArray(history) ? history : []
  const rest = all.filter(
    rec => !(rec && typeof rec === 'object' && (rec as { type?: unknown }).type === RECORD),
  )
  const art = shelvesSaved({ imageHistory: all }).art
  if (!rows.length && !binned.length && !art.length) return rest
  return [...rest, {
    type: RECORD,
    ...(rows.length || binned.length ? { shelves: rows } : {}),
    ...(binned.length ? { binned } : {}),
    ...(art.length ? { art } : {}),
  }]
}

/**
 * The shelves with one thing stood at the front of some of them: the
 * shelves at the places in `at`, and a new shelf for each title in
 * `titles`, set above the rest. A thing already on a chosen shelf moves
 * to its front. Looks and widths are kept by place, so they move along
 * with the things they belong to.
 */
export function placeOnShelves(
  rows: readonly ShelvesRowSaved[],
  id: number,
  at: readonly number[],
  titles: readonly string[] = [],
): ShelvesRowSaved[] {
  const chosen = new Set(at)
  /** `by` re-keyed for `items` once the thing at `gone` (if any) is taken out and one is put at the front. */
  const moved = <T,>(by: Record<string, T> | undefined, gone: number): Record<string, T> | undefined => {
    if (!by) return undefined
    const out: Record<string, T> = {}
    for (const [key, value] of Object.entries(by)) {
      const was = Number(key)
      if (was === gone) continue
      out[String(gone >= 0 && was > gone ? was : was + 1)] = value
    }
    return Object.keys(out).length ? out : undefined
  }
  const placed = rows.map((row, index): ShelvesRowSaved => {
    if (!chosen.has(index)) return row
    const gone = row.items.indexOf(id)
    const looks = moved(row.looks, gone)
    const wides = moved(row.wides, gone)
    return {
      title: row.title,
      items: [id, ...row.items.filter(item => item !== id)],
      ...(looks ? { looks } : {}),
      ...(wides ? { wides } : {}),
    }
  })
  const fresh = cleanShelvesRows(titles.map(title => ({ title, items: [id] }))).filter(row => row.title)
  return [...fresh, ...placed]
}

/**
 * The shelves with one retitled: the first whose title is `from`
 * (whatever its capitals) is called `to`. Null when no shelf has that
 * title, or the new one is empty.
 */
export function renameShelf(rows: readonly ShelvesRowSaved[], from: string, to: string): ShelvesRowSaved[] | null {
  const want = from.replace(/\s+/g, ' ').trim().toLowerCase()
  const title = to.replace(/\s+/g, ' ').trim().slice(0, SHELVES_TITLE_MAX)
  const at = rows.findIndex(row => row.title.toLowerCase() === want)
  if (!want || !title || at < 0) return null
  return rows.map((row, index) => (index === at ? { ...row, title } : row))
}

/** `imageHistory` with one more picture listed as art. Nothing else changes. */
export function withShelvesArt(history: unknown, id: number): unknown[] {
  const all = Array.isArray(history) ? history : []
  const found = all.find(
    rec => rec && typeof rec === 'object' && (rec as { type?: unknown }).type === RECORD,
  ) as Record<string, unknown> | undefined
  const art = [...new Set([...shelvesSaved({ imageHistory: all }).art, id])].slice(-SHELVES_ITEMS_MAX)
  const rest = all.filter(rec => rec !== found)
  return [...rest, { ...(found ?? { type: RECORD }), art }]
}

/* ---------- laying things out ---------- */

export type ShelvesRowOf<T> = {
  title: string
  pieces: (T | typeof SHELVES_SPACE)[]
  /** One for each piece, in step with `pieces`: a hung picture's look, if it was given one. */
  looks?: (ShelvesLook | null)[]
  /** One for each piece, in step with `pieces`: a space's width, if it was given one. */
  wides?: (number | null)[]
}

/** Fill shelves in order, starting a new one when the next piece will not fit. */
function pack<T extends { kind: string }>(
  run: readonly (T | typeof SHELVES_SPACE | typeof LEGACY_EMPTY)[],
): ShelvesRowOf<T>[] {
  const rows: ShelvesRowOf<T>[] = []
  let open: ShelvesRowOf<T> | null = null
  let used = 0
  for (const piece of run) {
    if (piece === LEGACY_EMPTY) {
      rows.push({ title: '', pieces: [] })
      open = null
      continue
    }
    const width = widthOf(piece)
    if (!open || open.pieces.length >= SHELVES_FACE || used + APART + width > ROOM) {
      open = { title: '', pieces: [] }
      rows.push(open)
      used = -APART
    }
    open.pieces.push(piece)
    used += APART + width
  }
  return rows
}

/**
 * New arrivals: things the member's saved shelves have not seen, and
 * that are not in the bin. On their own page these wait off the shelves
 * until the member puts them somewhere. With no shelves saved there is
 * nothing to wait for: everything is packed newest first.
 */
export function waitingShelves<T extends { id: number }>(all: readonly T[], saved: ShelvesSaved): T[] {
  if (!saved.rows) return []
  const placed = placedIn(saved.rows)
  const binned = new Set(saved.binned)
  return all.filter(thing => !placed.has(thing.id) && !binned.has(thing.id))
}

/**
 * The page's shelves: `things` (newest first) laid out the way the
 * member saved them. Things the arrangement has not seen get shelves of
 * their own at the top, as new arrivals. Things it lists that are gone
 * are skipped, and things in the bin are left out. With nothing saved, everything is packed newest first.
 */
export function arrangeShelves<T extends { id: number; kind: string }>(
  all: readonly T[],
  saved: ShelvesSaved,
  /** Leave new arrivals off the shelves: they are waiting to be placed (`waitingShelves`). */
  hold = false,
): ShelvesRowOf<T>[] {
  const binned = new Set(saved.binned)
  const things = all.filter(thing => !binned.has(thing.id))
  const byId = new Map(things.map(thing => [thing.id, thing]))
  if (saved.rows) {
    const placed = placedIn(saved.rows)
    const fresh = hold ? [] : pack(things.filter(thing => !placed.has(thing.id)))
    const kept = saved.rows.map(row => {
      const pieces: (T | typeof SHELVES_SPACE)[] = []
      const looks: (ShelvesLook | null)[] = []
      const wides: (number | null)[] = []
      row.items.forEach((item, at) => {
        const piece = item === SHELVES_SPACE ? item : byId.get(item)
        if (!piece) return
        pieces.push(piece)
        const look = row.looks?.[at]
        looks.push(look ? { scale: look[0], lift: look[1], shift: look[2] } : null)
        wides.push(row.wides?.[at] ?? null)
      })
      return { title: row.title, pieces, looks, wides }
    })
    return [...fresh, ...kept]
  }
  if (saved.legacy.length) {
    const placed = new Set(saved.legacy.filter((token): token is number => typeof token === 'number'))
    return pack<T>([
      ...things.filter(thing => !placed.has(thing.id)),
      ...saved.legacy.flatMap((token): (T | typeof SHELVES_SPACE | typeof LEGACY_EMPTY)[] => {
        if (typeof token !== 'number') return [token]
        const thing = byId.get(token)
        return thing ? [thing] : []
      }),
    ])
  }
  return pack(things)
}

/* ---------- the front page ---------- */

/** How many shelves the front page shows. */
export const SHELVES_FEED_MAX = 30
/** Things filed within this long of a shelf's newest thing came in the same update. */
export const SHELVES_FEED_SPAN = 24 * 60 * 60 * 1000

export type ShelvesFeedRow<T> = ShelvesRowOf<T> & {
  /** Whose shelf it is. */
  owner: string
  /** When it last changed: when its newest thing was filed. */
  at: number
  /** The things that came in that last update. */
  fresh: number[]
}

/**
 * The front page: every member's shelves, as each member arranged and
 * titled them, the most recently updated first. A shelf is updated
 * when a thing is filed onto it, and the things filed together at the
 * end are that update.
 */
export function feedShelves<T extends { id: number; kind: string; at: number }>(
  members: readonly { owner: string; things: readonly T[]; saved: ShelvesSaved }[],
  max = SHELVES_FEED_MAX,
): ShelvesFeedRow<T>[] {
  const rows: ShelvesFeedRow<T>[] = []
  for (const member of members) {
    for (const row of arrangeShelves(member.things, member.saved)) {
      const things = row.pieces.filter((piece): piece is T => typeof piece !== 'string')
      if (!things.length) continue
      const at = Math.max(...things.map(thing => thing.at))
      const fresh = [...new Set(things.filter(thing => thing.at > at - SHELVES_FEED_SPAN).map(thing => thing.id))]
      rows.push({ ...row, owner: member.owner, at, fresh })
    }
  }
  return rows.sort((a, b) => b.at - a.at).slice(0, max)
}
