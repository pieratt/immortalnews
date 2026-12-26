/**
 * The shelf: a member's favorite music, books, and videos.
 * Client-safe half — names, addresses, and the shape of one item.
 */

import { oldeFolderHref } from '@/lib/oldeDeskSlugs'

/** Shelf order everywhere: Music, Books, Videos. */
export const SHELF_KINDS = ['music', 'amazon', 'video'] as const
export type ShelfKind = (typeof SHELF_KINDS)[number]

export function isShelfKind(value: unknown): value is ShelfKind {
  return typeof value === 'string' && (SHELF_KINDS as readonly string[]).includes(value)
}

export const SHELF_LABEL: Record<ShelfKind, string> = {
  music: 'Music',
  amazon: 'Books',
  video: 'Videos',
}

/** What opening an item does, and where it goes. */
export const SHELF_OPEN: Record<ShelfKind, string> = {
  music: 'Listen on Spotify',
  amazon: 'View on Amazon',
  video: 'Watch on YouTube',
}

/** Empty shelf, in the owner's voice and a visitor's. */
export const SHELF_EMPTY: Record<ShelfKind, { owner: string; visitor: string }> = {
  music: { owner: 'Add the albums and songs you keep coming back to.', visitor: 'No music yet.' },
  amazon: { owner: 'Add the books that stayed with you.', visitor: 'No books yet.' },
  video: { owner: 'Add the videos you send to everyone.', visitor: 'No videos yet.' },
}

/** `/` or `/pieratt` → that shelf's page for one kind. No kind is the overview. */
export function shelfHref(base: string, kind?: ShelfKind | null): string {
  if (!kind) return base || '/'
  return oldeFolderHref(base || '/', [kind])
}

/** A member's name as a headline: their title, else the handle capitalized. */
export function shelfDisplayName(title: string | null | undefined, handle: string): string {
  const text = (title || '').trim()
  if (text && text.toLowerCase() !== handle.toLowerCase()) return text
  return handle ? `${handle.charAt(0).toUpperCase()}${handle.slice(1)}` : ''
}

export type ShelfOwner = {
  handle: string
  name: string
  avatar: string
  /** `--olde-face-*` framing saved in Settings. */
  crop: Record<string, string>
}

export type ShelfItem = {
  /** The member's post. Ratings and arranging act on this id. */
  id: number
  kind: ShelfKind
  title: string
  /** Artist, author, or channel. */
  creator: string
  image: string | null
  /** Still to try when `image` fails to load. */
  fallback: string | null
  /** A book's cover looked up by its title, tried when neither of the others is a cover. */
  last?: string | null
  /** Where the thing itself lives: Spotify, Amazon, YouTube. */
  href: string
  rating: number | null
  /** When the member filed it, in ms. */
  at: number
  owner: ShelfOwner
  /** The viewer filed this and may rate it. */
  canRate: boolean
  /** The viewer may rearrange or remove it. */
  canManage: boolean
  /** The member wrote something about it. */
  said?: boolean
}

export type ShelfCounts = Record<ShelfKind, number>

/* ---------- sorting one shelf ---------- */

/** Custom is the member's own arrangement, made by dragging. */
export const SHELF_SORTS = ['custom', 'recent', 'rated'] as const
export type ShelfSort = (typeof SHELF_SORTS)[number]

export const SHELF_SORT_LABEL: Record<ShelfSort, string> = {
  custom: 'Custom',
  recent: 'Most recent',
  rated: 'Highest rated',
}

/** `?order=rated`. (`sort` belongs to the old pages.) */
export const SHELF_SORT_PARAM = 'order'

/**
 * The sorts worth offering on one shelf, default first.
 * `own` — the list arrives in its member's order (a profile), so Custom can
 * exist. It is offered once they have arranged something. Highest rated
 * needs at least one rating. Whoever may arrange the shelf is offered both
 * regardless, since they are the one who makes them mean something.
 */
export function shelfSortChoices(
  items: readonly ShelfItem[],
  { own, arrange = false }: { own: boolean; arrange?: boolean },
): ShelfSort[] {
  const choices: ShelfSort[] = []
  if (own) {
    const recent = shelfSorted(items, 'recent')
    const arranged = recent.some((item, index) => item.id !== items[index].id)
    if (arrange || arranged) choices.push('custom')
  }
  choices.push('recent')
  if (arrange || items.some(item => item.rating != null)) choices.push('rated')
  return choices
}

export function shelfSortPick(raw: string | null | undefined, choices: readonly ShelfSort[]): ShelfSort {
  const found = choices.find(choice => choice === raw)
  return found ?? choices[0] ?? 'recent'
}

/** `items` arrive in page order, which is what Custom shows. */
export function shelfSorted<T extends Pick<ShelfItem, 'id' | 'at' | 'rating'>>(
  items: readonly T[],
  sort: ShelfSort,
): T[] {
  if (sort === 'recent') return items.slice().sort((a, b) => b.at - a.at || b.id - a.id)
  // Ties and the unrated keep page order: sort is stable.
  if (sort === 'rated') return items.slice().sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
  return items.slice()
}

export type ShelfViewer = {
  handle: string
  name: string
  avatar: string
  crop: Record<string, string>
} | null

/** Ask the page's Add window to open, optionally on one kind. */
export const SHELF_ADD_EVENT = 'shelf:add'

/** Ask the member Settings window to open. */
export const OLDE_SETTINGS_EVENT = 'olde:settings-request'
