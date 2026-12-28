/**
 * Shuffling a day's page: the same things, stood somewhere else. A
 * reader rolls two dice. The first says which tumble, one to a face;
 * the second gives it its turn (which column, which way round). The
 * order within is drawn from a seed, so one roll always lands one way.
 * Nothing here is saved: it is the reader's own look at the page.
 */
import {
  IMMORTAL_COLUMNS,
  immortalCanFeature,
  immortalFeatureHeight,
  immortalHeight,
  type ImmortalItem,
  type ImmortalLayout,
  type ImmortalRef,
} from './immortalShared'

/**
 * The six tumbles, in the order of a die's faces.
 * - column: every passage in one column, the rest in bands by kind
 * - authors: every passage in one column, each writer's kept together
 * - blocks: pictures, films and links each in a run from column to
 *   column, with the passages set among them two at a time
 * - bands: a band of passages across the page, the other kinds in
 *   bands over and under it
 * - jumble: everything anywhere
 * - turn: the page as it stands, its columns changing places
 *
 * Only the first two stand passages together in number, and those in
 * one column. In the others every column has pictures in it, and no
 * more than a few passages stand together.
 */
export const IMMORTAL_TUMBLES = ['column', 'authors', 'blocks', 'bands', 'jumble', 'turn'] as const
export type ImmortalTumble = (typeof IMMORTAL_TUMBLES)[number]

/** What the dice send the page. */
export const IMMORTAL_SHUFFLE_EVENT = 'immortal:shuffle'
export type ImmortalRoll = { tumble: number; turn: number; seed: number }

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

