import 'server-only'

export type GalleryImage = {
  title: string
  /** Hover copy — artist, museum, or short caption. Never shown as permanent UI. */
  description?: string
  url: string
  sourcePage: string
  source: string
  /** Stable id assigned at export / curation time when missing. */
  id?: string
  /** Visual-form tags from the vision curation pass (silhouette, palette, composition). */
  forms?: string[]
}

/** One page after the vision pass has looked: exhibition first, dump last. */
export type GalleryCuratedPage = {
  /** One-sentence curatorial thesis; empty when curation was skipped. */
  thesis: string
  featured: GalleryImage[]
  supplementary: GalleryImage[]
}

/**
 * A Form theme: the same shape as a Keyword concept — a named node that opens
 * a full page of results. Keyword groups subjects; Form groups visual rhymes.
 */
export type GalleryFormTheme = {
  /** Form label used as the page title, e.g. "diagonal red slash". */
  name: string
  /** Soft edge parallel to keyword edges — usually "shares this look". */
  edge: string
  page: GalleryCuratedPage
}

export type GalleryLayoutSpec = {
  maxWidth: 'full' | number
  topPadding: number
  sidePadding: number
  bottomSpace: number
  headerWidth: number
  gridStyle: 'masonry' | 'fixed-height'
  columnWidth: number
  columnGap: number
  imageRadius: number
  tileHeight: number
  imageHeight: number
  tilePadding: number
  tileSurface: 'sand-card' | 'subtle' | 'transparent'
  keywordLabel: string
  formLabel: string
  relationLayout: 'cards' | 'rows'
  relationMinWidth: number
  relationGap: number
  previewCount: number
  previewHeight: number
  titlePosition: 'above' | 'below'
  cardSurface: 'filled' | 'bare'
}

export const DEFAULT_GALLERY_LAYOUT: GalleryLayoutSpec = {
  maxWidth: 'full',
  topPadding: 96,
  sidePadding: 48,
  bottomSpace: 300,
  // Legacy — presentation belongs in gallery.shell.html (Update Master).
  // Never apply this as max-width on the whole <header>.
  headerWidth: 680,
  gridStyle: 'fixed-height',
  columnWidth: 240,
  columnGap: 3,
  imageRadius: 16,
  tileHeight: 300,
  imageHeight: 220,
  tilePadding: 26,
  tileSurface: 'sand-card',
  keywordLabel: 'Similar Keyword',
  formLabel: 'Similar Form',
  relationLayout: 'cards',
  relationMinWidth: 160,
  relationGap: 3,
  previewCount: 5,
  previewHeight: 72,
  titlePosition: 'below',
  cardSurface: 'filled',
}

/** Strip tracking noise and collapse obvious CDN aliases for URL dedupe. */
export function normalizeGalleryImageUrl(url: string) {
  try {
    const parsed = new URL(absoluteUrl(url.trim()))
    parsed.hash = ''
    parsed.protocol = 'https:'
    parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, '')
    for (const key of [...parsed.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|mc_|ref$)/i.test(key)) parsed.searchParams.delete(key)
    }
    // Wikimedia thumbnails → original file key
    parsed.pathname = parsed.pathname
      .replace(/\/thumb\/(\S+?)\/\d+px-[^/]+$/i, '/$1')
      .replace(/\/+/g, '/')
    // Cloudinary version segment is not identity
    parsed.pathname = parsed.pathname.replace(/\/v\d+\//, '/')
    return parsed.toString()
  } catch {
    return url.trim()
  }
}

/**
 * Stable identity for hard dedupe. Prefers content-addressed Cloudinary
 * hashes (same bytes → same key even when source URLs differ).
 */
export function galleryImageDedupeKey(image: Pick<GalleryImage, 'url' | 'sourcePage'>) {
  const cloudHash = image.url.match(/\/(?:wvrld\/)?gallery-assets\/([a-f0-9]{64})/i)
  if (cloudHash) return `bytes:${cloudHash[1].toLowerCase()}`
  return `url:${normalizeGalleryImageUrl(image.url)}`
}

/** Soft key for profile / brand churn (many scrapes of the same landing page). */
export function galleryImageSoftDedupeKey(image: GalleryImage) {
  try {
    const page = new URL(absoluteUrl(image.sourcePage || image.url))
    page.hash = ''
    page.protocol = 'https:'
    page.hostname = page.hostname.toLowerCase().replace(/^www\./, '')
    const host = page.hostname
    const path = page.pathname.replace(/\/+$/, '') || '/'
    // X/Twitter profiles (not status URLs)
    if ((host === 'x.com' || host === 'twitter.com') && /^\/[^/]+$/i.test(path)) {
      return `profile:${host}${path.toLowerCase()}`
    }
    // Substack profile / publication home
    if (host === 'substack.com' && /^\/@[^/]+$/i.test(path)) {
      return `profile:${host}${path.toLowerCase()}`
    }
    if (host.endsWith('.substack.com') && path === '/') {
      return `profile:${host}`
    }
    // Brand / logo landing pages that flood Google results
    if (/\/brand\/?$/i.test(path) || /\/logo\/?$/i.test(path)) {
      return `brand:${host}${path.toLowerCase()}`
    }
    return null
  } catch {
    return null
  }
}

/** Keep first claim per hard key; optionally collapse soft profile/brand dupes. */
export function dedupeGalleryImages(images: GalleryImage[], opts: { soft?: boolean } = {}) {
  const seenHard = new Set<string>()
  const seenSoft = new Set<string>()
  const out: GalleryImage[] = []
  for (const image of images) {
    const hard = galleryImageDedupeKey(image)
    if (seenHard.has(hard)) continue
    if (opts.soft !== false) {
      const soft = galleryImageSoftDedupeKey(image)
      if (soft && seenSoft.has(soft)) continue
      if (soft) seenSoft.add(soft)
    }
    seenHard.add(hard)
    out.push(image)
  }
  return out
}

function boundedNumber(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.round(value)))
    : fallback
}

function cleanSectionLabel(value: unknown, fallback: string) {
  return typeof value === 'string' && value.trim()
    ? value.trim().replace(/[<>]/g, '').slice(0, 48)
    : fallback
}

/**
 * Pull explicit presentation numbers out of the editable prompt so the LLM
 * cannot drop them (e.g. "16px corner radius" → imageRadius 0).
 */
export function extractGalleryLayoutHints(prompt: string): Partial<GalleryLayoutSpec> {
  const text = prompt || ''
  const hints: Partial<GalleryLayoutSpec> = {}

  const wantsSharp =
    /\b(sharp|square)\s+corners?\b/i.test(text)
    || /\bno\s+(border[- ]?)?radius\b/i.test(text)
    || /\b0\s*px\s+corner\s+radius\b/i.test(text)
  const radiusMatch =
    text.match(/(\d+)\s*px\s+corner\s+radius/i)
    || text.match(/corner\s+radius[^.\n\d]{0,24}(\d+)\s*px/i)
    || text.match(/\*\*(\d+)px\s+corner\s+radius\*\*/i)
  if (wantsSharp) {
    hints.imageRadius = 0
  } else if (radiusMatch) {
    hints.imageRadius = boundedNumber(Number(radiusMatch[1]), DEFAULT_GALLERY_LAYOUT.imageRadius, 0, 80)
  } else if (/\brounded\b/i.test(text) && /\b(box|boxes|card|cards)\b/i.test(text)) {
    hints.imageRadius = DEFAULT_GALLERY_LAYOUT.imageRadius
  }

  if (
    /#222(?:222)?\b/i.test(text)
    || /#1a1a1a\b/i.test(text)
    || /#1c1c1f\b/i.test(text)
    || /#000(?:000)?\b/i.test(text)
    || /\b000\s+black\b/i.test(text)
    || /\bpure\s+black\b/i.test(text)
    || /#131313\b/i.test(text)
    || /sand\s+message[- ]?card/i.test(text)
    || /sand\s+chat\s+fill/i.test(text)
    || /wvrld\s+card\s+surface/i.test(text)
  ) {
    hints.tileSurface = 'sand-card'
  }

  return hints
}

/** Validate the small JSON layout plan compiled from the maker-editable prompt. */
export function normalizeGalleryLayoutSpec(value: unknown): GalleryLayoutSpec {
  const row = value && typeof value === 'object'
    ? value as Partial<Record<keyof GalleryLayoutSpec, unknown>>
    : {}
  return {
    maxWidth: row.maxWidth === 'full' || typeof row.maxWidth !== 'number'
      ? 'full'
      : boundedNumber(row.maxWidth, 1200, 480, 1800),
    topPadding: boundedNumber(row.topPadding, DEFAULT_GALLERY_LAYOUT.topPadding, 0, 240),
    sidePadding: boundedNumber(row.sidePadding, DEFAULT_GALLERY_LAYOUT.sidePadding, 0, 120),
    bottomSpace: boundedNumber(row.bottomSpace, DEFAULT_GALLERY_LAYOUT.bottomSpace, 0, 800),
    headerWidth: boundedNumber(row.headerWidth, DEFAULT_GALLERY_LAYOUT.headerWidth, 280, 1200),
    gridStyle: row.gridStyle === 'fixed-height' ? 'fixed-height' : 'masonry',
    columnWidth: boundedNumber(row.columnWidth, DEFAULT_GALLERY_LAYOUT.columnWidth, 100, 520),
    columnGap: boundedNumber(row.columnGap, DEFAULT_GALLERY_LAYOUT.columnGap, 0, 80),
    imageRadius: boundedNumber(row.imageRadius, DEFAULT_GALLERY_LAYOUT.imageRadius, 0, 80),
    tileHeight: boundedNumber(row.tileHeight, DEFAULT_GALLERY_LAYOUT.tileHeight, 120, 800),
    imageHeight: boundedNumber(row.imageHeight, DEFAULT_GALLERY_LAYOUT.imageHeight, 80, 720),
    tilePadding: boundedNumber(row.tilePadding, DEFAULT_GALLERY_LAYOUT.tilePadding, 0, 80),
    tileSurface: row.tileSurface === 'transparent'
      ? 'transparent'
      : row.tileSurface === 'subtle'
        ? 'subtle'
        : 'sand-card',
    keywordLabel: cleanSectionLabel(row.keywordLabel, DEFAULT_GALLERY_LAYOUT.keywordLabel),
    formLabel: cleanSectionLabel(row.formLabel, DEFAULT_GALLERY_LAYOUT.formLabel),
    relationLayout: row.relationLayout === 'rows' ? 'rows' : 'cards',
    relationMinWidth: boundedNumber(row.relationMinWidth, DEFAULT_GALLERY_LAYOUT.relationMinWidth, 160, 600),
    relationGap: boundedNumber(row.relationGap, DEFAULT_GALLERY_LAYOUT.relationGap, 0, 80),
    previewCount: boundedNumber(row.previewCount, DEFAULT_GALLERY_LAYOUT.previewCount, 1, 12),
    previewHeight: boundedNumber(row.previewHeight, DEFAULT_GALLERY_LAYOUT.previewHeight, 36, 240),
    titlePosition: row.titlePosition === 'above' ? 'above' : 'below',
    cardSurface: row.cardSurface === 'bare' ? 'bare' : 'filled',
  }
}

