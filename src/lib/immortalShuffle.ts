/**
 * Shuffling a day's page: the same things, stood somewhere else. A
 * reader rolls two dice. The first says which tumble, one to a face;
 * the second gives it its turn (which column, which way round). The
 * order within is drawn from a seed, so one roll always lands one way.
 * Nothing here is saved: it is the reader's own look at the page.
 */
import {
  IMMORTAL_COLUMNS,
  IMMORTAL_WIDE_AT,
  immortalCanFeature,
  immortalHeight,
  immortalLevelled,
  immortalPictured,
  immortalPoured,
  immortalShared,
  immortalTops,
  immortalWoven,
  type ImmortalItem,
  type ImmortalLayout,
  type ImmortalRef,
} from './immortalShared'

/**
 * The six tumbles, in the order of a die's faces.
 * - column: a column of nothing but passages, the rest by kind beside it
 * - authors: the same, with each writer's passages kept together
 * - blocks: pictures, films and links each in a run from column to
 *   column, with the passages set among them two at a time
 * - bands: a band of passages across the page, the other kinds in
 *   bands over and under it
 * - jumble: everything anywhere
 * - turn: the page as it stands, its columns changing places
 *
 * Only the first two stand passages together in number, and those in
 * one column, as many as fill it to the foot of the others. In the others every column has pictures in it, and no
 * more than a few passages stand together. And after any of them a
 * picture stands two columns wide, across the top or at the head of two
 * other columns.
 */
export const IMMORTAL_TUMBLES = ['column', 'authors', 'blocks', 'bands', 'jumble', 'turn'] as const
export type ImmortalTumble = (typeof IMMORTAL_TUMBLES)[number]

/** What the dice send the page. */
export const IMMORTAL_SHUFFLE_EVENT = 'immortal:shuffle'
export type ImmortalRoll = { tumble: number; turn: number; seed: number; /** Whose page, where several stand together; none named, all of them. */ day?: string }

type Random = () => number

/** The same numbers every time from the same seed. */
export function immortalRandom(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let next = state
    next = Math.imul(next ^ (next >>> 15), next | 1)
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61)
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296
  }
}

function mixed<T>(list: T[], random: Random): T[] {
  const out = list.slice()
  for (let at = out.length - 1; at > 0; at--) {
    const other = Math.floor(random() * (at + 1))
    ;[out[at], out[other]] = [out[other], out[at]]
  }
  return out
}

const KINDS: ImmortalItem['type'][] = ['quote', 'image', 'video', 'link']

/** The kinds, in some order, each kind's things in some order. */
function kinds(items: ImmortalItem[], random: Random): ImmortalItem[][] {
  return mixed(KINDS, random)
    .map(kind => mixed(items.filter(item => item.type === kind), random))
    .filter(group => group.length > 0)
}

/** Each writer's passages together, the writers in some order. */
function byWriter(passages: ImmortalItem[], random: Random): ImmortalItem[] {
  const writers = new Map<string, ImmortalItem[]>()
  for (const item of passages) {
    const who = item.by || item.work || item.key
    writers.set(who, [...(writers.get(who) ?? []), item])
  }
  return mixed([...writers.values()], random).flatMap(theirs => mixed(theirs, random))
}

/** The column given over to passages; -1 where none is. */
export function immortalPassageColumn(layout: ImmortalLayout, items: Record<string, ImmortalItem>): number {
  return layout.columns.findIndex(column => column.length >= GATHERED && column.every(ref => items[String(ref)]?.type === 'quote'))
}

/**
 * Something to stand across the top: not what is there now, and of a
 * size to stand there (a passage short enough for large type, a
 * picture not much taller than wide), where there is one.
 */
function lead(items: ImmortalItem[], now: ImmortalRef | null, random: Random, picture: boolean): ImmortalItem | null {
  const fits = (item: ImmortalItem) => immortalCanFeature(item)
    && (item.type === 'image' ? (item.ratio ?? 0.75) <= 1.3 : item.text.trim().length <= 180)
  let from = items.filter(fits)
  if (!from.length) from = items.filter(immortalCanFeature)
  if (picture && from.some(item => item.type === 'image')) from = from.filter(item => item.type === 'image')
  const others = from.filter(item => String(item.ref) !== String(now))
  const pool = others.length ? others : from
  return pool.length ? pool[Math.floor(random() * pool.length)] : null
}

/** How many passages may stand together in a column, outside a column given over to them. */
export const IMMORTAL_PASSAGES_TOGETHER = 3

