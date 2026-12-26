import { isOldePageDesk, oldeKind, type OldePageDesk } from '@/lib/oldeLinks'

export const OLDE_SEND_BACK_EVENT = 'olde:send-back'
export const OLDE_SEND_FRONT_EVENT = 'olde:send-front'

export type OldeSendBackDetail = {
  id: number
}

export type OldeSendFrontDetail = {
  id: number
}

export type OldeGridEdge = 'front' | 'back'

/** Most posts one drag may restamp: a full shelf page. */
export const OLDE_GRID_ORDER_MAX = 240

/** A burst of rearranging on one folder, shown on Latest beside filings. */
export type OldeGridMove = {
  id: number
  desk: string
  at: string
  /** The burst ended with a different post on top of the folder. */
  newTop: boolean
  /** Distinct posts moved in the burst. */
  count: number
}

/** One second before the oldest sibling, so the post settles at the back. */
export function oldeSendBackDate(oldest: Date | null | undefined, current: Date) {
  const floor = oldest && oldest.getTime() < current.getTime() ? oldest : current
  return new Date(floor.getTime() - 1000)
}

export function oldeGridFrontAt(now = new Date()) {
  return now
}

/**
 * Drag order for one folder. The first id is the newest stamp, and each
 * step is 1ms so a post filed afterward still lands in front of the row.
 */
export function oldeGridOrderStamps(ids: number[], now = Date.now()) {
  const stamps = new Map<number, number>()
  for (const id of ids) {
    if (!Number.isInteger(id) || id <= 0 || stamps.has(id)) continue
    stamps.set(id, now - stamps.size)
  }
  return stamps
}

/** Moves in one folder this close to the last one fold into a single Latest row. */
export const OLDE_GRID_EVENT_WINDOW_MS = 60 * 60 * 1000

/**
 * The post a drag picked up. Between the first and last slots that changed,
 * one end is the dragged post: it left one edge of that span and landed on
 * the other. When the change is not a single drag, the new front of the span wins.
 */
export function oldeGridMovedId(before: number[], after: number[]): number | null {
  const length = Math.min(before.length, after.length)
  let first = 0
  while (first < length && before[first] === after[first]) first += 1
  if (first === length) return null
  let last = length - 1
  while (last > first && before[last] === after[last]) last -= 1
  if (after[first] === before[last]) return after[first]
  if (after[last] === before[first]) return after[last]
  return after[first]
}

export function oldeGridBackAt(oldest: Date | null | undefined, current: Date) {
  return oldeSendBackDate(oldest, current)
}

export function announceOldeSendBack(id: number) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<OldeSendBackDetail>(OLDE_SEND_BACK_EVENT, { detail: { id } }))
}

export function announceOldeSendFront(id: number) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<OldeSendFrontDetail>(OLDE_SEND_FRONT_EVENT, { detail: { id } }))
}

export function parseOldeGridAt(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const out: Record<string, number> = {}
  for (const [desk, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!isOldePageDesk(desk)) continue
    const ms = gridAtMs(raw)
    if (ms != null) out[desk] = ms
  }
  return out
}

export function serializeOldeGridAt(map: Record<string, number>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [desk, ms] of Object.entries(map)) {
    if (!isOldePageDesk(desk) || !Number.isFinite(ms)) continue
    out[desk] = new Date(ms).toISOString()
  }
  return out
}

/** Folder this card belongs on. Plain text rides with Kindle / Amazon. */
export function oldeQuoteGridDesk(kind: string | null | undefined): OldePageDesk | null {
  if (kind === 'words' || kind === 'amazon') return 'amazon'
  return isOldePageDesk(kind) ? kind : null
}

export function oldeQuoteMatchesGridDesk(
  row: {
    kind?: string | null
    links?: unknown
    imageUrl?: string | null
    repostOf?: { kind?: string | null; links?: unknown; imageUrl?: string | null } | null
  },
  desk: OldePageDesk,
): boolean {
  return oldeQuoteGridDesk(oldeKind(row.repostOf ?? row)) === desk
}

export function oldeGridSortMs(
  row: { at: number; gridAt?: Record<string, number> | null },
  desk: string,
): number {
  const pinned = row.gridAt?.[desk]
  return typeof pinned === 'number' && Number.isFinite(pinned) ? pinned : row.at
}

export function oldeGridSortAt(
  row: { createdAt: Date; gridAt?: unknown },
  desk: OldePageDesk,
): Date {
  const pinned = parseOldeGridAt(row.gridAt)[desk]
  return pinned != null ? new Date(pinned) : row.createdAt
}

function gridAtMs(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string') {
    const ms = Date.parse(raw)
    return Number.isNaN(ms) ? null : ms
  }
  return null
}
