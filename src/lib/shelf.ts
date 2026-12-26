/**
 * The shelf, server half: read a member's (or everyone's) music, books,
 * and videos out of the record as plain items a grid can label.
 */

import { unstable_cache } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { quoteInclude, oldeAvatarCropStyle, oldeAvatarSrc, oldeProfileHandle } from '@/lib/oldeTechShared'
import { loadOldeFeedCatalog } from '@/lib/oldeFeedLoad'
import { oldeFeedScopeRows, oldeProfileQuoteDesk, type OldeCatalogRow } from '@/lib/oldeFeedPage'
import { oldeGridSortMs } from '@/lib/oldeGridOrder'
import {
  isOldeSpotifyUrl,
  oldeSpotifyOembedUrl,
  oldeYoutubeVideoId,
  parseOldeLinks,
  isOldeAmazonUrl,
  oldeAmazonCoverFromUrl,
} from '@/lib/oldeLinks'
import { oldeTopFivePick } from '@/lib/oldeTopFive'
import { spotifyAppToken } from '@/lib/sandDeck'
import { getOptimizedImageUrl } from '@/lib/cloudinary'
import type { QuoteWithRefs } from '@/app/wvrld/QuoteCard'
import {
  SHELF_KINDS,
  shelfDisplayName,
  type ShelfCounts,
  type ShelfItem,
  type ShelfKind,
  type ShelfOwner,
} from '@/lib/shelfShared'

export type ShelfScope = 'home' | 'profile'

/** Most items one shelf page reads. Past this the page shows the newest. */
const SHELF_CAP: Record<ShelfScope, number> = { home: 120, profile: 240 }

type ShelfActor = { id: string; admin: boolean } | null

/* ---------- which posts ---------- */

/** Posts on one shelf, in the order the page shows them. */
function shelfRows(
  catalog: OldeCatalogRow[],
  scope: ShelfScope,
  profileId: number | null,
  kind: ShelfKind,
): OldeCatalogRow[] {
  const rows = oldeFeedScopeRows(catalog, { scope, profileId })
    .filter(row => row.replyToId == null && oldeProfileQuoteDesk(row) === kind)
  // A profile keeps its owner's arrangement. Everyone's shelf is newest first.
  if (scope === 'profile') {
    return rows.slice().sort((a, b) => (
      oldeGridSortMs(b, kind) - oldeGridSortMs(a, kind) || b.id - a.id
    ))
  }
  return rows.slice().sort((a, b) => b.at - a.at || b.id - a.id)
}

/* ---------- Spotify facts ---------- */

type SpotifyRef = { type: 'track' | 'album' | 'playlist' | 'artist' | 'episode' | 'show'; id: string }

function spotifyRef(url: string): SpotifyRef | null {
  const match = url.match(/spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]+)/)
  return match ? { type: match[1] as SpotifyRef['type'], id: match[2] } : null
}

type SpotifyFacts = { title: string; creator: string; image: string | null }

type SpotifyApiItem = {
  name?: string
  artists?: { name?: string }[]
  album?: { images?: { url?: string }[] }
  images?: { url?: string }[]
  owner?: { display_name?: string }
  publisher?: string
  show?: { name?: string; images?: { url?: string }[] }
}