/** How many make a column of passages, at the fewest. */
const GATHERED = 4

/** A column of nothing but passages: a group that should be left whole. */
const whole = (column: ImmortalItem[]) => column.length >= GATHERED && column.every(item => item.type === 'quote')

/**
 * The page as it stands with its columns moved along, and each run of
 * one kind within a column in a new order. Then the feet are evened:
 * a column that moves under the feature, or under a wide picture,
 * stands taller than one that leaves. A column of nothing
 * but passages neither gives nor takes.
 */
function turned(columns: ImmortalItem[][], tops: number[], turn: number, random: Random): ImmortalItem[][] {
  const by = 1 + ((turn - 1) % (IMMORTAL_COLUMNS - 1))
  const into: ImmortalItem[][] = columns.map(() => [])
  columns.forEach((column, nth) => {
    const runs: ImmortalItem[][] = []
    for (const item of column) {
      const last = runs[runs.length - 1]
      if (last && last[0].type === item.type) last.push(item)
      else runs.push([item])
    }
    into[(nth + by) % IMMORTAL_COLUMNS] = runs.flatMap(run => mixed(run, random))
  })
  const tall = into.map((column, nth) => tops[nth] + column.reduce((sum, item) => sum + immortalHeight(item), 0))
  const open = into.map((_, nth) => nth).filter(nth => !whole(into[nth]))
  for (let turnOf = 0; turnOf < 16 && open.length > 1; turnOf++) {
    const most = open.reduce((a, b) => (tall[b] > tall[a] ? b : a))
    const least = open.reduce((a, b) => (tall[b] < tall[a] ? b : a))
    // The lowest thing in it that is not one of the other sites, which stay with their columns.
    const at = into[most].map(item => item.type !== 'portal').lastIndexOf(true)
    const last = into[most][at]
    if (!last || immortalHeight(last) >= tall[most] - tall[least]) break
    const said = (item: ImmortalItem | undefined) => item?.type === 'quote'
    // A column keeps its last picture, and does not take a passage where it would make too many together.
    if (!said(last) && into[most].filter(item => !said(item)).length < 2) break
    const foot = into[least].slice(-IMMORTAL_PASSAGES_TOGETHER)
    if (said(last) && foot.length === IMMORTAL_PASSAGES_TOGETHER && foot.every(said)) break
    into[most].splice(at, 1)
    into[least].push(last)
    tall[most] -= immortalHeight(last)
    tall[least] += immortalHeight(last)
  }
  return into
}

/**
 * A day's page after one tumble. Everything on it is still on it, once.
 * A page with nothing across its top is left with nothing there.
 */
