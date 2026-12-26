import { isOldePageDesk } from '@/lib/oldeLinks'

/** The profile dashboard's one bio card. It always leads the grid. */
export const OLDE_BIO_CARD_ID = 'bio:card'
export const OLDE_BIO_CARD_IDS = [OLDE_BIO_CARD_ID] as const

/** Older saves split the bio across several plates. They fold into the one card. */
const BIO_CARD_ALIASES: Record<string, string> = {
  'bio:face': OLDE_BIO_CARD_ID,
  'bio:bio': OLDE_BIO_CARD_ID,
  'bio:where': OLDE_BIO_CARD_ID,
  'bio:site': OLDE_BIO_CARD_ID,
  'bio:place': OLDE_BIO_CARD_ID,
  'bio:stats': OLDE_BIO_CARD_ID,
  'bio:items': OLDE_BIO_CARD_ID,
  'bio:gen': OLDE_BIO_CARD_ID,
}

function canonicalOldeDashboardCardId(id: string) {
  return BIO_CARD_ALIASES[id] ?? id
}

const BIO_IDS = new Set<string>(OLDE_BIO_CARD_IDS)
const ORDER_MAX = 80
const HIDDEN_MAX = 300
const SKIP_MAX = 200

export const OLDE_DASHBOARD_EVENT = 'olde:dashboard'

export type OldeDashboardDetail = {
  order: string[]
  hidden: number[]
  skipped: string[]
  listedIds: number[]
}

export type OldeDashboardState = {
  order: string[]
  /** Quote ids that must not be chosen as a folder's automatic card. */
  hidden: number[]
  /** Card ids the member took off the dashboard. A new folder is not in this list, so it still appears. */
  skipped: string[]
}

export type OldeDashboardOp = 'front' | 'back' | 'hide' | 'show' | 'reorder'

/** Widest dashboard row. Narrower windows show fewer cards and stretch them. */
export const OLDE_DASHBOARD_ROW_CAP = 4

/** Same breaks as the text mosaic, so a row holds one line of that grid. */
export function oldeDashboardColumns(width: number) {
  if (width < 560) return 1
  if (width < 820) return 2
  if (width < 1100) return 3
  return OLDE_DASHBOARD_ROW_CAP
}

export function oldeLeadCardId(desk: string) {
  return `lead:${desk}`
}

export function oldeQuoteCardId(id: number) {
  return `quote:${id}`
}

export function announceOldeDashboard(detail: OldeDashboardDetail) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<OldeDashboardDetail>(OLDE_DASHBOARD_EVENT, { detail }))
}

/** A dashboard card is a bio plate, a folder's automatic lead, or one chosen post. */
export function isOldeDashboardCardId(id: string) {
  if (BIO_IDS.has(id)) return true
  if (id.startsWith('lead:')) return isOldePageDesk(id.slice('lead:'.length))
  return quoteIdFromCard(id) != null
}

export function quoteIdFromCard(id: string): number | null {
  if (!id.startsWith('quote:')) return null
  const n = Number(id.slice('quote:'.length))
  if (!Number.isInteger(n) || n <= 0) return null
  return n
}

function leadDeskFromCard(id: string): string | null {
  if (!id.startsWith('lead:')) return null
  const desk = id.slice('lead:'.length)
  return isOldePageDesk(desk) ? desk : null
}

export function parseOldeDashboardOrder(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const item of value) {
    if (typeof item !== 'string') continue
    const id = canonicalOldeDashboardCardId(item)
    if (!id || seen.has(id) || !isOldeDashboardCardId(id)) continue
    seen.add(id)
    out.push(id)
    if (out.length >= ORDER_MAX) break
  }
  return out
}

type HistoryRecord = { type?: unknown; order?: unknown; hidden?: unknown; skipped?: unknown }

function historyList(value: unknown): HistoryRecord[] {
  if (!Array.isArray(value)) return []
  return value.filter((entry): entry is HistoryRecord => Boolean(entry) && typeof entry === 'object')
}