async function lookUpSpotifyFacts(type: SpotifyRef['type'], id: string): Promise<SpotifyFacts> {
  const url = `https://open.spotify.com/${type}/${id}`
  const token = await spotifyAppToken()
  if (token) {
    const response = await fetch(`https://api.spotify.com/v1/${type}s/${id}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    }).catch(() => null)
    if (response?.ok) {
      const item = await response.json() as SpotifyApiItem
      if (item.name) {
        const artists = (item.artists || []).map(row => row.name).filter(Boolean).slice(0, 2).join(', ')
        const creator = type === 'playlist'
          ? 'Playlist'
          : type === 'artist'
            ? 'Artist'
            : artists || item.show?.name || item.publisher || ''
        const image = item.album?.images?.[0]?.url
          || item.images?.[0]?.url
          || item.show?.images?.[0]?.url
          || null
        return { title: item.name, creator, image }
      }
    }
  }
  // Keyless fallback: names the thing and its cover, not who made it.
  const endpoint = oldeSpotifyOembedUrl(url)
  if (endpoint) {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(6000) }).catch(() => null)
    if (response?.ok) {
      const data = await response.json() as { title?: string; thumbnail_url?: string }
      if (data.title) {
        return {
          title: data.title,
          creator: type === 'playlist' ? 'Playlist' : '',
          image: data.thumbnail_url || null,
        }
      }
    }
  }
  // Throwing keeps a miss out of the cache so the next load tries again.
  throw new Error('spotify facts unresolved')
}

const spotifyFacts = unstable_cache(lookUpSpotifyFacts, ['shelf-spotify', 'v1'], {
  revalidate: 60 * 60 * 24 * 30,
})

/**
 * A book's cover by its title, from Open Library, for a book Amazon has
 * no plain cover for and nothing was saved with (a Kindle listing, most
 * often). Null when it knows none.
 */
async function lookUpBookCover(title: string, creator: string): Promise<string | null> {
  const query = new URLSearchParams({ title, limit: '5', fields: 'title,author_name,cover_i' })
  if (creator) query.set('author', creator)
  const response = await fetch(`https://openlibrary.org/search.json?${query}`, {
    signal: AbortSignal.timeout(5000),
    headers: { 'User-Agent': 'shelf-covers' },
  }).catch(() => null)
  // Throwing keeps a miss that was only a failure out of the cache, so the next load tries again.
  if (!response?.ok) throw new Error('book cover unresolved')
  const data = await response.json() as { docs?: { cover_i?: number }[] }
  const cover = data.docs?.find(doc => typeof doc.cover_i === 'number')?.cover_i
  return cover ? `https://covers.openlibrary.org/b/id/${cover}-L.jpg` : null
}

const bookCover = unstable_cache(lookUpBookCover, ['shelf-book-cover', 'v1'], {
  revalidate: 60 * 60 * 24 * 30,
})

/** Spotify's unfurl sometimes names the kind of thing, not who made it. */
const SPOTIFY_KIND_WORD = /^(playlist|album|single|ep|song|podcast|episode|spotify)$/i

async function musicFacts(
  url: string,
  stored: { title: string; creator: string; image: string | null },
): Promise<SpotifyFacts> {
  const ref = spotifyRef(url)
  const playlist = ref?.type === 'playlist'
  const creator = SPOTIFY_KIND_WORD.test(stored.creator.trim()) ? '' : stored.creator.trim()
  const settled = stored.title && stored.image && (creator || playlist)
  if (settled || !ref) {
    return { title: stored.title, creator: creator || (playlist ? 'Playlist' : ''), image: stored.image }
  }
  const found = await spotifyFacts(ref.type, ref.id).catch(() => null)
  return {
    title: stored.title || found?.title || '',
    creator: creator || found?.creator || (playlist ? 'Playlist' : ''),
    // The member's stored cover is already on our CDN. Keep it when there is one.
    image: stored.image || found?.image || null,
  }
}

/* ---------- book facts ---------- */

/** "Grand Transitions: How the Modern World Was Made (Series, 1)" → "Grand Transitions". */
export function shelfBookTitle(raw: string): string {
  const text = raw.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
  const bare = text.replace(/\s*\([^()]*\)\s*$/, '').trim() || text
  const main = bare.split(/:\s+/)[0].trim()
  return main.length >= 2 ? main : bare
}

/**
 * Author out of an Amazon page title, for the listings the unfurl could
 * not credit: "…eBook : Le Guin, Ursula K., Jones, Stephen: Kindle Store".
 */
export function shelfBookAuthor(rawTitle: string): string {
  const text = rawTitle.replace(/&amp;/g, '&').replace(/^amazon\.com\s*:\s*/i, '').trim()
  const parts = text.split(/\s*:\s+/).slice(1)
  for (const part of parts) {
    // "Last, First" starts both halves with a capital. "A History, a Theory" does not.
    const names = part.match(/^([A-Z][^,]*),\s*([A-Z][^,]*)(?:,|$)/)
    if (!names) continue
    const last = names[1].trim()
    const first = names[2].trim()
    if (/\d/.test(last) || /\d/.test(first)) continue
    if (last.split(' ').length > 3 || first.split(' ').length > 3) continue
    return `${first} ${last}`
  }
  return ''
}

/* ---------- one item ---------- */

/** Largest a cover is drawn, doubled for dense screens. Only our own CDN resizes. */
const COVER_BOX: Record<ShelfKind, { width: number; height: number }> = {
  music: { width: 480, height: 480 },
  amazon: { width: 420, height: 630 },
  video: { width: 720, height: 405 },
}