const UA = 'Wvrld/1.0 (sand gallery image gatherer; contact: sand)'

async function fetchJson<T>(url: string, timeoutMs = 10_000, headers?: HeadersInit): Promise<T | null> {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) return null
    return await response.json() as T
  } catch {
    return null
  }
}

function absoluteUrl(url: string) {
  if (url.startsWith('//')) return `https:${url}`
  return url
}

/** Wikimedia Commons file search. */
async function fromCommons(query: string, limit: number): Promise<GalleryImage[]> {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: query,
    gsrnamespace: '6',
    gsrlimit: String(Math.min(limit, 20)),
    prop: 'imageinfo',
    iiprop: 'url',
    iiurlwidth: '1600',
    format: 'json',
    origin: '*',
  })
  const body = await fetchJson<{
    query?: {
      pages?: Record<string, {
        title?: string
        imageinfo?: Array<{ thumburl?: string; url?: string; descriptionurl?: string }>
      }>
    }
  }>(`https://commons.wikimedia.org/w/api.php?${params}`)
  return Object.values(body?.query?.pages || {}).flatMap(page => {
    const image = page.imageinfo?.[0]
    const url = image?.thumburl || image?.url
    if (!url?.startsWith('https://') || !image?.descriptionurl?.startsWith('https://')) return []
    const title = (page.title || 'Image').replace(/^File:/, '')
    return [{
      title,
      description: `${title} · Wikimedia Commons`,
      url,
      sourcePage: image.descriptionurl,
      source: 'commons',
    }]
  })
}

/** Metropolitan Museum of Art open access. */
async function fromMet(query: string, limit: number): Promise<GalleryImage[]> {
  const search = await fetchJson<{ objectIDs?: number[] | null }>(
    `https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&q=${encodeURIComponent(query)}`,
  )
  const ids = (search?.objectIDs || []).slice(0, limit)
  const images: GalleryImage[] = []
  await Promise.all(ids.map(async id => {
    const object = await fetchJson<{
      title?: string
      objectURL?: string
      primaryImage?: string
      primaryImageSmall?: string
      isPublicDomain?: boolean
    }>(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`)
    const url = object?.primaryImage || object?.primaryImageSmall
    if (!object?.isPublicDomain || !url?.startsWith('http')) return
    const title = object.title || `Met ${id}`
    images.push({
      title,
      description: `${title} · The Met`,
      url,
      sourcePage: object.objectURL || `https://www.metmuseum.org/art/collection/search/${id}`,
      source: 'met',
    })
  }))
  return images
}

// Art Institute of Chicago removed: api.artic.edu metadata still works, but
// www.artic.edu/iiif image hosts return Cloudflare 403 challenges, so every
// mirror/fetch fails. Re-enable if their IIIF CDN opens up again.
// Covered instead by Met + Cleveland + Rijks + Commons + Openverse.

/** Cleveland Museum of Art open access. */
async function fromCleveland(query: string, limit: number): Promise<GalleryImage[]> {
  const body = await fetchJson<{
    data?: Array<{
      title?: string
      url?: string
      images?: { web?: { url?: string }; print?: { url?: string } }
      creaton?: Array<{ description?: string }>
    }>
  }>(
    `https://openaccess-api.clevelandart.org/api/artworks/?q=${encodeURIComponent(query)}&has_image=1&limit=${limit}`,
  )
  return (body?.data || []).flatMap(item => {
    const url = item.images?.web?.url || item.images?.print?.url
    if (!url?.startsWith('http') || !item.url) return []
    const title = item.title || 'Cleveland artwork'
    return [{
      title,
      description: `${title} · Cleveland Museum of Art`,
      url,
      sourcePage: item.url,
      source: 'cleveland',
    }]
  })
}

/** Openverse — Creative Commons images across many providers. */
async function fromOpenverse(query: string, limit: number): Promise<GalleryImage[]> {
  const body = await fetchJson<{
    results?: Array<{
      title?: string
      url?: string
      foreign_landing_url?: string
      thumbnail?: string
    }>
  }>(
    `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=${Math.min(limit, 20)}`,
  )
  return (body?.results || []).flatMap(item => {
    const url = item.url || item.thumbnail
    if (!url?.startsWith('http') || !item.foreign_landing_url?.startsWith('http')) return []
    const title = item.title || 'Openverse image'
    return [{
      title,
      description: title,
      url,
      sourcePage: item.foreign_landing_url,
      source: 'openverse',
    }]
  })
}

/** Rijksmuseum — public key works for read-only collection search. */
async function fromRijks(query: string, limit: number): Promise<GalleryImage[]> {
  const key = process.env.RIJKSMUSEUM_API_KEY || '0'
  const body = await fetchJson<{
    artObjects?: Array<{
      title?: string
      webImage?: { url?: string }
      links?: { web?: string }
      objectNumber?: string
    }>
  }>(
    `https://www.rijksmuseum.nl/api/en/collection?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}&imgonly=true&ps=${Math.min(limit, 20)}`,
  )
  return (body?.artObjects || []).flatMap(item => {
    const url = item.webImage?.url
    const page = item.links?.web
    if (!url?.startsWith('http') || !page?.startsWith('http')) return []
    const title = item.title || item.objectNumber || 'Rijksmuseum'
    return [{
      title,
      description: `${title} · Rijksmuseum`,
      url,
      sourcePage: page,
      source: 'rijks',
    }]
  })
}

/**
 * Domains to load into the Programmable Search Engine (max 50).
 * Paste each `pattern` into CSE → Sites to search.
 * New engines can no longer "search the entire web", so this list is the index.
 */
export const GALLERY_CSE_SITES: ReadonlyArray<{ host: string; pattern: string; label: string }> = [
  // Maker / fan art
  { host: 'deviantart.com', pattern: '*.deviantart.com/*', label: 'DeviantArt' },
  { host: 'tumblr.com', pattern: '*.tumblr.com/*', label: 'Tumblr' },
  { host: 'artstation.com', pattern: '*.artstation.com/*', label: 'ArtStation' },
  { host: 'behance.net', pattern: '*.behance.net/*', label: 'Behance' },
  { host: 'dribbble.com', pattern: '*.dribbble.com/*', label: 'Dribbble' },
  { host: 'cara.app', pattern: '*.cara.app/*', label: 'Cara' },
  // Social / boards
  { host: 'pinterest.com', pattern: '*.pinterest.com/*', label: 'Pinterest' },
  { host: 'x.com', pattern: '*.x.com/*', label: 'X' },
  { host: 'twitter.com', pattern: '*.twitter.com/*', label: 'Twitter' },
  { host: 'substack.com', pattern: '*.substack.com/*', label: 'Substack' },
  { host: 'reddit.com', pattern: '*.reddit.com/*', label: 'Reddit' },
  { host: 'instagram.com', pattern: '*.instagram.com/*', label: 'Instagram' },
  // Photo libraries
  { host: 'unsplash.com', pattern: '*.unsplash.com/*', label: 'Unsplash' },
  { host: 'flickr.com', pattern: '*.flickr.com/*', label: 'Flickr' },
  { host: 'pexels.com', pattern: '*.pexels.com/*', label: 'Pexels' },
  { host: 'pixabay.com', pattern: '*.pixabay.com/*', label: 'Pixabay' },
  { host: '500px.com', pattern: '*.500px.com/*', label: '500px' },
  { host: 'imgur.com', pattern: '*.imgur.com/*', label: 'Imgur' },
  // Reference / wiki
  { host: 'wikipedia.org', pattern: '*.wikipedia.org/*', label: 'Wikipedia' },
  { host: 'wikimedia.org', pattern: '*.wikimedia.org/*', label: 'Wikimedia' },
  { host: 'commons.wikimedia.org', pattern: 'commons.wikimedia.org/*', label: 'Commons' },
  { host: 'fandom.com', pattern: '*.fandom.com/*', label: 'Fandom' },
  { host: 'wikiart.org', pattern: '*.wikiart.org/*', label: 'WikiArt' },
  // Anime / comics / games (literal pop-culture hits)
  { host: 'myanimelist.net', pattern: '*.myanimelist.net/*', label: 'MyAnimeList' },
  { host: 'anilist.co', pattern: '*.anilist.co/*', label: 'AniList' },
  { host: 'anime-planet.com', pattern: '*.anime-planet.com/*', label: 'Anime-Planet' },
  { host: 'pixiv.net', pattern: '*.pixiv.net/*', label: 'Pixiv' },
  { host: 'comicvine.gamespot.com', pattern: 'comicvine.gamespot.com/*', label: 'Comic Vine' },
  { host: 'ign.com', pattern: '*.ign.com/*', label: 'IGN' },
  { host: 'gamespot.com', pattern: '*.gamespot.com/*', label: 'GameSpot' },
  // Design / editorial image culture
  { host: 'are.na', pattern: '*.are.na/*', label: 'Are.na' },
  { host: 'cargo.site', pattern: '*.cargo.site/*', label: 'Cargo' },
  { host: 'rawpixel.com', pattern: '*.rawpixel.com/*', label: 'Rawpixel' },
  { host: 'coverbrowser.com', pattern: '*.coverbrowser.com/*', label: 'Cover Browser' },
  // Museums kept as CSE fill (we also hit their APIs directly)
  { host: 'metmuseum.org', pattern: '*.metmuseum.org/*', label: 'The Met' },
  { host: 'rijksmuseum.nl', pattern: '*.rijksmuseum.nl/*', label: 'Rijksmuseum' },
  { host: 'clevelandart.org', pattern: '*.clevelandart.org/*', label: 'Cleveland Museum' },
]