function parseIdList(value: unknown, cap: number): number[] {
  if (!Array.isArray(value)) return []
  const out: number[] = []
  const seen = new Set<number>()
  for (const item of value) {
    const n = typeof item === 'number' ? item : Number(item)
    if (!Number.isInteger(n) || n <= 0 || seen.has(n)) continue
    seen.add(n)
    out.push(n)
    if (out.length >= cap) break
  }
  return out
}

function parseSkipped(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const item of value) {
    if (typeof item !== 'string') continue
    const id = canonicalOldeDashboardCardId(item)
    if (!id || seen.has(id) || !isOldeDashboardCardId(id)) continue
    seen.add(id)
    out.push(id)
    if (out.length >= SKIP_MAX) break
  }
  return out
}

export function emptyOldeDashboard(): OldeDashboardState {
  return { order: [], hidden: [], skipped: [] }
}

/** Saved dashboard arrangement. An empty order means the default: bio plates, then one card per folder. */
export function oldeDashboardState(profile?: { imageHistory?: unknown } | null): OldeDashboardState {
  const rec = historyList(profile?.imageHistory).find(entry => entry.type === 'dashboardOrder')
  if (!rec) return emptyOldeDashboard()
  return {
    order: parseOldeDashboardOrder(rec.order),
    hidden: parseIdList(rec.hidden, HIDDEN_MAX),
    skipped: parseSkipped(rec.skipped),
  }
}

export function oldeDashboardOrder(profile?: { imageHistory?: unknown } | null): string[] {
  return oldeDashboardState(profile).order
}

/** Replace the dashboardOrder record. Other imageHistory rows stay. */
export function withOldeDashboardOrder(history: unknown, state: OldeDashboardState): unknown[] {
  const kept = historyList(history).filter(entry => entry.type !== 'dashboardOrder')
  const order = parseOldeDashboardOrder(state.order)
  const hidden = parseIdList(state.hidden, HIDDEN_MAX)
  const skipped = parseSkipped(state.skipped)
  if (!order.length && !hidden.length && !skipped.length) return kept
  return [...kept, {
    type: 'dashboardOrder',
    ...(order.length ? { order } : {}),
    ...(hidden.length ? { hidden } : {}),
    ...(skipped.length ? { skipped } : {}),
  }]
}

export type OldeDashboardLead = { id: number; desk: string }

/**
 * Posts to show, in saved order. Folder cards the member has not removed
 * still appear, including a folder that did not exist the last time they arranged.
 */
export function resolveOldeDashboardQuotes(
  state: OldeDashboardState,
  leads: readonly OldeDashboardLead[],
): { cardId: string; quoteId: number }[] {
  const hidden = new Set(state.hidden)
  const skipped = new Set(state.skipped)
  const leadByDesk = new Map(leads.map(lead => [lead.desk, lead.id]))
  const used = new Set<number>()
  const out: { cardId: string; quoteId: number }[] = []

  const push = (cardId: string, quoteId: number) => {
    if (hidden.has(quoteId) || used.has(quoteId)) return
    used.add(quoteId)
    out.push({ cardId, quoteId })
  }

  for (const cardId of state.order) {
    const quoteId = quoteIdFromCard(cardId)
    if (quoteId != null) {
      push(cardId, quoteId)
      continue
    }
    const desk = leadDeskFromCard(cardId)
    if (!desk) continue
    const id = leadByDesk.get(desk)
    if (id != null) push(cardId, id)
  }

  for (const lead of leads) {
    const cardId = oldeLeadCardId(lead.desk)
    if (skipped.has(cardId) || out.some(card => card.cardId === cardId)) continue
    push(cardId, lead.id)
  }
  return out
}

/**
 * Folder rows for the profile dashboard. A skipped folder stays off.
 * Posts named in the saved order lead their row; the rest follow, and the
 * row stops at `limit`.
 */