function sizedCover(kind: ShelfKind, url: string | null): string | null {
  return url ? getOptimizedImageUrl(url, COVER_BOX[kind]) || url : null
}

function ownerOf(quote: QuoteWithRefs): ShelfOwner {
  const profile = quote.userProfile
  const handle = oldeProfileHandle(profile)
  return {
    handle,
    name: shelfDisplayName(profile?.title, handle),
    avatar: oldeAvatarSrc(profile ?? { slug: handle }),
    crop: oldeAvatarCropStyle(profile) as Record<string, string>,
  }
}

/** Same thing filed twice reads as one. */
function itemKey(kind: ShelfKind, item: { href: string; title: string; creator: string }): string {
  if (kind === 'music') {
    const ref = spotifyRef(item.href)
    if (ref) return `${ref.type}:${ref.id}`
  }
  if (kind === 'video') {
    const id = oldeYoutubeVideoId(item.href)
    if (id) return id
  }
  if (kind === 'amazon' && item.title) {
    return `${item.title}|${item.creator}`.toLowerCase()
  }
  return item.href
}

async function shelfItem(
  kind: ShelfKind,
  quote: QuoteWithRefs,
  actor: ShelfActor,
): Promise<(ShelfItem & { key: string }) | null> {
  const pick = oldeTopFivePick(kind, quote)
  if (!pick) return null
  const display = quote.repostOf ?? quote
  let title = pick.title.trim()
  let creator = pick.creator.trim()
  let image = pick.mark ? null : pick.image

  if (kind === 'music') {
    const link = parseOldeLinks(display.links).find(row => isOldeSpotifyUrl(row.url))
    const facts = await musicFacts(link?.url ?? pick.href, { title, creator, image })
    title = facts.title
    creator = facts.creator
    image = facts.image
  } else if (kind === 'amazon') {
    if (!creator) {
      const listing = parseOldeLinks(display.links).find(row => isOldeAmazonUrl(row.url))?.title
      if (listing) creator = shelfBookAuthor(listing)
    }
    title = shelfBookTitle(title)
  }

  title = title.replace(/\s+/g, ' ').trim()
  creator = creator.replace(/\s+/g, ' ').trim()
  if (!title) return null
  const mine = Boolean(actor && actor.id === quote.userId)
  // A book's saved picture is often Amazon's share card: the cover small
  // inside a wide frame. Its plain cover, read off the listing's address,
  // is drawn first, and the saved picture is kept for when Amazon has none.
  const plain = kind === 'amazon' ? oldeAmazonCoverFromUrl(pick.href) : null
  const stored = sizedCover(kind, image)
  // A Kindle listing has no plain cover, and what was saved with it is
  // often only the share card. So a book's cover is also looked up by its
  // title, to be tried last.
  const looked = kind === 'amazon' ? await bookCover(title, creator).catch(() => null) : null
  const item = {
    id: quote.id,
    kind,
    title,
    creator,
    image: plain ?? stored,
    fallback: plain ? (stored && stored !== plain ? stored : pick.fallback ?? null) : pick.fallback ?? null,
    last: looked,
    href: pick.href,
    rating: quote.rating ?? null,
    at: new Date(quote.createdAt).getTime(),
    owner: ownerOf(quote),
    canRate: mine,
    canManage: Boolean(mine || actor?.admin),
    // Words of the member's own, past any link (or bare id) the post was made from.
    said: /[a-z]/i.test((quote.text || quote.comment || '').replace(/https?:\/\/\S+/g, '')),
  }
  return { ...item, key: itemKey(kind, item) }
}

/* ---------- loaders ---------- */

export type ShelfList = {
  items: ShelfItem[]
  /** Everything on this shelf, shown or not. */
  total: number
}

async function hydrate(ids: number[]): Promise<Map<number, QuoteWithRefs>> {
  if (!ids.length) return new Map()
  const quotes = await prisma.quote.findMany({
    where: { id: { in: ids } },
    include: quoteInclude,
  })
  return new Map(quotes.map(quote => [quote.id, quote]))
}

