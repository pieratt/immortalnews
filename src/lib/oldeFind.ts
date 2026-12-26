/**
 * Add-by-name, server half: a folder's service is searched for the name
 * the member typed. Every url comes from a search API — none is composed
 * by a model, so a pick can never be a hallucinated link.
 */

import {
  isOldeAmazonUrl,
  isOldeInstagramUrl,
  isOldeTweetUrl,
  isOldeYoutubeUrl,
  oldeAmazonAsin,
  oldeAmazonCoverFromUrl,
} from '@/lib/oldeLinks'
import { spotifyAppToken } from '@/lib/sandDeck'
import { OLDE_FIND_ALL, OLDE_FIND_ALL_DESKS, type OldeFindDesk, type OldeFindResult, type OldeFindScope } from '@/lib/oldeFindShared'

const LIMIT = 8
const TIMEOUT_MS = 8_000

type SerperOrganic = { title?: string; link?: string; snippet?: string; imageUrl?: string }
type SerperVideo = {
  title?: string
  link?: string
  imageUrl?: string
  channel?: string
  source?: string
  duration?: string
  date?: string
}

async function serper<T>(endpoint: 'search' | 'videos', q: string, num = 10): Promise<T | null> {
  const key = process.env.SERPER_API_KEY
  if (!key) return null
  try {
    const response = await fetch(`https://google.serper.dev/${endpoint}`, {
      method: 'POST',
      headers: { 'X-API-KEY': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q, num }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) return null
    return (await response.json()) as T
  } catch {
    return null
  }
}

async function getJson<T>(url: string, headers?: Record<string, string>): Promise<T | null> {
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!response.ok) return null
    return (await response.json()) as T
  } catch {
    return null
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function dedupe(results: OldeFindResult[], key = (r: OldeFindResult) => r.url): OldeFindResult[] {
  const seen = new Set<string>()
  const out: OldeFindResult[] = []
  for (const result of results) {
    const id = key(result)
    if (!result.url || !result.title || seen.has(id)) continue
    seen.add(id)
    out.push(result)
  }
  return out.slice(0, LIMIT)
}

// ─── Amazon ────────────────────────────────────────────────────────────

const AMAZON_NOISE = /^(books?|kindle store|kindle edition|paperback|hardcover|audible audiobooks?|amazon\.com|movies & tv|music|cds & vinyl|electronics|\d{9,13}[x\d]?)$/i

/** "Amazon.com: Title: 9780…: Last, First: Books" → title + byline. */
function amazonTitle(raw: string): { title: string; subtitle: string | null } {
  const parts = raw
    .replace(/^amazon\.com\s*:\s*/i, '')
    .replace(/\s*[-|]\s*amazon\.com.*$/i, '')
    .split(/\s*:\s+/)
    .map(part => part.trim())
    .filter(part => part && !AMAZON_NOISE.test(part))
  const title = parts[0] || raw.trim()
  const byline = parts.slice(1).find(part => /^[^,]+,\s*[^,]+$/.test(part)) || parts[1] || null
  const subtitle = byline?.includes(',')
    ? byline.split(/,\s*/).reverse().join(' ')
    : byline
  return { title, subtitle }
}

async function findAmazon(q: string): Promise<OldeFindResult[]> {
  const [google, library] = await Promise.all([
    // "book" keeps mugs and vases of the same name out of the list.
    serper<{ organic?: SerperOrganic[] }>('search', `${q} book site:amazon.com`, 10),
    getJson<{
      docs?: Array<{ title?: string; author_name?: string[]; isbn?: string[]; cover_i?: number; first_publish_year?: number }>
    }>(
      `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&fields=title,author_name,isbn,cover_i,first_publish_year&limit=8`,
    ),
  ])

  const fromGoogle: OldeFindResult[] = []
  for (const hit of google?.organic ?? []) {
    const link = hit.link || ''
    if (!isOldeAmazonUrl(link)) continue
    const asin = oldeAmazonAsin(link)
    if (!asin) continue
    const { title, subtitle } = amazonTitle(hit.title || '')
    fromGoogle.push({
      url: `https://www.amazon.com/dp/${asin}`,
      title,
      subtitle,
      image: oldeAmazonCoverFromUrl(link),
    })
  }

  const fromLibrary: OldeFindResult[] = []
  for (const doc of library?.docs ?? []) {
    const isbn10 = doc.isbn?.find(isbn => /^\d{9}[\dX]$/i.test(isbn))
    if (!isbn10 || !doc.title) continue
    const author = doc.author_name?.[0]
    fromLibrary.push({
      url: `https://www.amazon.com/dp/${isbn10.toUpperCase()}`,
      title: doc.title,
      subtitle: [author, doc.first_publish_year].filter(Boolean).join(' · ') || null,
      image: doc.cover_i
        ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
        : `https://covers.openlibrary.org/b/isbn/${isbn10}-M.jpg?default=false`,
    })
  }

  // Real Amazon pages lead; catalog books fill in when Google is thin.
  return dedupe([...fromGoogle, ...fromLibrary])
}

// ─── Spotify ───────────────────────────────────────────────────────────

type SpotifyImage = { url?: string }
type SpotifyItem = {
  name?: string
  external_urls?: { spotify?: string }
  artists?: { name?: string }[]
  images?: SpotifyImage[]
  album?: { images?: SpotifyImage[] }
  owner?: { display_name?: string }
  release_date?: string
} | null

async function findSpotify(q: string): Promise<OldeFindResult[]> {
  const token = await spotifyAppToken()
  if (!token) return []
  const data = await getJson<{
    tracks?: { items?: SpotifyItem[] }
    albums?: { items?: SpotifyItem[] }
    artists?: { items?: SpotifyItem[] }
    playlists?: { items?: SpotifyItem[] }
  }>(
    `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track,album,artist,playlist&limit=4`,
    { Authorization: `Bearer ${token}` },
  )
  if (!data) return []

  const shape = (item: SpotifyItem, label: string): OldeFindResult | null => {
    const url = item?.external_urls?.spotify
    if (!item || !url || !item.name) return null
    const by =
      item.artists?.map(artist => artist.name).filter(Boolean).join(', ')
      || item.owner?.display_name
      || ''
    const year = item.release_date?.slice(0, 4)
    return {
      url,
      title: item.name,
      subtitle: [label, by, label === 'Album' ? year : null].filter(Boolean).join(' · '),
      image: item.images?.[0]?.url || item.album?.images?.[0]?.url || null,
    }
  }

  const lanes = [
    (data.tracks?.items ?? []).map(item => shape(item, 'Song')),
    (data.albums?.items ?? []).map(item => shape(item, 'Album')),
    (data.artists?.items ?? []).map(item => shape(item, 'Artist')),
    (data.playlists?.items ?? []).map(item => shape(item, 'Playlist')),
  ].map(lane => lane.filter((r): r is OldeFindResult => r != null))

  // Spotify's API has no cross-type "top result" — deal the lanes round-robin.
  const dealt: OldeFindResult[] = []
  for (let i = 0; i < 4; i++) {
    for (const lane of lanes) if (lane[i]) dealt.push(lane[i])
  }
  return dedupe(dealt)
}

// ─── YouTube ───────────────────────────────────────────────────────────

async function findYoutube(q: string): Promise<OldeFindResult[]> {
  const data = await serper<{ videos?: SerperVideo[] }>('videos', `${q} youtube`, 12)
  return dedupe(
    (data?.videos ?? [])
      // A video, not a channel or a playlist page of the same name.
      .filter(video => video.link && isOldeYoutubeUrl(video.link) && /[?&]v=|youtu\.be\/|\/shorts\//.test(video.link))
      .map(video => ({
        url: video.link!,
        title: video.title || video.link!,
        subtitle: [video.channel, video.duration, video.date].filter(Boolean).join(' · ') || null,
        image: video.imageUrl || null,
      })),
  )
}

// ─── Wikipedia ─────────────────────────────────────────────────────────

async function findWikipedia(q: string): Promise<OldeFindResult[]> {
  const data = await getJson<{
    pages?: Array<{ key?: string; title?: string; description?: string; thumbnail?: { url?: string } | null }>
  }>(
    `https://en.wikipedia.org/w/rest.php/v1/search/title?q=${encodeURIComponent(q)}&limit=${LIMIT}`,
    { 'User-Agent': 'wvrld.com add-by-name' },
  )
  return dedupe(
    (data?.pages ?? []).map(page => ({
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.key || '')}`,
      title: page.title || '',
      subtitle: page.description || null,
      image: page.thumbnail?.url
        ? page.thumbnail.url.startsWith('//')
          ? `https:${page.thumbnail.url}`
          : page.thumbnail.url
        : null,
    })).filter(result => !result.url.endsWith('/wiki/')),
  )
}

// ─── Art ───────────────────────────────────────────────────────────────

/**
 * Three museums that publish their collections with open search and
 * need no key: the Art Institute of Chicago, the Metropolitan Museum,
 * and the Cleveland Museum of Art. Each gives its best few, dealt in turn.
 */
const ART_EACH = 4

async function findArtChicago(q: string): Promise<OldeFindResult[]> {
  const data = await getJson<{
    data?: Array<{ id?: number; title?: string; artist_title?: string | null; image_id?: string | null; date_display?: string | null }>
  }>(
    `https://api.artic.edu/api/v1/artworks/search?q=${encodeURIComponent(q)}&limit=${ART_EACH + 2}&fields=id,title,artist_title,image_id,date_display`,
  )
  return (data?.data ?? []).flatMap(work => (work.id && work.title && work.image_id ? [{
    url: `https://www.artic.edu/artworks/${work.id}`,
    title: work.title,
    subtitle: [work.artist_title, work.date_display, 'Art Institute of Chicago'].filter(Boolean).join(' · '),
    image: `https://www.artic.edu/iiif/2/${work.image_id}/full/843,/0/default.jpg`,
  }] : []))
}

async function findArtMet(q: string): Promise<OldeFindResult[]> {
  // The search gives ids only; each work is then read on its own.
  const found = await getJson<{ objectIDs?: number[] | null }>(
    `https://collectionapi.metmuseum.org/public/collection/v1.1/search?hasImages=true&q=${encodeURIComponent(q)}`,
  )
  const works = await Promise.all((found?.objectIDs ?? []).slice(0, ART_EACH + 2).map(id => getJson<{
    title?: string
    artistDisplayName?: string
    objectDate?: string
    primaryImageSmall?: string
    objectURL?: string
  }>(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`)))
  return works.flatMap(work => (work?.title && work.primaryImageSmall && work.objectURL ? [{
    url: work.objectURL,
    title: work.title,
    subtitle: [work.artistDisplayName, work.objectDate, 'The Met'].filter(Boolean).join(' · '),
    image: work.primaryImageSmall,
  }] : []))
}

async function findArtCleveland(q: string): Promise<OldeFindResult[]> {
  const data = await getJson<{
    data?: Array<{
      title?: string
      url?: string
      creation_date?: string | null
      creators?: { description?: string }[]
      images?: { web?: { url?: string } } | null
    }>
  }>(
    `https://openaccess-api.clevelandart.org/api/artworks/?q=${encodeURIComponent(q)}&has_image=1&limit=${ART_EACH + 2}`,
  )
  return (data?.data ?? []).flatMap(work => (work.title && work.url && work.images?.web?.url ? [{
    url: work.url,
    title: work.title,
    // "Aristide Maillol (French, 1861–1944)" → "Aristide Maillol"
    subtitle: [work.creators?.[0]?.description?.replace(/\s*\(.*$/, ''), work.creation_date, 'Cleveland Museum of Art']
      .filter(Boolean).join(' · '),
    image: work.images.web.url,
  }] : []))
}

async function findArt(q: string): Promise<OldeFindResult[]> {
  const lanes = await Promise.all([findArtChicago, findArtMet, findArtCleveland].map(find => (
    find(q).catch(() => [] as OldeFindResult[])
  )))
  const dealt: OldeFindResult[] = []
  for (let i = 0; i < ART_EACH; i++) {
    for (const lane of lanes) if (lane[i]) dealt.push({ ...lane[i], desk: 'art' })
  }
  return dedupe(dealt).slice(0, 10)
}

// ─── Google-backed desks ───────────────────────────────────────────────

async function findWeb(
  q: string,
  scope: string,
  keep: (url: string) => boolean,
): Promise<OldeFindResult[]> {
  const data = await serper<{ organic?: SerperOrganic[] }>('search', scope ? `${q} ${scope}` : q, 10)
  return dedupe(
    (data?.organic ?? [])
      .filter(hit => hit.link && keep(hit.link))
      .map(hit => ({
        url: hit.link!,
        title: (hit.title || hit.link!).replace(/\s+on X:?\s*$/i, ''),
        subtitle: [hostOf(hit.link!), hit.snippet].filter(Boolean).join(' — ') || null,
        image: hit.imageUrl || null,
      })),
  )
}

/** How many hits each service gives a mixed list. */
const ALL_EACH = 4

/**
 * Recent answers, kept a few minutes: a name typed letter by letter
 * asks for the same words more than once, and two of the services are
 * paid for by the search.
 */
const CACHE_MS = 5 * 60_000
const CACHE_MAX = 300
const cache = new Map<string, { at: number; results: OldeFindResult[] }>()

export async function oldeFindLinks(scope: OldeFindScope, query: string): Promise<OldeFindResult[]> {
  const q = query.replace(/\s+/g, ' ').trim().slice(0, 200)
  if (!q) return []
  const key = `${scope}\n${q.toLowerCase()}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.results
  const results = scope === OLDE_FIND_ALL ? await findAll(q) : await findOne(scope, q)
  // An empty answer may be a service that did not reply: ask again next time.
  if (results.length) {
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!)
    cache.set(key, { at: Date.now(), results })
  }
  return results
}

/** Books, music, and videos together: each service's best few, dealt in turn. */
async function findAll(q: string): Promise<OldeFindResult[]> {
  const lanes = await Promise.all(OLDE_FIND_ALL_DESKS.map(async desk => (
    (await findOne(desk, q).catch(() => [])).slice(0, ALL_EACH).map(result => ({ ...result, desk }))
  )))
  const dealt: OldeFindResult[] = []
  for (let i = 0; i < ALL_EACH; i++) {
    for (const lane of lanes) if (lane[i]) dealt.push(lane[i])
  }
  return dealt
}

async function findOne(desk: OldeFindDesk, q: string): Promise<OldeFindResult[]> {
  switch (desk) {
    case 'amazon':
      return findAmazon(q)
    case 'music':
      return findSpotify(q)
    case 'video':
      return findYoutube(q)
    case 'wikipedia':
      return findWikipedia(q)
    case 'tweets':
      return findWeb(q, 'site:x.com OR site:twitter.com', isOldeTweetUrl)
    case 'instagram':
      return findWeb(q, 'site:instagram.com', isOldeInstagramUrl)
    case 'pdf':
      return findWeb(q, 'filetype:pdf', url => /\.pdf(?:[?#]|$)/i.test(url))
    case 'websites':
      return findWeb(q, '', () => true)
    case 'art':
      return findArt(q)
  }
}