/** Hosts we siteSearch-boost first (quota-conscious; engine must include them). */
const GALLERY_CSE_BOOST_HOSTS = [
  'deviantart.com',
  'tumblr.com',
  'artstation.com',
  'fandom.com',
  'unsplash.com',
  'flickr.com',
  'x.com',
  'pinterest.com',
  'myanimelist.net',
  'behance.net',
] as const

function cseCredentials() {
  const key = process.env.GOOGLE_CSE_API_KEY || process.env.GOOGLE_API_KEY
  const cx = process.env.GOOGLE_CSE_CX || process.env.GOOGLE_CSE_ID
  if (!key || !cx) return null
  return { key, cx }
}

async function cseImageSearch(opts: {
  key: string
  cx: string
  query: string
  limit: number
  site?: string
}): Promise<GalleryImage[]> {
  const params = new URLSearchParams({
    key: opts.key,
    cx: opts.cx,
    q: opts.query,
    searchType: 'image',
    num: String(Math.min(Math.max(opts.limit, 1), 10)),
    safe: 'active',
  })
  if (opts.site) {
    params.set('siteSearch', opts.site)
    params.set('siteSearchFilter', 'i')
  }
  const body = await fetchJson<{
    items?: Array<{
      title?: string
      link?: string
      image?: { contextLink?: string }
      displayLink?: string
    }>
  }>(`https://www.googleapis.com/customsearch/v1?${params}`)
  return (body?.items || []).flatMap(item => {
    const url = item.link
    const sourcePage = item.image?.contextLink || url
    if (!url?.startsWith('http') || !sourcePage?.startsWith('http')) return []
    const title = item.title || 'Google image'
    const host = item.displayLink || opts.site || 'google'
    return [{
      title,
      description: `${title} · ${host}`,
      url,
      sourcePage,
      source: 'google',
    }]
  })
}

/**
 * Google Programmable Search image hunt across the configured site list.
 * Needs GOOGLE_CSE_API_KEY + GOOGLE_CSE_CX. Keeps call count low (~dozen/gallery)
 * so the free 100/day quota lasts through testing.
 */
export async function gatherGoogleCseImages(
  queries: string[],
  opts: { limit?: number } = {},
): Promise<GalleryImage[]> {
  const creds = cseCredentials()
  if (!creds) return []
  const limit = opts.limit ?? 24
  const cleanQueries = [...new Set(
    queries.map(query => query.trim()).filter(query => query.length >= 2),
  )].slice(0, 3)
  if (!cleanQueries.length) return []

  const primary = cleanQueries[0]
  // 1–2 broad passes (all sites on the engine) + a few host boosts.
  const jobs: Array<Promise<GalleryImage[]>> = cleanQueries.slice(0, 2).map(query =>
    cseImageSearch({ ...creds, query, limit: 10 }),
  )
  for (const host of GALLERY_CSE_BOOST_HOSTS.slice(0, 8)) {
    jobs.push(cseImageSearch({ ...creds, query: primary, limit: 6, site: host }))
  }

  const batches = await Promise.all(jobs)
  const seen = new Set<string>()
  const images: GalleryImage[] = []
  for (const batch of batches) {
    for (const image of batch) {
      if (seen.has(image.url)) continue
      seen.add(image.url)
      images.push(image)
      if (images.length >= limit) return images
    }
  }
  return images
}

/** How the planner classified the topic — drives which sources lead. */
export type GalleryTopicKind =
  | 'anime-manga'
  | 'film-tv'
  | 'games'
  | 'music'
  | 'fine-art'
  | 'photo'
  | 'general'

export type GalleryPlanHints = {
  kind: GalleryTopicKind
  /** Fandom wiki subdomain for the franchise, e.g. "jujutsu-kaisen". */
  fandomWiki?: string | null
  /** Primary subject's X/Twitter handle (no @), when the topic is a person/account. */
  twitterHandle?: string | null
  /** Primary subject's Substack publication slug, when relevant. */
  substackPublication?: string | null
}

/** Sources that are literal topic matches (vs. thematic archive fill). */
export const DIRECT_GALLERY_SOURCES = new Set([
  'web', 'google', 'serper', 'anilist', 'fandom', 'itunes', 'tmdb', 'wikipedia',
  'twitter', 'substack',
])

/** Pull X/Twitter + Substack handles from maker text when the planner omits them. */
export function extractGallerySocialHints(text: string): {
  twitterHandle: string | null
  substackPublication: string | null
} {
  const raw = text || ''
  let twitterHandle: string | null = null
  let substackPublication: string | null = null

  const profileUrl = raw.match(/(?:https?:\/\/)?(?:www\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})(?:\/|\s|$)/i)
  if (profileUrl?.[1] && !/^(search|explore|home|i|intent|hashtag|compose|settings)$/i.test(profileUrl[1])) {
    twitterHandle = profileUrl[1]
  }
  if (!twitterHandle) {
    const mentioned = raw.match(
      /(?:twitter|x)\s*(?:user|handle|account)?\s*[@:]?\s*@?([A-Za-z0-9_]{1,15})\b/i,
    )
    if (mentioned?.[1]) twitterHandle = mentioned[1]
  }
  if (!twitterHandle) {
    const at = raw.match(/@([A-Za-z0-9_]{1,15})\b/)
    if (at?.[1] && /twitter|\bx\b/i.test(raw)) twitterHandle = at[1]
  }

  const substackUrl = raw.match(/(?:https?:\/\/)?([a-z0-9][a-z0-9-]{1,60})\.substack\.com/i)
  if (substackUrl?.[1] && substackUrl[1].toLowerCase() !== 'www') {
    substackPublication = substackUrl[1].toLowerCase()
  }
  if (!substackPublication) {
    const named = raw.match(/substack\s*(?:of|for|publication|newsletter)?\s*[@:]?\s*@?([a-z0-9][a-z0-9-]{1,60})\b/i)
    if (named?.[1]) substackPublication = named[1].toLowerCase()
  }

  return {
    twitterHandle: twitterHandle ? twitterHandle.replace(/^@/, '') : null,
    substackPublication,
  }
}

/** AniList GraphQL — anime/manga covers, banners, and character art. No key. */
async function fromAniList(query: string, limit: number): Promise<GalleryImage[]> {
  try {
    const response = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        query: `query ($search: String) {
          Page(perPage: 3) {
            media(search: $search, sort: SEARCH_MATCH) {
              siteUrl
              title { romaji english }
              coverImage { extraLarge }
              bannerImage
              characters(perPage: 12, sort: FAVOURITES_DESC) {
                nodes { name { full } image { large } siteUrl }
              }
            }
          }
        }`,
        variables: { search: query },
      }),
    })
    if (!response.ok) return []
    const body = await response.json() as {
      data?: {
        Page?: {
          media?: Array<{
            siteUrl?: string
            title?: { romaji?: string; english?: string }
            coverImage?: { extraLarge?: string }
            bannerImage?: string
            characters?: { nodes?: Array<{ name?: { full?: string }; image?: { large?: string }; siteUrl?: string }> }
          }>
        }
      }
    }
    const images: GalleryImage[] = []
    const seen = new Set<string>()
    for (const media of body.data?.Page?.media || []) {
      const mediaTitle = media.title?.english || media.title?.romaji || query
      const page = media.siteUrl || 'https://anilist.co'
      for (const [url, label] of [
        [media.coverImage?.extraLarge, `${mediaTitle} — cover`],
        [media.bannerImage, `${mediaTitle} — key art`],
      ] as const) {
        if (url?.startsWith('http') && !seen.has(url)) {
          seen.add(url)
          images.push({ title: label, description: `${label} · AniList`, url, sourcePage: page, source: 'anilist' })
        }
      }
      for (const node of media.characters?.nodes || []) {
        const url = node.image?.large
        if (!url?.startsWith('http') || seen.has(url)) continue
        seen.add(url)
        const name = node.name?.full || 'Character'
        images.push({
          title: name,
          description: `${name} — ${mediaTitle} · AniList`,
          url,
          sourcePage: node.siteUrl || page,
          source: 'anilist',
        })
      }
      if (images.length >= limit) break
    }
    return images.slice(0, limit)
  } catch {
    return []
  }
}

/**
 * Fandom wiki lead images for pages matching the topic — key visuals,
 * character portraits, scene art. The planner supplies the wiki subdomain.
 */