async function listFrom(
  kind: ShelfKind,
  rows: OldeCatalogRow[],
  cap: number,
  byId: Map<number, QuoteWithRefs>,
  actor: ShelfActor,
): Promise<ShelfList> {
  const read = rows.slice(0, cap)
  const built = await Promise.all(read.map(row => {
    const quote = byId.get(row.id)
    return quote ? shelfItem(kind, quote, actor) : null
  }))
  const seen = new Set<string>()
  const items: ShelfItem[] = []
  for (const entry of built) {
    if (!entry || seen.has(entry.key)) continue
    seen.add(entry.key)
    const item: ShelfItem & { key?: string } = { ...entry }
    delete item.key
    items.push(item)
  }
  // Posts past the cap were never read, so they count as they are.
  return { items, total: items.length + Math.max(0, rows.length - read.length) }
}

/**
 * Every shelf for a page in one read: Music, Books, and Videos, each in
 * page order with its true count. `hidden` drops folders the owner turned off.
 */
export async function loadShelves(input: {
  scope: ShelfScope
  profileId?: number | null
  hidden?: readonly string[]
  actor: ShelfActor
}): Promise<Record<ShelfKind, ShelfList>> {
  const { scope, actor } = input
  const profileId = input.profileId ?? null
  const hidden = new Set(input.hidden ?? [])
  const catalog = await loadOldeFeedCatalog()
  const cap = SHELF_CAP[scope]
  const rowsBy = Object.fromEntries(SHELF_KINDS.map(kind => [
    kind,
    hidden.has(kind) ? [] : shelfRows(catalog, scope, profileId, kind),
  ])) as Record<ShelfKind, OldeCatalogRow[]>
  const byId = await hydrate(SHELF_KINDS.flatMap(kind => rowsBy[kind].slice(0, cap).map(row => row.id)))
  const lists = await Promise.all(
    SHELF_KINDS.map(kind => listFrom(kind, rowsBy[kind], cap, byId, actor)),
  )
  return Object.fromEntries(SHELF_KINDS.map((kind, index) => [kind, lists[index]])) as Record<ShelfKind, ShelfList>
}

export function shelfCounts(shelves: Record<ShelfKind, ShelfList>): ShelfCounts {
  return Object.fromEntries(SHELF_KINDS.map(kind => [kind, shelves[kind].total])) as ShelfCounts
}

/** Members with something on these shelves, most first. The front page's people row. */
export function shelfPeople(
  shelves: Record<ShelfKind, ShelfList>,
  limit = 24,
): (ShelfOwner & { count: number })[] {
  const people = new Map<string, ShelfOwner & { count: number }>()
  for (const kind of SHELF_KINDS) {
    for (const item of shelves[kind].items) {
      const seen = people.get(item.owner.handle)
      if (seen) seen.count += 1
      else people.set(item.owner.handle, { ...item.owner, count: 1 })
    }
  }
  return [...people.values()].sort((a, b) => b.count - a.count).slice(0, limit)
}

/* ---------- art ---------- */

/** A picture hung among the shelves. Not one of the three shelf kinds. */
export type ShelfArt = {
  id: number
  title: string
  creator: string
  image: string
  /** Where it came from, or the picture itself. */
  href: string
  rating: number | null
  at: number
  owner: ShelfOwner
}

/**
 * The pictures a member listed as art (`@/lib/shelvesOrder`), read out
 * of the record. One that is gone, private, someone else's, or has no
 * picture is skipped.
 */
export async function loadShelfArt(profileId: number, ids: readonly number[]): Promise<ShelfArt[]> {
  if (!ids.length) return []
  const quotes = await prisma.quote.findMany({
    where: { id: { in: [...ids] }, userProfileId: profileId, visibility: 'public' },
    include: quoteInclude,
  })
  const art: ShelfArt[] = []
  for (const quote of quotes) {
    const links = parseOldeLinks(quote.links)
    const picture = quote.imageUrl || links.find(link => link.image)?.image || null
    if (!picture) continue
    const source = links[0]
    const words = (quote.text || quote.comment || '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim()
    // "Under the Wave off Kanagawa | The Art Institute of Chicago" → the work's name.
    const named = (source?.title || '').split(/\s+[|–—-]\s+(?=[^|–—-]*$)/)[0].trim()
    let host = ''
    try {
      host = source ? new URL(source.url).hostname.replace(/^www\./, '') : ''
    } catch {
      host = ''
    }
    art.push({
      id: quote.id,
      title: (words || named || 'Untitled').slice(0, 120),
      creator: host,
      image: getOptimizedImageUrl(picture, { width: 760, height: 760 }) || picture,
      href: source?.url || picture,
      rating: quote.rating ?? null,
      at: new Date(quote.createdAt).getTime(),
      owner: ownerOf(quote as QuoteWithRefs),
    })
  }
  return art
}
