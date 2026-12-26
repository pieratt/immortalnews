/**
 * Add-by-name: in a folder, typing a name (no url) and pressing Enter
 * searches that folder's service for links to file. Client-safe half.
 */

export const OLDE_FIND_DESKS = [
  'amazon',
  'music',
  'video',
  'wikipedia',
  'tweets',
  'instagram',
  'websites',
  'pdf',
  // Not a folder of the old site: the shelves' Art tab. Museums' open collections.
  'art',
] as const

export type OldeFindDesk = (typeof OLDE_FIND_DESKS)[number]

/** Every shelf at once: books, music, and videos in one list. */
export const OLDE_FIND_ALL = 'all'
export type OldeFindScope = OldeFindDesk | typeof OLDE_FIND_ALL

/** The services `all` searches, in the order their hits are dealt. */
export const OLDE_FIND_ALL_DESKS = ['amazon', 'music', 'video'] as const satisfies readonly OldeFindDesk[]

/** What a hit is called in a mixed list. */
export const OLDE_FIND_SOURCE: Partial<Record<OldeFindDesk, string>> = {
  amazon: 'Amazon',
  music: 'Spotify',
  video: 'YouTube',
}

export type OldeFindResult = {
  url: string
  /** The service it was found on, in a mixed list. */
  desk?: OldeFindDesk
  title: string
  /** Author, artist, channel, host — whatever tells two hits apart. */
  subtitle?: string | null
  image?: string | null
}

export function isOldeFindDesk(value: unknown): value is OldeFindDesk {
  return typeof value === 'string' && (OLDE_FIND_DESKS as readonly string[]).includes(value)
}

/** The folder a single-kind view adds into, when it can search by name. */
export function oldeFindDeskFromKinds(kinds: string[]): OldeFindDesk | null {
  if (kinds.length !== 1) return null
  const kind = kinds[0] === 'words' ? 'amazon' : kinds[0]
  return isOldeFindDesk(kind) ? kind : null
}

const PROMPT: Record<OldeFindDesk, string> = {
  amazon: 'type a book title, or ⌘v an Amazon link',
  music: 'type a song, album, or artist, or ⌘v a Spotify link',
  video: 'type a video name, or ⌘v a YouTube link',
  wikipedia: 'type a subject, or ⌘v a Wikipedia link',
  tweets: 'type what the post said, or ⌘v an X link',
  instagram: 'type an account or post, or ⌘v an Instagram link',
  websites: 'type a site name, or ⌘v a link',
  pdf: 'type a paper or document title, or ⌘v a PDF link',
  art: 'type an artwork or artist, or ⌘v a picture',
}

export function isOldeFindScope(value: unknown): value is OldeFindScope {
  return value === OLDE_FIND_ALL || isOldeFindDesk(value)
}

export function oldeFindPrompt(desk: OldeFindScope): string {
  if (desk === OLDE_FIND_ALL) return 'type a book, album, song, or video, or ⌘v a link'
  return PROMPT[desk]
}