export function oldeDashboardRowPosts(
  desks: readonly { desk: string; ids: readonly number[] }[],
  state: { order: readonly string[]; skipped: readonly string[] },
  limit = OLDE_DASHBOARD_ROW_CAP,
): { desk: string; ids: number[] }[] {
  const skipped = new Set(state.skipped)
  const cap = Math.max(1, limit)
  const open = desks.filter(row => row.desk && !skipped.has(oldeLeadCardId(row.desk)))
  const rank = new Map<string, number>()
  state.order.forEach((card, index) => {
    const hits: string[] = []
    if (card.startsWith('lead:')) hits.push(card.slice('lead:'.length))
    const quoteId = quoteIdFromCard(card)
    if (quoteId != null) {
      const desk = open.find(row => row.ids.includes(quoteId))?.desk
      if (desk) hits.push(desk)
    }
    for (const desk of hits) {
      const prev = rank.get(desk)
      if (prev == null || index < prev) rank.set(desk, index)
    }
  })
  const place = new Map(open.map((row, index) => [row.desk, index]))
  const ordered = open.slice().sort((a, b) => {
    const ar = rank.get(a.desk)
    const br = rank.get(b.desk)
    if (ar != null && br != null && ar !== br) return ar - br
    if (ar != null && br == null) return -1
    if (ar == null && br != null) return 1
    return (place.get(a.desk) ?? 0) - (place.get(b.desk) ?? 0)
  })
  return ordered.flatMap(row => {
    const pinned = state.order.flatMap(card => {
      const quoteId = quoteIdFromCard(card)
      if (quoteId == null || !row.ids.includes(quoteId) || skipped.has(oldeQuoteCardId(quoteId))) return []
      return [quoteId]
    })
    const rest = row.ids.filter(id => !pinned.includes(id) && !skipped.has(oldeQuoteCardId(id)))
    const ids = [...pinned, ...rest].slice(0, cap)
    return ids.length ? [{ desk: row.desk, ids }] : []
  })
}

export function defaultOldeDashboardOrder(leads: readonly OldeDashboardLead[], skipped: readonly string[] = []) {
  const skip = new Set(skipped)
  return [
    ...OLDE_BIO_CARD_IDS,
    ...leads.map(lead => oldeLeadCardId(lead.desk)).filter(id => !skip.has(id)),
  ]
}

function moveToEdge(order: readonly string[], cardId: string, edge: 'front' | 'back') {
  const rest = order.filter(id => id !== cardId)
  return edge === 'front' ? [cardId, ...rest] : [...rest, cardId]
}

/**
 * Front, back, hide, show, or a drag reorder. An empty saved order is filled
 * with `defaultOrder` first, so the first move has a list to edit.
 */
export function applyOldeDashboardOp(
  state: OldeDashboardState,
  op: OldeDashboardOp,
  input: {
    cardId?: string | null
    quoteId?: number | null
    order?: readonly string[] | null
    defaultOrder?: readonly string[]
    cardForQuote?: string | null
  },
): OldeDashboardState {
  if (op === 'reorder') {
    const order = parseOldeDashboardOrder(input.order)
    if (!order.length) return state
    return { ...state, order }
  }

  const base: OldeDashboardState = state.order.length
    ? state
    : { ...state, order: parseOldeDashboardOrder(input.defaultOrder) }

  if (op === 'front' || op === 'back') {
    const cardId = input.cardId
    if (!cardId || !isOldeDashboardCardId(cardId)) return state
    const order = base.order.includes(cardId) ? base.order : [...base.order, cardId]
    return { ...base, order: moveToEdge(order, cardId, op) }
  }

  if (op === 'hide') {
    const quoteId = input.quoteId
    if (quoteId == null || !Number.isInteger(quoteId) || quoteId <= 0) return state
    const explicit = oldeQuoteCardId(quoteId)
    const cardId = input.cardId
      || input.cardForQuote
      || (base.order.includes(explicit) ? explicit : null)
    const order = cardId ? base.order.filter(id => id !== cardId) : base.order
    const skipped = cardId && !base.skipped.includes(cardId) ? [...base.skipped, cardId] : base.skipped
    const hidden = base.hidden.includes(quoteId) ? base.hidden : [...base.hidden, quoteId]
    return { order, skipped, hidden }
  }

  if (op === 'show') {
    const quoteId = input.quoteId
    if (quoteId == null || !Number.isInteger(quoteId) || quoteId <= 0) return state
    const hidden = base.hidden.filter(id => id !== quoteId)
    const explicit = oldeQuoteCardId(quoteId)
    const existing = input.cardForQuote && base.order.includes(input.cardForQuote)
      ? input.cardForQuote
      : base.order.includes(explicit)
        ? explicit
        : null
    if (existing) {
      return { ...base, hidden, order: moveToEdge(base.order, existing, 'front') }
    }
    return {
      hidden,
      skipped: base.skipped.filter(id => id !== explicit),
      order: [explicit, ...base.order.filter(id => id !== explicit)],
    }
  }

  return state
}