async function fromFandomWiki(slug: string, queries: string[], limit: number): Promise<GalleryImage[]> {
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/i.test(slug)) return []
  const images: GalleryImage[] = []
  const seen = new Set<string>()
  for (const query of queries.slice(0, 3)) {
    if (images.length >= limit) break
    const params = new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrsearch: query,
      gsrlimit: '10',
      prop: 'pageimages|info',
      piprop: 'original',
      inprop: 'url',
      format: 'json',
    })
    const body = await fetchJson<{
      query?: {
        pages?: Record<string, {
          title?: string
          fullurl?: string
          original?: { source?: string }
        }>
      }
    }>(`https://${slug}.fandom.com/api.php?${params}`)
    for (const page of Object.values(body?.query?.pages || {})) {
      const url = page.original?.source
      if (!url?.startsWith('http') || seen.has(url)) continue
      seen.add(url)
      const title = page.title || 'Fandom image'
      images.push({
        title,
        description: `${title} · Fandom`,
        url,
        sourcePage: page.fullurl || `https://${slug}.fandom.com`,
        source: 'fandom',
      })
      if (images.length >= limit) break
    }
  }
  return images
}

/** Apple's iTunes search — album and soundtrack artwork at high res. No key. */
async function fromItunes(query: string, limit: number): Promise<GalleryImage[]> {
  const body = await fetchJson<{
    results?: Array<{
      collectionName?: string
      artistName?: string
      artworkUrl100?: string
      collectionViewUrl?: string
    }>
  }>(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=album&limit=${Math.min(limit, 12)}`)
  return (body?.results || []).flatMap(item => {
    const thumb = item.artworkUrl100
    if (!thumb?.startsWith('http')) return []
    const url = thumb.replace(/100x100(bb)?\.(jpg|png)/, '1200x1200bb.$2')
    const title = item.collectionName || 'Album'
    return [{
      title,
      description: item.artistName ? `${title} — ${item.artistName} · Apple Music` : `${title} · Apple Music`,
      url,
      sourcePage: item.collectionViewUrl || url,
      source: 'itunes',
    }]
  }).slice(0, limit)
}

/** TMDB posters/backdrops for film & TV — only when TMDB_API_KEY is set. */
async function fromTmdb(query: string, limit: number): Promise<GalleryImage[]> {
  const key = process.env.TMDB_API_KEY
  if (!key) return []
  const body = await fetchJson<{
    results?: Array<{
      id?: number
      media_type?: string
      title?: string
      name?: string
      poster_path?: string | null
      backdrop_path?: string | null
    }>
  }>(`https://api.themoviedb.org/3/search/multi?api_key=${encodeURIComponent(key)}&query=${encodeURIComponent(query)}`)
  const images: GalleryImage[] = []
  for (const item of body?.results || []) {
    if (item.media_type !== 'movie' && item.media_type !== 'tv') continue
    const title = item.title || item.name || 'Title'
    const page = `https://www.themoviedb.org/${item.media_type}/${item.id}`
    if (item.poster_path) {
      images.push({
        title,
        description: `${title} — poster · TMDB`,
        url: `https://image.tmdb.org/t/p/w780${item.poster_path}`,
        sourcePage: page,
        source: 'tmdb',
      })
    }
    if (item.backdrop_path) {
      images.push({
        title,
        description: `${title} — still · TMDB`,
        url: `https://image.tmdb.org/t/p/w1280${item.backdrop_path}`,
        sourcePage: page,
        source: 'tmdb',
      })
    }
    if (images.length >= limit) break
  }
  return images.slice(0, limit)
}

/** Google Images via serper.dev — only when SERPER_API_KEY is set. */
async function fromSerper(query: string, limit: number): Promise<GalleryImage[]> {
  const key = process.env.SERPER_API_KEY
  if (!key) return []
  try {
    const response = await fetch('https://google.serper.dev/images', {
      method: 'POST',
      headers: { 'X-API-KEY': key, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ q: query, num: Math.min(limit, 20) }),
    })
    if (!response.ok) return []
    const body = await response.json() as {
      images?: Array<{
        title?: string
        imageUrl?: string
        imageWidth?: number
        imageHeight?: number
        link?: string
      }>
    }
    return (body.images || []).flatMap(item => {
      const url = item.imageUrl
      if (!url?.startsWith('http')) return []
      // Skip icons and tracking pixels.
      if ((item.imageWidth || 0) > 0 && (item.imageWidth || 0) < 200) return []
      const title = item.title || query
      return [{
        title,
        description: title,
        url,
        sourcePage: item.link?.startsWith('http') ? item.link : url,
        source: 'serper',
      }]
    }).slice(0, limit)
  } catch {
    return []
  }
}

/**
 * Pull images posted by an X/Twitter account (media-tab energy).
 * Uses profile meta + Google image hits on that account, then expands tweet
 * URLs via Twitter's syndication endpoint so each tile links to a real status.
 */
async function fromTwitterUserMedia(handle: string, limit: number): Promise<GalleryImage[]> {
  const clean = handle.replace(/^@/, '').trim()
  if (!/^[A-Za-z0-9_]{1,15}$/.test(clean)) return []
  const images: GalleryImage[] = []
  const seen = new Set<string>()
  const profilePage = `https://x.com/${clean}`
  const take = (url: string | undefined | null, title: string, sourcePage: string) => {
    if (!url?.startsWith('http') || seen.has(url) || images.length >= limit) return
    seen.add(url)
    const upgraded = url
      .replace(/_normal\.(jpg|jpeg|png|webp)/i, '_400x400.$1')
      .replace(/name=small\b/i, 'name=medium')
    images.push({
      title,
      description: `${title} · @${clean}`,
      url: upgraded.startsWith('http') ? upgraded : url,
      sourcePage,
      source: 'twitter',
    })
  }

  const profile = await fetchJson<{
    user?: { avatar_url?: string; banner_url?: string; name?: string }
  }>(`https://api.fxtwitter.com/${encodeURIComponent(clean)}`)
  const display = profile?.user?.name || clean
  if (profile?.user?.banner_url) {
    take(profile.user.banner_url, `${display} — banner`, profilePage)
  }
  if (profile?.user?.avatar_url) {
    take(profile.user.avatar_url, `${display} — avatar`, profilePage)
  }

  // Image search scoped to the account — closest durable stand-in for /media.
  const serperHits = await Promise.all([
    fromSerper(`site:x.com/${clean}`, Math.min(18, limit)),
    fromSerper(`site:twitter.com/${clean}`, Math.min(12, limit)),
  ])
  const candidates = serperHits.flat()
  let enriched = 0
  for (const hit of candidates) {
    if (images.length >= limit) break
    const tweetMatch = hit.sourcePage.match(/(?:x\.com|twitter\.com)\/[^/]+\/status\/(\d+)/i)
    const isTwimg = /pbs\.twimg\.com|video\.twimg\.com/i.test(hit.url)
    if (!tweetMatch && !isTwimg) continue

    if (tweetMatch && enriched < 10) {
      enriched += 1
      const statusId = tweetMatch[1]
      const statusUrl = `https://x.com/${clean}/status/${statusId}`
      const syn = await fetchJson<{
        text?: string
        mediaDetails?: Array<{ media_url_https?: string }>
      }>(`https://cdn.syndication.twimg.com/tweet-result?id=${statusId}&token=x`, 8_000)
      const media = syn?.mediaDetails || []
      if (media.length) {
        const label = (syn?.text || hit.title || `@${clean}`).replace(/\s+/g, ' ').trim().slice(0, 90)
        for (const item of media) take(item.media_url_https, label || `@${clean}`, statusUrl)
        continue
      }
      // Syndication missed media — keep the search hit if it's a Twitter CDN image.
      if (isTwimg) take(hit.url, hit.title || `@${clean}`, statusUrl)
      continue
    }

    if (isTwimg) {
      const sourcePage = hit.sourcePage.startsWith('http') ? hit.sourcePage : profilePage
      take(hit.url, hit.title || `@${clean}`, sourcePage)
    }
  }

  return images.slice(0, limit)
}

/** Pull cover/post images from a Substack publication RSS feed. */
async function fromSubstackPublication(slug: string, limit: number): Promise<GalleryImage[]> {
  const clean = slug.replace(/^@/, '').trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(clean)) return []
  const feedUrl = `https://${clean}.substack.com/feed`
  const siteUrl = `https://${clean}.substack.com`
  try {
    const response = await fetch(feedUrl, {
      headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml' },
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) return []
    const xml = await response.text()
    const images: GalleryImage[] = []
    const seen = new Set<string>()
    const take = (url: string | undefined | null, title: string, sourcePage: string) => {
      if (!url?.startsWith('http') || seen.has(url) || images.length >= limit) return
      // Skip tiny icons / tracking pixels when the URL encodes dimensions.
      if (/[?&]w=(?:1|2|3|4|5)\d\b/i.test(url) && !/w_1456|w_2400|w_1200/i.test(url)) {
        /* keep — Substack CDN often uses w_ in path differently */
      }
      seen.add(url)
      images.push({
        title,
        description: `${title} · Substack`,
        url,
        sourcePage,
        source: 'substack',
      })
    }

    const channelImage = xml.match(/<channel>[\s\S]*?<image>[\s\S]*?<url>([^<]+)<\/url>/i)?.[1]?.trim()
    if (channelImage) take(channelImage, `${clean} — publication image`, siteUrl)

    const items = xml.split(/<item[\s>]/i).slice(1)
    for (const item of items) {
      if (images.length >= limit) break
      const title = (item.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>/i)
        || item.match(/<title>([^<]+)<\/title>/i))?.[1]?.trim() || clean
      const link = (item.match(/<link>([^<]+)<\/link>/i)?.[1]
        || item.match(/<guid[^>]*>([^<]+)<\/guid>/i)?.[1]
        || siteUrl).trim()
      const enclosure = item.match(/<enclosure[^>]+url="([^"]+)"[^>]*>/i)?.[1]
      if (enclosure && /\.(jpe?g|png|gif|webp)(\?|$)/i.test(enclosure)) {
        take(enclosure, title, link)
      }
      const content = item.match(/<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/i)?.[1] || ''
      for (const match of content.matchAll(/<img[^>]+src="([^"]+)"/gi)) {
        const src = match[1]
        if (/substackcdn\.com|substack-post-media|bucketeer/i.test(src)) {
          take(src, title, link)
        }
        if (images.length >= limit) break
      }
    }
    return images.slice(0, limit)
  } catch {
    return []
  }
}