export function immortalTumbled(
  layout: ImmortalLayout,
  items: Record<string, ImmortalItem>,
  tumble: ImmortalTumble,
  turn: number,
  random: Random,
): ImmortalLayout {
  const known = (ref: ImmortalRef) => Boolean(items[String(ref)])
  const refs = immortalPoured(layout)
  // What the page names but cannot show keeps its place at the foot of the last column.
  const lost = refs.filter(ref => !known(ref))
  const out = (columns: ImmortalItem[][]): ImmortalLayout => ({
    feature: feature?.ref ?? null,
    wide: wide ? { ref: wide.ref, column: across } : null,
    columns: columns.map((column, nth) => [...hung(column, nth).map(item => item.ref), ...(nth === IMMORTAL_COLUMNS - 1 ? lost : [])]),
    ...(layout.today ? { today: layout.today } : {}),
    ...(layout.off ? { off: layout.off } : {}),
  })
  const all = refs.filter(known).map(ref => items[String(ref)])
  const standing = layout.feature !== null && known(layout.feature) ? items[String(layout.feature)] : null

  const was = layout.wide && known(layout.wide.ref) ? layout.wide : null
  const passages = all.filter(item => item.type === 'quote')
  const gathered = (tumble === 'column' || tumble === 'authors') && passages.length >= GATHERED
  const feature = tumble === 'turn' || !standing ? standing : lead(all, standing.ref, random, gathered)
  // A picture two columns wide: the feature, or another, somewhere it is not now.
  const stays = tumble === 'turn' && was ? items[String(was.ref)] : null
  const wide = immortalPictured(feature ?? undefined)
    ? null
    : stays ?? lead(all.filter(item => item !== feature && immortalPictured(item)), was?.ref ?? null, random, true)
  const places = IMMORTAL_WIDE_AT.filter(at => at !== was?.column)
  const across = places[Math.floor(random() * places.length)]
  // The day's own things stay together at the top, in whichever column is clear.
  const tops = immortalTops(feature, wide, across, (layout.today ?? []).filter(known).map(ref => items[String(ref)]))
  const every = tops.map((_, nth) => nth)
  // The column for the passages, where there is to be one. Never the one they are in already: the column jumps.
  let to = -1
  if (gathered) {
    const now = immortalPassageColumn(layout, items)
    to = (turn - 1) % IMMORTAL_COLUMNS
    if (to === now) to = (to + 1 + Math.floor(random() * (IMMORTAL_COLUMNS - 1))) % IMMORTAL_COLUMNS
  }
  // The other sites are no group: each goes to a column of its own, and the rest is dealt out round them.
  const windows = tumble === 'turn' ? [] : all.filter(item => item.type === 'portal')
  const theirs = new Map<number, ImmortalItem>()
  if (windows.length) {
    const free = mixed(every.filter(nth => nth !== to), random)
    windows.forEach((item, nth) => {
      theirs.set(free[nth], item)
      tops[free[nth]] += immortalHeight(item)
    })
  }
  const hung = (column: ImmortalItem[], nth: number) => {
    const item = theirs.get(nth)
    if (!item) return column
    const at = Math.min(column.length, 1 + Math.floor(random() * column.length))
    return [...column.slice(0, at), item, ...column.slice(at)]
  }

  if (tumble === 'turn') {
    const columns = every.map(nth => (layout.columns[nth] ?? []).filter(known).map(ref => items[String(ref)]).filter(item => item !== wide))
    return out(turned(columns, tops, turn, random))
  }

  const rest = all.filter(item => item !== feature && item !== wide && item.type !== 'portal')
  const said = rest.filter(item => item.type === 'quote')
  const others = rest.filter(item => item.type !== 'quote')

  if (gathered) {
    const writers = tumble === 'authors' ? byWriter(said, random) : mixed(said, random)
    // As many as stand level with the rest of the page; the others go among the pictures.
    const level = (tops.reduce((sum, top) => sum + top, 0) + rest.reduce((sum, item) => sum + immortalHeight(item), 0)) / IMMORTAL_COLUMNS
    let tall = tops[to]
    let many = 0
    while (many < writers.length && (many < GATHERED || tall + immortalHeight(writers[many]) / 2 < level)) tall += immortalHeight(writers[many++])
    const pictured = tumble === 'authors' ? mixed(others, random) : kinds(others, random).flat()
    const among = every.filter(nth => nth !== to)
    const dealt = immortalShared([...pictured, ...writers.slice(many)], tops, false, 2, among)
    // Few passages are left to even the others with, so they change things among themselves; each keeps its kinds together.
    const beside = immortalLevelled({
      others: among.map(nth => dealt.others[nth]), passages: among.map(nth => dealt.passages[nth]),
    }, among.map(nth => tops[nth]), 2)
    const place = new Map(pictured.map((item, nth) => [item, nth]))
    return out(every.map(nth => {
      if (nth === to) return writers.slice(0, many)
      const at = among.indexOf(nth)
      return immortalWoven(beside.others[at].slice().sort((a, b) => place.get(a)! - place.get(b)!), beside.passages[at], 2, false)
    }))
  }

  if (tumble === 'blocks') {
    // One kind after another, down a column and on into the next, from the left or from the right;
    // the passages among them by twos, every other column opening on a pair.
    const pictured = kinds(others, random).flat()
    const run = immortalShared([...(turn % 2 ? pictured : pictured.slice().reverse()), ...mixed(said, random)], tops, true, 2)
    return out(every.map(nth => immortalWoven(run.others[nth], run.passages[nth], 2, (nth + turn) % 2 === 1)))
  }

  if (tumble === 'bands') {
    // Each column: the first of its pictures, then its passages, then the rest, kind by kind.
    const pictured = kinds(others, random).flat()
    const band = immortalShared([...pictured, ...mixed(said, random)], tops, false, IMMORTAL_PASSAGES_TOGETHER)
    return out(every.map(nth => immortalWoven(band.others[nth], band.passages[nth], IMMORTAL_PASSAGES_TOGETHER, false)))
  }

  // Jumble: anything beside anything, a passage or two at a time.
  const loose = immortalLevelled(immortalShared(mixed(rest, random), tops, false, 2), tops, 2)
  return out(every.map(nth => immortalWoven(loose.others[nth], loose.passages[nth], 1 + Math.floor(random() * 2), random() < 0.4)))
}