/**
 * Dashboard cards are squares. A measured ratio under 0.92 is the old
 * double (two squares plus the gutter), kept so a span-2 card still locks.
 */
export function oldeLockedCardAspect(measured: number, colWidth: number, gap: number) {
  const width = Math.max(1, colWidth)
  const seam = Math.max(0, gap)
  if (!Number.isFinite(measured) || measured >= 0.92) return 1
  return width / (2 * width + seam)
}

/**
 * Saved ids that are on screen come first, in that order. Cards the
 * save doesn't mention (a new folder, a bio line filled in later) follow
 * in their default order.
 */
export function orderOldeDashboardCards<T extends { id: string }>(
  cards: readonly T[],
  saved: readonly string[],
): T[] {
  const byId = new Map(cards.map(card => [card.id, card]))
  const seen = new Set<string>()
  const next: T[] = []
  for (const id of saved) {
    const card = byId.get(id)
    if (!card || seen.has(id)) continue
    seen.add(id)
    next.push(card)
  }
  for (const card of cards) {
    if (seen.has(card.id)) continue
    next.push(card)
  }
  return next
}

/** Place `items[from]` at index `to`. The same array comes back when nothing moves. */
export function moveOldeListItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return items as T[]
  }
  const next = items.slice()
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export type OldeArrangeSlot = {
  key: string
  x: number
  y: number
  width: number
  height: number
}

const ARRANGE_PAD = 8
const ARRANGE_BIAS = 16

function centerDistance(slot: OldeArrangeSlot, x: number, y: number) {
  return Math.hypot(x - (slot.x + slot.width / 2), y - (slot.y + slot.height / 2))
}

/**
 * Index the dragged card should occupy, or null to leave the order alone.
 * The pointer has to be over another card, and clearly closer to that
 * card's center than to the hole it left, so a reflow doesn't swap back.
 */
export function oldeArrangeTargetIndex(
  slots: readonly OldeArrangeSlot[],
  keys: readonly string[],
  dragKey: string,
  x: number,
  y: number,
): number | null {
  let current: OldeArrangeSlot | null = null
  const inside: OldeArrangeSlot[] = []
  for (const slot of slots) {
    if (slot.key === dragKey) {
      current = slot
      continue
    }
    const covers = (
      x >= slot.x - ARRANGE_PAD
      && x <= slot.x + slot.width + ARRANGE_PAD
      && y >= slot.y - ARRANGE_PAD
      && y <= slot.y + slot.height + ARRANGE_PAD
    )
    if (covers) inside.push(slot)
  }
  if (!inside.length) return null
  let best = inside[0]
  let bestDist = centerDistance(best, x, y)
  for (const slot of inside.slice(1)) {
    const dist = centerDistance(slot, x, y)
    if (dist < bestDist) {
      best = slot
      bestDist = dist
    }
  }
  if (current && bestDist + ARRANGE_BIAS >= centerDistance(current, x, y)) return null
  const index = keys.indexOf(best.key)
  if (index < 0 || index === keys.indexOf(dragKey)) return null
  return index
}