/**
 * Literal topic sources, routed by the planner's kind. These are the images
 * the maker actually asked for; archives only pad afterwards.
 */
export async function gatherDirectTopicImages(
  queries: string[],
  hints: GalleryPlanHints,
  limit: number,
): Promise<GalleryImage[]> {
  const primary = queries[0]
  if (!primary && !hints.twitterHandle && !hints.substackPublication) return []
  const jobs: Array<Promise<GalleryImage[]>> = []

  // Social primaries lead when the planner (or maker text) named them — these
  // are the subject's own media, not thematic lookalikes.
  if (hints.twitterHandle) {
    jobs.push(fromTwitterUserMedia(hints.twitterHandle, Math.ceil(limit * 0.45)))
  }
  if (hints.substackPublication) {
    jobs.push(fromSubstackPublication(hints.substackPublication, Math.ceil(limit * 0.35)))
  }

  if (hints.fandomWiki && hints.kind !== 'fine-art') {
    jobs.push(fromFandomWiki(hints.fandomWiki, queries, Math.ceil(limit * 0.5)))
  }
  switch (hints.kind) {
    case 'anime-manga':
      if (primary) {
        jobs.push(fromAniList(primary, Math.ceil(limit * 0.5)))
        jobs.push(fromSerper(primary, 14))
      }
      break
    case 'film-tv':
      if (primary) {
        jobs.push(fromTmdb(primary, Math.ceil(limit * 0.5)))
        jobs.push(fromSerper(primary, 14))
      }
      break
    case 'music':
      if (primary) {
        jobs.push(fromItunes(primary, 12))
        jobs.push(fromSerper(primary, 14))
      }
      break
    case 'games':
    case 'photo':
    case 'general':
      if (primary) {
        jobs.push(fromSerper(primary, 18))
        if (queries[1]) jobs.push(fromSerper(queries[1], 10))
      }
      break
    case 'fine-art':
      // Archives lead for art history — nothing extra here.
      break
  }

  const batches = await Promise.all(jobs)
  return interleaveBySource(batches, limit)
}

/**
 * Resolve a topic to Wikipedia pages, then pull images shown on those pages
 * (covers, cast photos, diagrams — whatever the article actually uses).
 */
export async function gatherWikipediaImages(
  queries: string[],
  opts: { limit?: number } = {},
): Promise<GalleryImage[]> {
  const limit = opts.limit ?? 24
  const cleanQueries = [...new Set(
    queries.map(query => query.trim()).filter(query => query.length >= 2),
  )].slice(0, 6)
  if (!cleanQueries.length) return []

  const pageKeys = new Set<string>()
  for (const query of cleanQueries) {
    const search = await fetchJson<{
      pages?: Array<{ key?: string; title?: string }>
    }>(
      `https://en.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=4`,
    )
    for (const page of search?.pages || []) {
      if (page.key) pageKeys.add(page.key)
    }
  }

  const images: GalleryImage[] = []
  const seen = new Set<string>()
  for (const key of [...pageKeys].slice(0, 8)) {
    if (images.length >= limit) break
    const title = key.replace(/_/g, ' ')
    const pageUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(key).replace(/%2F/g, '/')}`

    const summary = await fetchJson<{
      title?: string
      originalimage?: { source?: string }
      thumbnail?: { source?: string }
      content_urls?: { desktop?: { page?: string } }
    }>(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(key)}`)
    const lead = summary?.originalimage?.source || summary?.thumbnail?.source
    if (lead?.startsWith('http') && !seen.has(lead)) {
      seen.add(lead)
      images.push({
        title: summary?.title || title,
        description: `${summary?.title || title} · Wikipedia`,
        url: lead,
        sourcePage: summary?.content_urls?.desktop?.page || pageUrl,
        source: 'wikipedia',
      })
    }

    const media = await fetchJson<{
      items?: Array<{
        title?: string
        type?: string
        showInGallery?: boolean
        srcset?: Array<{ src?: string; scale?: string }>
      }>
    }>(`https://en.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(key)}`)

    for (const item of media?.items || []) {
      if (images.length >= limit) break
      if (item.type && item.type !== 'image') continue
      if (item.showInGallery === false) continue
      const srcs = (item.srcset || [])
        .map(entry => absoluteUrl(entry.src || ''))
        .filter(url => url.startsWith('http'))
      // Prefer the largest listed scale.
      const url = srcs[srcs.length - 1] || srcs[0]
      if (!url || seen.has(url)) continue
      // Skip tiny icons / UI chrome that Wikipedia sometimes lists.
      if (/\/commons\/thumb\/.*\/\d{1,2}px-/i.test(url)) continue
      seen.add(url)
      const fileTitle = (item.title || 'Wikipedia image').replace(/^File:/, '')
      images.push({
        title: fileTitle,
        description: `${fileTitle} · Wikipedia`,
        url,
        sourcePage: pageUrl,
        source: 'wikipedia',
      })
    }
  }
  return images.slice(0, limit)
}

function interleaveBySource(batches: GalleryImage[][], limit: number): GalleryImage[] {
  const seen = new Set<string>()
  const bySource = new Map<string, GalleryImage[]>()
  for (const batch of batches) {
    for (const image of batch) {
      if (seen.has(image.url)) continue
      seen.add(image.url)
      const list = bySource.get(image.source) || []
      list.push(image)
      bySource.set(image.source, list)
    }
  }

  const interleaved: GalleryImage[] = []
  const sources = [...bySource.keys()]
  let index = 0
  while (interleaved.length < limit) {
    let added = false
    for (const source of sources) {
      const next = bySource.get(source)?.[index]
      if (!next) continue
      interleaved.push(next)
      added = true
      if (interleaved.length >= limit) break
    }
    if (!added) break
    index += 1
  }
  return interleaved
}

/** Museum / CC archive fan-out — secondary fill, not the primary interpretation. */
async function gatherArchiveImages(queries: string[], limit: number): Promise<GalleryImage[]> {
  const cleanQueries = [...new Set(
    queries.map(query => query.trim()).filter(query => query.length >= 2),
  )].slice(0, 4)
  if (!cleanQueries.length || limit <= 0) return []

  const perQuery = Math.max(3, Math.ceil(limit / cleanQueries.length))
  const perSource = Math.max(2, Math.ceil(perQuery / 3))
  const batches = await Promise.all(cleanQueries.flatMap(query => [
    fromMet(query, perSource),
    fromCleveland(query, perSource),
    fromRijks(query, perSource),
    fromCommons(query, perSource),
    fromOpenverse(query, perSource),
  ]))
  return interleaveBySource(batches, limit)
}

/**
 * Fan out queries across literal topic sources first (kind-routed: AniList,
 * Fandom, TMDB, iTunes, Google-via-Serper, Wikipedia), then fill with
 * museum/CC archives. For fine-art topics the archives lead instead.
 */
export async function gatherGalleryImages(
  queries: string[],
  opts: {
    limit?: number
    /** Pre-fetched web / model-hunt results — shown first. */
    priority?: GalleryImage[]
    /** Planner classification; defaults to a general web topic. */
    hints?: GalleryPlanHints
  } = {},
): Promise<GalleryImage[]> {
  const limit = opts.limit ?? 48
  const hints = opts.hints ?? { kind: 'general' as const }
  const cleanQueries = [...new Set(
    queries.map(query => query.trim()).filter(query => query.length >= 2),
  )].slice(0, 8)
  if (!cleanQueries.length && !opts.priority?.length) return []

  const seen = new Set<string>()
  const collected: GalleryImage[] = []
  const take = (images: GalleryImage[], max = limit) => {
    for (const image of images) {
      if (collected.length >= max) return
      const key = galleryImageDedupeKey(image)
      if (seen.has(key)) continue
      seen.add(key)
      collected.push(image)
    }
  }

  take(opts.priority || [])
  if (collected.length >= limit) return collected

  if (hints.kind === 'fine-art') {
    // Art-history asks are the one case where museum archives ARE the subject.
    take(await gatherArchiveImages(cleanQueries, limit))
    take(await gatherWikipediaImages(cleanQueries, { limit: 12 }))
    return collected.slice(0, limit)
  }

  // Direct topic sources + Wikipedia run in parallel; both are on-subject.
  const [direct, wiki] = await Promise.all([
    gatherDirectTopicImages(cleanQueries, hints, limit),
    gatherWikipediaImages(cleanQueries, { limit: Math.max(8, Math.ceil(limit * 0.3)) }),
  ])
  take(direct)
  take(wiki)

  // CSE only exists when its keys work — harmless no-op otherwise.
  if (collected.length < limit) {
    take(await gatherGoogleCseImages(cleanQueries, { limit: limit - collected.length }))
  }

  if (collected.length < limit) {
    take(await gatherArchiveImages(cleanQueries, limit - collected.length + 8))
  }
  return collected.slice(0, limit)
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const SOURCE_LABELS: Record<string, string> = {
  met: 'The Met',
  artic: 'Art Institute of Chicago',
  cleveland: 'Cleveland Museum of Art',
  rijks: 'Rijksmuseum',
  commons: 'Wikimedia Commons',
  openverse: 'Openverse',
  wikipedia: 'Wikipedia',
  google: 'Google Images',
  serper: 'Google Images',
  anilist: 'AniList',
  fandom: 'Fandom',
  itunes: 'Apple Music',
  tmdb: 'TMDB',
  twitter: 'X / Twitter',
  substack: 'Substack',
  web: 'the web',
  upload: 'your uploads',
}

function gallerySourceSummary(images: GalleryImage[]) {
  const counts = new Map<string, number>()
  for (const image of images) {
    counts.set(image.source, (counts.get(image.source) || 0) + 1)
  }
  const labels = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([source]) => SOURCE_LABELS[source] || source)
  if (!labels.length) return `${images.length} images`
  if (labels.length === 1) return `${images.length} images from ${labels[0]}`
  if (labels.length === 2) return `${images.length} images from ${labels[0]} and ${labels[1]}`
  return `${images.length} images from ${labels.slice(0, -1).join(', ')}, and ${labels[labels.length - 1]}`
}