/** The column the passages stand in, where one column has them all; -1 where they are spread. */
export function immortalPassageColumn(layout: ImmortalLayout, items: Record<string, ImmortalItem>): number {
  const counts = layout.columns.map(column => column.filter(ref => items[String(ref)]?.type === 'quote').length)
  const all = counts.reduce((sum, count) => sum + count, 0)
  return all < 2 ? -1 : counts.indexOf(all)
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

/** Each to the shortest so far of the columns named, in the order given. */
function deal(list: ImmortalItem[], into: ImmortalItem[][], tall: number[], among: number[]) {
  for (const item of list) {
    let to = among[0]
    for (const nth of among) if (tall[nth] < tall[to]) to = nth
    into[to].push(item)
    tall[to] += immortalHeight(item)
  }
}

/** How many passages may stand together in a column, outside a column given over to them. */
export const IMMORTAL_PASSAGES_TOGETHER = 3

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
function woven(others: ImmortalItem[], passages: ImmortalItem[], together: number, first: boolean): ImmortalItem[] {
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
 * alone while there is a picture to give it.
 */
function shared(rest: ImmortalItem[], under: number, pour: boolean, together: number) {
  const others: ImmortalItem[][] = Array.from({ length: IMMORTAL_COLUMNS }, () => [])
  const passages: ImmortalItem[][] = Array.from({ length: IMMORTAL_COLUMNS }, () => [])
  const tall = others.map((_, nth) => (nth < 2 ? under : 0))
  const every = others.map((_, nth) => nth)
  const pictured = rest.filter(item => item.type !== 'quote')
  const said = rest.filter(item => item.type === 'quote')
  if (pour) {
    // In the order given, down a column and on into the next: each column its share of them.
    const all = rest.reduce((sum, item) => sum + immortalHeight(item), 0)
    const theirs = pictured.reduce((sum, item) => sum + immortalHeight(item), 0)
    const level = (2 * under + all) / IMMORTAL_COLUMNS
    const share = (nth: number) => Math.max(0, level - (nth < 2 ? under : 0)) * (all ? theirs / all : 0)
    let at = 0
    let held = 0
    pictured.forEach((item, nth) => {
      const height = immortalHeight(item)
      const left = pictured.length - nth
      while (at < IMMORTAL_COLUMNS - 1 && others[at].length > 0
        && (held + height / 2 > share(at) || left <= IMMORTAL_COLUMNS - 1 - at)) {
        at++
        held = 0
      }
      others[at].push(item)
      held += height
      tall[at] += height
    })
  } else {
    pictured.slice(0, IMMORTAL_COLUMNS).forEach((item, nth) => {
      others[nth].push(item)
      tall[nth] += immortalHeight(item)
    })
    deal(pictured.slice(IMMORTAL_COLUMNS), others, tall, every)
  }
  // A column takes no more passages than what else is in it can part.
  for (const item of said) {
    const room = every.filter(nth => passages[nth].length < together * (others[nth].length + 1))
    deal([item], passages, tall, room.length ? room : every)
  }
  return { others, passages }
}

/** A column that is all one kind: a group that should be left whole. */
const whole = (column: ImmortalItem[]) => column.length >= 4 && column.every(item => item.type === column[0].type)

/**
 * The page as it stands with its columns moved along, and each run of
 * one kind within a column in a new order. Then the feet are evened:
 * the first two columns stand under the feature, so a column that
 * moves there stands taller than one that leaves. A column that is all
 * one kind neither gives nor takes.
 */
function turned(columns: ImmortalItem[][], under: number, turn: number, random: Random): ImmortalItem[][] {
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
  const tall = into.map((column, nth) => (nth < 2 ? under : 0) + column.reduce((sum, item) => sum + immortalHeight(item), 0))
  const open = into.map((_, nth) => nth).filter(nth => !whole(into[nth]))
  for (let turnOf = 0; turnOf < 16 && open.length > 1; turnOf++) {
    const most = open.reduce((a, b) => (tall[b] > tall[a] ? b : a))
    const least = open.reduce((a, b) => (tall[b] < tall[a] ? b : a))
    const last = into[most][into[most].length - 1]
    if (!last || immortalHeight(last) >= tall[most] - tall[least]) break
    into[most].pop()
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
  const refs = [...(layout.feature === null ? [] : [layout.feature]), ...layout.columns.flat()]
  // What the page names but cannot show keeps its place at the foot of the last column.
  const lost = refs.filter(ref => !known(ref))
  const out = (feature: ImmortalItem | null, columns: ImmortalItem[][]): ImmortalLayout => ({
    feature: feature?.ref ?? null,
    columns: columns.map((column, nth) => [...column.map(item => item.ref), ...(nth === IMMORTAL_COLUMNS - 1 ? lost : [])]),
  })
  const all = refs.filter(known).map(ref => items[String(ref)])
  const standing = layout.feature !== null && known(layout.feature) ? items[String(layout.feature)] : null

  if (tumble === 'turn') {
    const columns = Array.from({ length: IMMORTAL_COLUMNS }, (_, nth) => (layout.columns[nth] ?? []).filter(known).map(ref => items[String(ref)]))
    return out(standing, turned(columns, standing ? immortalFeatureHeight(standing) : 0, turn, random))
  }

  const passages = all.filter(item => item.type === 'quote')
  const gathered = (tumble === 'column' || tumble === 'authors') && passages.length > 1
  const feature = standing ? lead(all, standing.ref, random, gathered) : null
  const rest = all.filter(item => item !== feature)
  const under = feature ? immortalFeatureHeight(feature) : 0
  const into: ImmortalItem[][] = Array.from({ length: IMMORTAL_COLUMNS }, () => [])
  const tall = into.map((_, nth) => (nth < 2 ? under : 0))
  const every = into.map((_, nth) => nth)

  if (gathered) {
    // Never the column they are in already: the column jumps.
    const was = immortalPassageColumn(layout, items)
    let to = (turn - 1) % IMMORTAL_COLUMNS
    if (to === was) to = (to + 1 + Math.floor(random() * (IMMORTAL_COLUMNS - 1))) % IMMORTAL_COLUMNS
    const theirs = rest.filter(item => item.type === 'quote')
    into[to] = tumble === 'authors' ? byWriter(theirs, random) : mixed(theirs, random)
    const others = rest.filter(item => item.type !== 'quote')
    deal(tumble === 'authors' ? mixed(others, random) : kinds(others, random).flat(), into, tall, every.filter(nth => nth !== to))
    return out(feature, into)
  }

  if (tumble === 'blocks') {
    // One kind after another, down a column and on into the next, from the left or from the right;
    // the passages among them by twos, every other column opening on a pair.
    const pictured = kinds(rest.filter(item => item.type !== 'quote'), random).flat()
    const said = mixed(rest.filter(item => item.type === 'quote'), random)
    const run = shared([...(turn % 2 ? pictured : pictured.slice().reverse()), ...said], under, true, 2)
    return out(feature, every.map(nth => woven(run.others[nth], run.passages[nth], 2, (nth + turn) % 2 === 1)))
  }

  if (tumble === 'bands') {
    // Each column: the first of its pictures, then its passages, then the rest, kind by kind.
    const pictured = kinds(rest.filter(item => item.type !== 'quote'), random).flat()
    const said = mixed(rest.filter(item => item.type === 'quote'), random)
    const band = shared([...pictured, ...said], under, false, IMMORTAL_PASSAGES_TOGETHER)
    return out(feature, every.map(nth => woven(band.others[nth], band.passages[nth], IMMORTAL_PASSAGES_TOGETHER, false)))
  }

  // Jumble: anything beside anything, a passage or two at a time.
  const loose = shared(mixed(rest, random), under, false, 2)
  return out(feature, every.map(nth => woven(loose.others[nth], loose.passages[nth], 1 + Math.floor(random() * 2), random() < 0.4)))
}