function ensureImageId(image: GalleryImage, fallback: string) {
  return image.id || fallback
}

function galleryTilesHtml(images: GalleryImage[], eagerCount: number, idPrefix: string) {
  return images.map((image, index) => {
    const desc = image.description || image.title
    const id = ensureImageId(image, `${idPrefix}-${index}`)
    return `
    <a class="tile" id="${escapeHtml(id)}" href="${escapeHtml(image.sourcePage)}" target="_blank" rel="noopener noreferrer">
      <img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.title)}" loading="${index < eagerCount ? 'eager' : 'lazy'}" />
      <span class="hover"><em>${escapeHtml(desc)}</em></span>
    </a>`
  }).join('\n')
}

/** Collapse a page into featured-first order for previews / counts. */
function pageImages(page: GalleryCuratedPage): GalleryImage[] {
  return [...page.featured, ...page.supplementary]
}

function normalizeFormTag(raw: string) {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 48)
}

/** Every distinct Form tag across the web with how many images carry it. */
export function collectGalleryFormTags(
  pages: Array<{ page: GalleryCuratedPage }>,
): Array<{ tag: string; count: number }> {
  const counts = new Map<string, Set<string>>()
  for (const { page } of pages) {
    for (const image of pageImages(page)) {
      for (const raw of image.forms || []) {
        const tag = normalizeFormTag(raw)
        if (tag.length < 3) continue
        const urls = counts.get(tag) || new Set<string>()
        urls.add(image.url)
        counts.set(tag, urls)
      }
    }
  }
  return [...counts.entries()]
    .map(([tag, urls]) => ({ tag, count: urls.size }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

/** A named cluster of raw Form tags — usually produced by a consolidation pass. */
export type GalleryFormCluster = {
  /** Theme name, short and visual, e.g. "the void stare". */
  name: string
  /** Raw tags absorbed into this theme. */
  tags: string[]
}

/**
 * Cluster vision Form tags into theme pages — the Form twin of Keyword
 * concepts. Raw tags are free-form ("tight face crop" vs "tight smiling
 * close-up"), so exact matching alone starves every theme; pass `clusters`
 * from the consolidation pass to group near-synonyms under one name.
 */
export function buildGalleryFormThemes(
  pages: Array<{ page: GalleryCuratedPage }>,
  opts: {
    minImages?: number
    maxForms?: number
    clusters?: GalleryFormCluster[]
  } = {},
): GalleryFormTheme[] {
  const minImages = opts.minImages ?? 5
  const maxForms = opts.maxForms ?? 4

  // Raw tag → theme name. Without clusters every tag is its own theme.
  const themeOf = new Map<string, string>()
  for (const cluster of opts.clusters || []) {
    const name = normalizeFormTag(cluster.name)
    if (name.length < 3) continue
    for (const tag of cluster.tags) {
      const normalized = normalizeFormTag(tag)
      if (normalized.length >= 3 && !themeOf.has(normalized)) themeOf.set(normalized, name)
    }
  }

  const byTheme = new Map<string, GalleryImage[]>()
  for (const { page } of pages) {
    for (const image of pageImages(page)) {
      const themes = new Set<string>()
      for (const raw of image.forms || []) {
        const tag = normalizeFormTag(raw)
        if (tag.length < 3) continue
        themes.add(opts.clusters ? themeOf.get(tag) || '' : tag)
      }
      themes.delete('')
      for (const theme of themes) {
        const list = byTheme.get(theme) || []
        if (list.some(item => item.url === image.url)) continue
        list.push(image)
        byTheme.set(theme, list)
      }
    }
  }
  return [...byTheme.entries()]
    .map(([form, images]) => ({ form, images }))
    .filter(entry => entry.images.length >= minImages)
    .sort((a, b) => b.images.length - a.images.length || a.form.localeCompare(b.form))
    .slice(0, maxForms)
    .map((entry, index) => {
      // Form pages are already a curated slice — lead with the full set as
      // featured so the destination feels like a real gallery, not a dump.
      const featured = entry.images.slice(0, 24).map((image, imageIndex) => ({
        ...image,
        id: image.id || `f${index + 1}-${imageIndex}`,
      }))
      const supplementary = entry.images.slice(24).map((image, imageIndex) => ({
        ...image,
        id: image.id || `f${index + 1}-s-${imageIndex}`,
      }))
      return {
        name: entry.form,
        edge: 'shares this look',
        page: { thesis: '', featured, supplementary },
      }
    })
}

function galleryPageBodyHtml(opts: {
  page: GalleryCuratedPage
  idPrefix: string
  eagerFeatured: number
}) {
  const images = [...opts.page.featured, ...opts.page.supplementary]
  if (!images.length) return ''
  return `<main class="masonry">
${galleryTilesHtml(images, opts.eagerFeatured, opts.idPrefix)}
    </main>`
}

/** Shared dark masonry stylesheet for the single gallery and the gallery-web. */
const GALLERY_BASE_CSS = `
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      background: #121212;
      color: #f2efe8;
      font: 13px/1.4 "PP Neue Montreal", system-ui, sans-serif;
    }
    .wrap {
      box-sizing: border-box;
      width: 100%;
      max-width: none;
      margin: 0 auto;
      padding: 48px clamp(16px, 3vw, 48px) 340px;
    }
    header {
      max-width: none;
      margin: 0 0 48px;
      padding-top: 0;
    }
    /* Display title measure — full lockup chrome also lives in gallery.shell.html. */
    header h1 {
      max-width: 18ch;
      margin: 0 0 16px;
      font-size: clamp(34px, 6vw, 64px);
      font-weight: 650;
      letter-spacing: -0.04em;
      line-height: 1.02;
      text-wrap: balance;
    }
    header .eyebrow,
    header .edge-line {
      margin: 0 0 16px;
      max-width: 52em;
      color: rgba(240, 240, 240, 0.5);
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    header .crumb {
      margin: 0 0 14px;
      font-size: 12px;
    }
    header .crumb a {
      color: rgba(242, 239, 232, 0.55);
      text-decoration: none;
    }
    header .crumb a:hover { color: #f2efe8; }
    header .thesis {
      margin: 0;
      max-width: 36ch;
      color: rgba(240, 240, 240, 0.72);
      font-size: 17px;
      font-weight: 400;
      line-height: 1.45;
      letter-spacing: -0.01em;
    }
    /* Default grid = fixed-height / variable-width (editable design).
       masonry column mode overrides these in galleryLayoutCss. */
    .masonry {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: flex-start;
      gap: 3px;
      width: 100%;
      margin-top: 32px;
    }
    .related-group > p {
      color: rgba(242, 239, 232, 0.45);
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .related-stack {
      margin-bottom: 44px;
      padding-bottom: 22px;
      border-bottom: 1px solid rgba(242, 239, 232, 0.08);
      display: flex;
      flex-direction: column;
      gap: 28px;
    }
    .related-group .web {
      margin-top: 12px;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
      gap: 3px;
    }
    .tile {
      position: relative;
      display: flex;
      width: fit-content;
      max-width: 100%;
      height: 300px;
      margin: 0;
      padding: 26px;
      overflow: hidden;
      align-items: center;
      justify-content: center;
      border-radius: 16px;
      background: #222222;
      color: inherit;
      text-decoration: none;
    }
    .tile img {
      display: block;
      width: auto;
      max-width: calc(100vw - 128px);
      height: 220px;
      max-height: 220px;
      object-fit: contain;
      border-radius: 0;
      background: #1a1a1a;
    }
    .hover {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: flex-end;
      padding: 10px 10px 9px;
      background: linear-gradient(180deg, transparent 35%, rgba(0, 0, 0, 0.78) 100%);
      opacity: 0;
      transition: opacity 140ms ease;
      pointer-events: none;
    }
    .tile:hover .hover,
    .tile:focus-visible .hover { opacity: 1; }
    .hover em {
      display: -webkit-box;
      overflow: hidden;
      color: rgba(255, 248, 240, 0.94);
      font: 600 11px/1.3 "PP Neue Montreal", system-ui, sans-serif;
      font-style: normal;
      letter-spacing: 0.01em;
      -webkit-line-clamp: 4;
      -webkit-box-orient: vertical;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55);
    }
    html, body {
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.16) transparent;
    }
    html::-webkit-scrollbar,
    body::-webkit-scrollbar { width: 5px; height: 5px; }
    html::-webkit-scrollbar-track,
    body::-webkit-scrollbar-track { background: transparent; }
    html::-webkit-scrollbar-thumb,
    body::-webkit-scrollbar-thumb {
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
    }
    html::-webkit-scrollbar-thumb:hover,
    body::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.28); }`

/**
 * Deterministic masonry export — no model layout guesswork.
 * Featured (vision-curated) images lead directly into supplementary images
 * in one full-width responsive masonry with generous Pinterest-like columns.
 */
export function buildGalleryHtml(opts: {
  title: string
  prompt: string
  seeds?: GalleryImage[]
  gathered?: GalleryImage[]
  /** Preferred: a vision-curated page. Falls back to seeds+gathered. */
  page?: GalleryCuratedPage
  layout?: GalleryLayoutSpec
}): string {
  const page = opts.page || {
    thesis: '',
    featured: [...(opts.seeds || []), ...(opts.gathered || [])],
    supplementary: [],
  }
  const images = pageImages(page)
  const title = opts.title.trim() || 'Moodboard'
  const summary = gallerySourceSummary(images)
  const layout = normalizeGalleryLayoutSpec(opts.layout)

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>${GALLERY_BASE_CSS}
${galleryLayoutCss(layout)}
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <p class="eyebrow">${escapeHtml(summary)}</p>
      <h1>${escapeHtml(title)}</h1>
      ${page.thesis ? `<p class="thesis">${escapeHtml(page.thesis)}</p>` : ''}
    </header>
${galleryPageBodyHtml({
    page,
    idPrefix: 'hub',
    eagerFeatured: 8,
  })}
  </div>
</body>
</html>`
}

/** One linked page of a gallery-web, reachable from the hub via a labeled edge. */
export type GalleryWebConcept = {
  /** Concept name, e.g. "Ryomen Sukuna" or "Katsushika Hokusai". */
  name: string
  /** The relationship from the hub subject to this concept, lowercase, e.g. "the mythological source". */
  edge: string
  /** Raw gathered images — used when `page` is absent. */
  images?: GalleryImage[]
  /** Vision-curated page; preferred over `images`. */
  page?: GalleryCuratedPage
}

const GALLERY_WEB_CSS = `
    .page[hidden] { display: none; }
    .crumb a {
      color: rgba(242, 239, 232, 0.55);
      font-size: 12px;
      text-decoration: none;
    }
    .crumb a:hover { color: rgba(242, 239, 232, 0.9); }
    .crumb { margin-bottom: 14px; }
    .edge-line {
      color: rgba(242, 239, 232, 0.5);
      font-size: 12px;
      font-style: italic;
      margin-bottom: 3px;
    }
    .web {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
      gap: 3px;
      margin-top: 12px;
    }
    .node {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      width: 100%;
      min-width: 0;
      padding: 12px;
      border: 0;
      border-radius: 16px;
      background: #222222;
      color: inherit;
      text-decoration: none;
      transition: background 140ms ease;
    }
    .node:hover,
    .node:focus-visible {
      background: #212121;
      color: #fff;
    }
    .node strong {
      display: block;
      margin-top: 8px;
      font-size: 14px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    .node .meta {
      display: block;
      margin-top: 2px;
      color: rgba(242, 239, 232, 0.45);
      font-size: 11px;
    }
    .node .meta em { font-style: italic; }
    .node .strip {
      display: flex;
      align-items: flex-end;
      gap: 5px;
      min-height: 72px;
      width: 100%;
      margin-top: 0;
      overflow-x: auto;
      overflow-y: hidden;
      scrollbar-width: none;
    }
    .node .strip::-webkit-scrollbar { display: none; }
    .node .strip img {
      display: block;
      flex: 0 0 auto;
      width: auto;
      height: auto;
      max-height: 72px;
      border-radius: 0;
      background: #1a1a1a;
    }
    .node .strip .sand-media-fallback { display: none !important; }
    .related-stack { margin-bottom: 44px; }
    @media (max-width: 620px) {
      .node .strip,
      .node .strip img { max-height: 64px; }
      .node .strip { min-height: 64px; }
    }`

function galleryLayoutCss(layout: GalleryLayoutSpec) {
  const maxWidth = layout.maxWidth === 'full' ? 'none' : `${layout.maxWidth}px`
  // Match Sand chat / object card charcoal — pure black vanishes on #121212.
  const tileBackground = layout.tileSurface === 'transparent'
    ? 'transparent'
    : layout.tileSurface === 'subtle'
      ? 'rgba(255,255,255,.045)'
      : '#222222'
  const tileHover = layout.tileSurface === 'transparent'
    ? 'transparent'
    : layout.tileSurface === 'subtle'
      ? 'rgba(255,255,255,.08)'
      : '#212121'
  const relationColumns = layout.relationLayout === 'rows'
    ? '1fr'
    : `repeat(auto-fill, minmax(${layout.relationMinWidth}px, 1fr))`
  const card = layout.cardSurface === 'bare'
    ? 'padding:12px 0;border:0;border-top:1px solid rgba(242,239,232,.1);border-radius:0;background:transparent;'
    : `padding:12px;border:0;border-radius:${layout.imageRadius}px;background:${tileBackground};`
  const gridCss = layout.gridStyle === 'masonry'
    ? `
    .masonry {
      display: block;
      column-count: auto;
      column-width: ${layout.columnWidth}px;
      column-gap: ${layout.columnGap}px;
    }
    .tile {
      display: block;
      width: 100%;
      height: auto;
      margin: 0 0 ${layout.columnGap}px;
      padding: 0;
      overflow: hidden;
      border-radius: ${layout.imageRadius}px;
      background: ${tileBackground};
    }
    .tile:hover { background: ${tileHover}; }
    .tile img {
      width: 100%;
      max-width: none;
      height: auto;
      max-height: none;
      object-fit: unset;
    }`
    : `
    .masonry {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: flex-start;
      gap: ${layout.columnGap}px;
    }
    .tile {
      display: flex;
      width: fit-content;
      max-width: 100%;
      height: ${layout.tileHeight}px;
      margin: 0;
      padding: ${layout.tilePadding}px;
      overflow: hidden;
      align-items: center;
      justify-content: center;
      background: ${tileBackground};
      border-radius: ${layout.imageRadius}px;
    }
    .tile:hover { background: ${tileHover}; }
    .tile img {
      width: auto;
      max-width: calc(100vw - ${(layout.sidePadding + layout.tilePadding) * 2}px);
      height: ${layout.imageHeight}px;
      max-height: ${layout.imageHeight}px;
      object-fit: contain;
      border-radius: 0;
    }`
  return `
    .wrap {
      max-width: ${maxWidth};
      padding: ${layout.topPadding}px ${layout.sidePadding}px ${layout.bottomSpace}px;
    }
    /* headerWidth is intentionally unused — models often confuse the title's
       18ch measure with the whole lockup and crush the header to ~280px. */
    ${gridCss}
    .related-group .web {
      grid-template-columns: ${relationColumns};
      gap: ${layout.relationGap}px;
    }
    .node { ${card} }
    .node:hover { background: ${layout.cardSurface === 'bare' ? 'transparent' : tileHover}; }
    .node .strip { min-height: ${layout.previewHeight}px; }
    .node .strip img {
      max-height: ${layout.previewHeight}px;
      border-radius: ${layout.gridStyle === 'fixed-height' ? 0 : Math.min(layout.imageRadius, 12)}px;
    }`
}

function conceptPage(concept: GalleryWebConcept): GalleryCuratedPage {
  if (concept.page) return concept.page
  return { thesis: '', featured: concept.images || [], supplementary: [] }
}

/** One preview card — shared by Keyword topics and Form themes. */
function galleryWebNodeHtml(opts: {
  pageKey: string
  edge: string
  name: string
  images: GalleryImage[]
  layout: GalleryLayoutSpec
}) {
  const strip = opts.images.slice(0, opts.layout.previewCount).map(image =>
    `<img src="${escapeHtml(image.url)}" alt="" loading="lazy" />`,
  ).join('')
  const copy = `<strong>${escapeHtml(opts.name)}</strong>
        <span class="meta"><em>${escapeHtml(opts.edge)}</em> · ${opts.images.length} images</span>`
  return `
      <a class="node" href="#/${opts.pageKey}">
        ${opts.layout.titlePosition === 'above' ? copy : ''}
        <span class="strip">${strip}</span>
        ${opts.layout.titlePosition === 'below' ? copy : ''}
      </a>`
}

/** Above-main similarity stack: Keyword cards then Form cards. */
function galleryRelatedStackHtml(opts: {
  keywordNodes: string
  formNodes: string
  layout: GalleryLayoutSpec
}) {
  const keyword = opts.keywordNodes.trim()
  const form = opts.formNodes.trim()
  if (!keyword && !form) return ''
  const keywordBlock = keyword
    ? `<div class="related-group" aria-label="${escapeHtml(opts.layout.keywordLabel)}">
      <p>${escapeHtml(opts.layout.keywordLabel)}</p>
      <nav class="web">
${keyword}
      </nav>
    </div>`
    : ''
  const formBlock = form
    ? `<div class="related-group" aria-label="${escapeHtml(opts.layout.formLabel)}">
      <p>${escapeHtml(opts.layout.formLabel)}</p>
      <nav class="web">
${form}
      </nav>
    </div>`
    : ''
  return `
    <aside class="related-stack">
${keywordBlock}
${formBlock}
    </aside>`
}

/**
 * Gallery-web export: hub + Keyword concept pages + Form theme pages.
 * Two organizations, one card UI. Similar Keyword and Similar Form preview
 * cards lead; the complete image collection follows as one masonry.
 * Hash navigation: #/, #/c1…, #/f1…
 */
export function buildGalleryWebHtml(opts: {
  title: string
  prompt: string
  /** Preferred curated hub. */
  hubPage?: GalleryCuratedPage
  /** Legacy flat hub inputs when `hubPage` is absent. */
  seeds?: GalleryImage[]
  hub?: GalleryImage[]
  concepts?: GalleryWebConcept[]
  formThemes?: GalleryFormTheme[]
  layout?: GalleryLayoutSpec
}): string {
  const title = opts.title.trim() || 'Moodboard'
  const layout = normalizeGalleryLayoutSpec(opts.layout)
  const hubPage = opts.hubPage || {
    thesis: '',
    featured: [...(opts.seeds || []), ...(opts.hub || [])],
    supplementary: [],
  }
  const concepts = (opts.concepts || [])
    .map(concept => ({ ...concept, page: conceptPage(concept) }))
    .filter(concept => pageImages(concept.page).length > 0)
  const formThemes = (opts.formThemes || []).filter(
    theme => pageImages(theme.page).length > 0,
  )
  const allImages = [
    ...pageImages(hubPage),
    ...concepts.flatMap(concept => pageImages(concept.page)),
  ]
  // Form theme images are re-projections of the same pool — don't double-count.
  const pageCount = 1 + concepts.length + formThemes.length
  const conceptKey = (index: number) => `c${index + 1}`
  const formKey = (index: number) => `f${index + 1}`
  const hubPreview = pageImages(hubPage)

  const keywordNodesFor = (excludeIndex: number | null) => {
    const nodes: string[] = []
    if (excludeIndex !== null) {
      nodes.push(galleryWebNodeHtml({
        pageKey: '',
        edge: 'where this web starts',
        name: title,
        images: hubPreview,
        layout,
      }))
    }
    concepts.forEach((concept, index) => {
      if (excludeIndex === index) return
      nodes.push(galleryWebNodeHtml({
        pageKey: conceptKey(index),
        edge: concept.edge,
        name: concept.name,
        images: pageImages(concept.page),
        layout,
      }))
    })
    return nodes.join('\n')
  }
  const formNodesFor = (excludeIndex: number | null) => formThemes
    .map((theme, index) => {
      if (excludeIndex === index) return ''
      return galleryWebNodeHtml({
        pageKey: formKey(index),
        edge: theme.edge,
        name: theme.name,
        images: pageImages(theme.page),
        layout,
      })
    })
    .filter(Boolean)
    .join('\n')

  const hubSection = `
  <section class="page" data-page="hub">
    <header>
      <p class="eyebrow">A web of ${pageCount} linked galleries · ${escapeHtml(gallerySourceSummary(allImages))}</p>
      <h1>${escapeHtml(title)}</h1>
      ${hubPage.thesis ? `<p class="thesis">${escapeHtml(hubPage.thesis)}</p>` : ''}
    </header>
${galleryRelatedStackHtml({
    keywordNodes: keywordNodesFor(null),
    formNodes: formNodesFor(null),
    layout,
  })}
${galleryPageBodyHtml({
    page: hubPage,
    idPrefix: 'hub',
    eagerFeatured: 8,
  })}
  </section>`

  const conceptSections = concepts.map((concept, index) => {
    const page = concept.page
    const images = pageImages(page)
    return `
  <section class="page" data-page="${conceptKey(index)}" hidden>
    <header>
      <nav class="crumb"><a href="#/">\u2190 ${escapeHtml(title)}</a></nav>
      <p class="eyebrow">${escapeHtml(concept.edge)} · ${escapeHtml(gallerySourceSummary(images))}</p>
      <h1>${escapeHtml(concept.name)}</h1>
      ${page.thesis ? `<p class="thesis">${escapeHtml(page.thesis)}</p>` : ''}
    </header>
${galleryRelatedStackHtml({
      keywordNodes: keywordNodesFor(index),
      formNodes: formNodesFor(null),
      layout,
    })}
${galleryPageBodyHtml({
      page,
      idPrefix: conceptKey(index),
      eagerFeatured: 0,
    })}
  </section>`
  }).join('\n')

  const formSections = formThemes.map((theme, index) => {
    const page = theme.page
    const images = pageImages(page)
    return `
  <section class="page" data-page="${formKey(index)}" hidden>
    <header>
      <nav class="crumb"><a href="#/">\u2190 ${escapeHtml(title)}</a></nav>
      <p class="eyebrow">${escapeHtml(theme.edge)} · ${escapeHtml(gallerySourceSummary(images))}</p>
      <h1>${escapeHtml(theme.name)}</h1>
    </header>
${galleryRelatedStackHtml({
      keywordNodes: keywordNodesFor(null),
      formNodes: formNodesFor(index),
      layout,
    })}
${galleryPageBodyHtml({
      page,
      idPrefix: formKey(index),
      eagerFeatured: 0,
    })}
  </section>`
  }).join('\n')

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>${GALLERY_BASE_CSS}
${GALLERY_WEB_CSS}
${galleryLayoutCss(layout)}
  </style>
</head>
<body>
  <div class="wrap">
${hubSection}
${conceptSections}
${formSections}
  </div>
  <script>
    (function () {
      var pages = document.querySelectorAll('.page');
      function route() {
        var key = location.hash.replace(/^#\\/?/, '') || 'hub';
        var found = false;
        for (var i = 0; i < pages.length; i++) {
          var match = pages[i].getAttribute('data-page') === key;
          pages[i].hidden = !match;
          if (match) found = true;
        }
        if (!found) {
          for (var j = 0; j < pages.length; j++) pages[j].hidden = j !== 0;
        }
        window.scrollTo(0, 0);
      }
      window.addEventListener('hashchange', route);
      route();
      function dropBroken(img) {
        if (!img) return;
        var tile = img.closest && img.closest('a.tile');
        if (tile) { tile.remove(); return; }
        img.remove();
      }
      document.querySelectorAll('a.tile img, .node .strip img').forEach(function (img) {
        img.addEventListener('error', function () { dropBroken(img); }, { once: true });
        if (img.complete && img.naturalWidth === 0) dropBroken(img);
      });
    })();
  </script>
</body>
</html>`
}

function unescapeHtml(value: string) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

function extractTilesFromHtml(chunk: string): GalleryImage[] {
  const images: GalleryImage[] = []
  const tileRe = /<a\b[^>]*\bclass=["'][^"']*\btile\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi
  for (const match of chunk.matchAll(tileRe)) {
    const tile = match[0]
    const href = tile.match(/\bhref=["']([^"']+)["']/i)?.[1]
    const img = tile.match(/<img\b[^>]*>/i)?.[0] || ''
    const src = img.match(/\bsrc=["']([^"']+)["']/i)?.[1]
    const alt = img.match(/\balt=["']([^"']*)["']/i)?.[1] || ''
    const id = tile.match(/\bid=["']([^"']+)["']/i)?.[1]
    if (!src) continue
    const url = unescapeHtml(src)
    const title = unescapeHtml(alt) || 'Image'
    images.push({
      id: id ? unescapeHtml(id) : undefined,
      title,
      description: title,
      url,
      sourcePage: href ? unescapeHtml(href) : url,
      source: 'reused',
    })
  }
  return dedupeGalleryImages(images)
}

function extractSectionAttr(attrs: string, name: string) {
  return attrs.match(new RegExp(`\\b${name}=["']([^"']+)["']`, 'i'))?.[1] || ''
}

/**
 * Recover a prior gallery document's pages/images so a Prompt Test can restyle
 * without re-gathering (and timing out) on a small presentation edit.
 */
export function extractGalleryDocumentFromHtml(html: string): {
  title: string
  hubPage: GalleryCuratedPage
  concepts: GalleryWebConcept[]
  formThemes: GalleryFormTheme[]
} | null {
  if (!html || !/\bclass=["'][^"']*\btile\b/i.test(html)) return null

  const sectionRe = /<section\b([^>]*)>([\s\S]*?)<\/section>/gi
  const sections = [...html.matchAll(sectionRe)]
  const concepts: GalleryWebConcept[] = []
  const formThemes: GalleryFormTheme[] = []
  let hubPage: GalleryCuratedPage | null = null
  let title = ''

  const readPage = (chunk: string): GalleryCuratedPage => {
    const thesis = chunk.match(/<p\b[^>]*\bclass=["'][^"']*\bthesis\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i)?.[1]
    const featured = extractTilesFromHtml(chunk)
    return {
      thesis: thesis ? unescapeHtml(thesis.replace(/<[^>]+>/g, '')).trim() : '',
      featured,
      supplementary: [],
    }
  }

  if (sections.length) {
    for (const match of sections) {
      const attrs = match[1] || ''
      const body = match[2] || ''
      const pageKey = extractSectionAttr(attrs, 'data-page')
      const pageTitle = body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]
        ?.replace(/<[^>]+>/g, '')
        .trim()
      const edge = body.match(/<p\b[^>]*\bclass=["'][^"']*\beyebrow\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i)?.[1]
        ?.replace(/<[^>]+>/g, '')
        .split('·')[0]
        ?.trim()
      const page = readPage(body)
      if (!page.featured.length) continue
      if (!pageKey || pageKey === 'hub') {
        hubPage = page
        if (pageTitle) title = unescapeHtml(pageTitle)
        continue
      }
      if (/^c\d+$/i.test(pageKey)) {
        concepts.push({
          name: pageTitle ? unescapeHtml(pageTitle) : pageKey,
          edge: edge ? unescapeHtml(edge) : 'related',
          page,
        })
        continue
      }
      if (/^f\d+$/i.test(pageKey)) {
        formThemes.push({
          name: pageTitle ? unescapeHtml(pageTitle) : pageKey,
          edge: edge ? unescapeHtml(edge) : 'shares this look',
          page,
        })
      }
    }
  } else {
    hubPage = readPage(html)
    const pageTitle = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]
      ?.replace(/<[^>]+>/g, '')
      .trim()
    if (pageTitle) title = unescapeHtml(pageTitle)
  }

  if (!hubPage?.featured.length) return null
  return {
    title: title || 'Moodboard',
    hubPage,
    concepts,
    formThemes,
  }
}
