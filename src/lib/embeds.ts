/**
 * Embed resolution for artifact documents.
 *
 * Generated documents mark links with `<div data-embed="URL"></div>`.
 * Server-side we replace those placeholders with rich embeds:
 * - Iframely (when IFRAMELY_API_KEY is set): any provider they support,
 *   requested in iframe-only mode so no third-party scripts are needed.
 * - Native fallback (no key required): Vimeo, SoundCloud, and other
 *   player hosts via their public embed iframe URLs.
 * - Spotify / YouTube: custom Sand Deck chrome (hidden provider iframe).
 */

import { buildSandDeck, isDeckUrl } from './sandDeck'

/** Origins that artifact CSP must allow in frame-src for embeds to work. */
export const EMBED_FRAME_ORIGINS = [
  'https://cdn.iframe.ly',
  'https://cdn.iframely.com',
  'https://iframe.ly',
  'https://if-cdn.com',
  'https://iframely.net',
  'https://www.youtube-nocookie.com',
  'https://www.youtube.com',
  'https://open.spotify.com',
  'https://player.vimeo.com',
  'https://platform.twitter.com',
  'https://w.soundcloud.com',
]

/**
 * Only media platforms produce embeds worth the vertical space.
 * Everything else (Amazon pages, blogs, docs) renders as a blank or
 * near-blank card — those URLs stay plain links instead.
 */
const EMBEDDABLE_HOSTS = new Set([
  'youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be',
  'vimeo.com', 'dailymotion.com', 'streamable.com', 'twitch.tv',
  'open.spotify.com', 'soundcloud.com', 'mixcloud.com',
  'music.apple.com', 'podcasts.apple.com',
  'twitter.com', 'x.com', 'mobile.twitter.com',
  'instagram.com', 'tiktok.com', 'tumblr.com',
  'giphy.com', 'archive.org',
])

/**
 * True players that still work inside Sand's opaque-origin artifact sandbox.
 * Social "embeds" (X / Instagram / TikTok) almost always paint blank there —
 * prefer the OG preview card we already unfurled and mirrored.
 */
const PLAYER_EMBED_HOSTS = new Set([
  'youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be',
  'vimeo.com', 'dailymotion.com', 'streamable.com', 'twitch.tv',
  'open.spotify.com', 'soundcloud.com', 'mixcloud.com',
  'music.apple.com', 'podcasts.apple.com',
  'giphy.com', 'archive.org',
])

/** Provider tweet/post iframes blank inside our sandbox; use preview cards. */
const SOCIAL_PREVIEW_HOSTS = new Set([
  'twitter.com', 'x.com', 'mobile.twitter.com',
  'instagram.com', 'tiktok.com',
])

const SHORTENER_HOSTS = new Set([
  't.co', 'bit.ly', 'bitly.com', 'j.mp', 'tinyurl.com', 'ow.ly', 'buff.ly',
  'lnkd.in', 'db.tt', 'rb.gy', 'cutt.ly', 'is.gd', 'v.gd',
])

function hostOf(rawUrl: string) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function isEmbeddableHost(rawUrl: string) {
  try {
    const host = hostOf(rawUrl)
    if (EMBEDDABLE_HOSTS.has(host)) return true
    // Subdomain platforms: *.bandcamp.com, *.tumblr.com
    return /(^|\.)bandcamp\.com$|(^|\.)tumblr\.com$/.test(host)
  } catch {
    return false
  }
}

function isPlayerEmbedHost(rawUrl: string) {
  const host = hostOf(rawUrl)
  if (PLAYER_EMBED_HOSTS.has(host)) return true
  return /(^|\.)bandcamp\.com$/.test(host)
}

function isSocialPreviewHost(rawUrl: string) {
  return SOCIAL_PREVIEW_HOSTS.has(hostOf(rawUrl))
}

function isShortenerHost(rawUrl: string) {
  return SHORTENER_HOSTS.has(hostOf(rawUrl))
}

type CacheEntry = { html: string | null; expires: number }
const embedCache = new Map<string, CacheEntry>()
const HIT_TTL_MS = 60 * 60 * 1000
const MISS_TTL_MS = 10 * 60 * 1000

function frame(src: string, height: number, title: string) {
  return `<iframe src="${src}" title="${title.replace(/"/g, '&quot;')}" loading="lazy" style="width:100%;height:${height}px;border:0;border-radius:8px;display:block;background:#000" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe>`
}

function nativeEmbed(rawUrl: string): string | null {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  const host = url.hostname.replace(/^www\./, '')

  // YouTube
  if (host === 'youtu.be') {
    const id = url.pathname.slice(1).split('/')[0]
    if (id) return frame(`https://www.youtube-nocookie.com/embed/${id}`, 315, 'YouTube video')
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    const watchId = url.searchParams.get('v')
    const shortsMatch = url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/)
    const id = watchId || shortsMatch?.[1]
    if (id) return frame(`https://www.youtube-nocookie.com/embed/${id}`, 315, 'YouTube video')
  }

  // Spotify
  if (host === 'open.spotify.com') {
    const match = url.pathname.match(/^\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/)
    if (match) {
      const [, type, id] = match
      const height = type === 'track' ? 152 : type === 'episode' ? 232 : 352
      return frame(`https://open.spotify.com/embed/${type}/${id}?theme=0`, height, `Spotify ${type}`)
    }
  }

  // Vimeo
  if (host === 'vimeo.com') {
    const match = url.pathname.match(/^\/(\d+)/)
    if (match) return frame(`https://player.vimeo.com/video/${match[1]}`, 315, 'Vimeo video')
  }

  // Twitter / X
  if (host === 'twitter.com' || host === 'x.com' || host === 'mobile.twitter.com') {
    const match = url.pathname.match(/^\/[^/]+\/status(?:es)?\/(\d+)/)
    if (match) {
      return frame(`https://platform.twitter.com/embed/Tweet.html?id=${match[1]}&theme=dark&dnt=true`, 420, 'Post on X')
    }
  }

  // SoundCloud
  if (host === 'soundcloud.com' && url.pathname.split('/').filter(Boolean).length >= 2) {
    return frame(`https://w.soundcloud.com/player/?url=${encodeURIComponent(rawUrl)}&color=%23555555&inverse=true`, 166, 'SoundCloud audio')
  }

  return null
}

async function iframelyEmbed(url: string): Promise<string | null> {
  const key = process.env.IFRAMELY_API_KEY
  if (!key) return null
  try {
    const api = `https://iframe.ly/api/iframely?url=${encodeURIComponent(url)}&key=${key}&iframe=1&omit_script=1&theme=dark`
    const response = await fetch(api, { signal: AbortSignal.timeout(6000) })
    if (!response.ok) return null
    const data = await response.json()
    return typeof data.html === 'string' && data.html.trim() ? data.html : null
  } catch {
    return null
  }
}

export type SitePreview = {
  title: string | null
  description: string | null
  image: string | null
  host?: string
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const CHALLENGE_BODY_RE =
  /vercel security checkpoint|just a moment\.\.\.|attention required|cf-browser-verification|captcha|enable javascript and cookies/i

/** True when a fetch hit a bot wall instead of real page HTML. */
export function isBotChallengeResponse(response: Response, body = ''): boolean {
  if (response.status === 401 || response.status === 403 || response.status === 429) return true
  const vercel = (response.headers.get('x-vercel-mitigated') || '').toLowerCase()
  if (vercel.includes('challenge')) return true
  const cf = (response.headers.get('cf-mitigated') || '').toLowerCase()
  if (cf.includes('challenge')) return true
  return Boolean(body && CHALLENGE_BODY_RE.test(body))
}

function previewHasSignal(preview: SitePreview | null | undefined): preview is SitePreview {
  return Boolean(preview && (preview.image || preview.title))
}

export type IframelyMedia = {
  title: string | null
  description: string | null
  images: string[]
  /** Instagram t51.2885-19 profile pic, even when it is under 240px. */
  avatar: string | null
  author: string | null
  username: string | null
  authorUrl: string | null
}

function hrefsFromIframelyLinks(links: unknown, keys: string[]): string[] {
  if (!links || typeof links !== 'object') return []
  const bag = links as Record<string, unknown>
  const scored: { href: string; width: number; durable: boolean; instagramPhoto: boolean }[] = []
  const seen = new Set<string>()
  for (const key of keys) {
    const list = bag[key]
    if (!Array.isArray(list)) continue
    for (const item of list) {
      if (!item || typeof item !== 'object') continue
      const rec = item as {
        href?: unknown
        type?: unknown
        rel?: unknown
        media?: { width?: unknown }
      }
      const href = typeof rec.href === 'string' ? rec.href : ''
      if (!/^https?:\/\//i.test(href)) continue
      const type = typeof rec.type === 'string' ? rec.type.toLowerCase() : ''
      if (type && !type.startsWith('image/')) continue
      const rel = Array.isArray(rec.rel)
        ? rec.rel.filter((value): value is string => typeof value === 'string').map(value => value.toLowerCase())
        : []
      if (rel.some(value => value === 'icon' || value === 'logo' || value === 'favicon')) continue
      const width = typeof rec.media?.width === 'number' ? rec.media.width : 0
      if (width > 0 && width < 240) continue
      let host = ''
      try {
        host = new URL(href).hostname.replace(/^www\./, '').toLowerCase()
      } catch {
        continue
      }
      if (host === 'instagram.com' || host.endsWith('.instagram.com')) continue
      const keyHref = href.replace(/[?#].*$/, '')
      if (seen.has(keyHref)) continue
      seen.add(keyHref)
      const instagramPhoto = host.includes('cdninstagram')
        || host === 'fbcdn.net'
        || host.endsWith('.fbcdn.net')
      const durable = host === 'iframe.ly'
        || host.endsWith('.iframe.ly')
        || host === 'if-cdn.com'
        || host.endsWith('.if-cdn.com')
        || host === 'res.cloudinary.com'
      scored.push({ href, width, durable, instagramPhoto })
    }
  }
  scored.sort((a, b) =>
    Number(b.instagramPhoto) - Number(a.instagramPhoto)
    || Number(b.durable) - Number(a.durable)
    || b.width - a.width
  )
  return scored.map(item => item.href)
}

/** Profile-picture CDN stills — small, and Iframely often marks them icon. */
function iframelyInstagramAvatarFromLinks(links: unknown): string | null {
  if (!links || typeof links !== 'object') return null
  const bag = links as Record<string, unknown>
  for (const key of ['thumbnail', 'image', 'icon']) {
    const list = bag[key]
    if (!Array.isArray(list)) continue
    for (const item of list) {
      if (!item || typeof item !== 'object') continue
      const href = typeof (item as { href?: unknown }).href === 'string'
        ? (item as { href: string }).href
        : ''
      if (!/^https?:\/\//i.test(href)) continue
      if (!/\/t51\.2885-19\//i.test(href)) continue
      try {
        const host = new URL(href).hostname.replace(/^www\./, '').toLowerCase()
        if (host.includes('cdninstagram') || host === 'fbcdn.net' || host.endsWith('.fbcdn.net')) {
          return href
        }
      } catch {
        continue
      }
    }
  }
  return null
}

function iframelyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/** Full Iframely payload: every thumbnail/image plus author fields. */
export async function iframelyMedia(url: string): Promise<IframelyMedia | null> {
  const key = process.env.IFRAMELY_API_KEY
  if (!key) return null
  try {
    const api = `https://iframe.ly/api/iframely?url=${encodeURIComponent(url)}&key=${key}&omit_script=1`
    const response = await fetch(api, { signal: AbortSignal.timeout(10_000) })
    if (!response.ok) return null
    const data = await response.json()
    const meta = data?.meta && typeof data.meta === 'object' ? data.meta as Record<string, unknown> : {}
    const images = hrefsFromIframelyLinks(data?.links, ['thumbnail', 'image'])
    const media: IframelyMedia = {
      title: iframelyString(meta.title),
      description: iframelyString(meta.description),
      images,
      avatar: iframelyInstagramAvatarFromLinks(data?.links),
      author: iframelyString(meta.author),
      username: iframelyString(meta.username),
      authorUrl: iframelyString(meta.author_url) || iframelyString(meta.canonical),
    }
    if (!media.title && !media.description && !media.images.length && !media.author && !media.avatar) return null
    return media
  } catch {
    return null
  }
}

/** Server-side Iframely thumbnail fetch URL — never put this in the browser. */
export function iframelyThumbnailUrl(url: string): string | null {
  const key = process.env.IFRAMELY_API_KEY
  if (!key) return null
  return `https://iframe.ly/api/thumbnail?url=${encodeURIComponent(url)}&key=${key}`
}

/** OG metadata via Iframely's crawlers (preferred — they pass many bot walls). */
async function iframelyPreview(url: string): Promise<SitePreview | null> {
  const media = await iframelyMedia(url)
  if (!media) return null
  const preview: SitePreview = {
    title: media.title,
    description: media.description,
    image: media.images[0] || null,
  }
  return previewHasSignal(preview) ? preview : null
}

/** OG/meta extraction from a fetched HTML head. */
function parseHtmlPreview(head: string): SitePreview {
  // Bot / CDN challenge pages are not real previews.
  if (CHALLENGE_BODY_RE.test(head)) {
    return { title: null, description: null, image: null }
  }
  const meta = (property: string) => {
    const re = new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`, 'i')
    const reFlip = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${property}["']`, 'i')
    return head.match(re)?.[1] || head.match(reFlip)?.[1] || null
  }
  return {
    title: meta('og:title') || meta('twitter:title') || head.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || null,
    description: meta('og:description') || meta('twitter:description') || meta('description'),
    image: meta('og:image') || meta('twitter:image'),
  }
}

const SCRAPE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  Accept: 'text/html',
}

/** Direct OG-tag scrape — last resort; often blocked by Vercel/CF challenges. */
async function scrapedPreview(url: string): Promise<SitePreview | null> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: SCRAPE_HEADERS,
      redirect: 'follow',
    })
    const body = response.ok ? (await response.text()).slice(0, 200_000) : ''
    if (isBotChallengeResponse(response, body)) return null
    if (!response.ok) return null
    const preview = parseHtmlPreview(body)
    return previewHasSignal(preview) ? preview : null
  } catch {
    return null
  }
}

/**
 * metmuseum.org pages sit behind a bot challenge (HTTP 429 from Vercel), so
 * HTML scraping and many OG proxies return nothing. Their open Collection API
 * still works — use object IDs or search queries from the URL.
 */
async function metMuseumPreview(url: string): Promise<SitePreview | null> {
  try {
    const parsed = new URL(url)
    if (!/(^|\.)metmuseum\.org$/i.test(parsed.hostname)) return null

    const objectMatch = parsed.pathname.match(/\/(?:art\/)?collection\/search\/(\d+)/i)
    const objectId = objectMatch?.[1]
    if (objectId) {
      const response = await fetch(
        `https://collectionapi.metmuseum.org/public/collection/v1/objects/${objectId}`,
        { signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' } },
      )
      if (!response.ok) return null
      const object = await response.json() as {
        title?: string
        artistDisplayName?: string
        primaryImage?: string
        primaryImageSmall?: string
        objectURL?: string
      }
      const image = object.primaryImageSmall || object.primaryImage || null
      if (!image && !object.title) return null
      return {
        title: object.title || `Met object ${objectId}`,
        description: object.artistDisplayName || 'The Metropolitan Museum of Art',
        image: image?.startsWith('http') ? image : null,
      }
    }

    const query = (
      parsed.searchParams.get('q')
      || parsed.searchParams.get('searchField')
      || decodeURIComponent(parsed.pathname.split('/').filter(Boolean).pop() || '')
      || 'art'
    ).trim()
    if (!query || query === 'search' || query === 'collection') return {
      title: 'The Met Collection',
      description: 'The Metropolitan Museum of Art',
      image: null,
    }

    const search = await fetch(
      `https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&q=${encodeURIComponent(query)}`,
      { signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' } },
    )
    if (!search.ok) return null
    const body = await search.json() as { objectIDs?: number[] | null }
    const firstId = body.objectIDs?.[0]
    if (!firstId) {
      return {
        title: `The Met · ${query}`,
        description: 'The Metropolitan Museum of Art',
        image: null,
      }
    }
    return metMuseumPreview(`https://www.metmuseum.org/art/collection/search/${firstId}`)
  } catch {
    return null
  }
}

/**
 * Preview pipeline for Sand link cards:
 *   1. Iframely first (their crawlers clear most bot walls)
 *   2. Host-specific public APIs (e.g. Met Collection)
 *   3. Direct HTML scrape last (often challenge-blocked)
 */
async function enrichedPreview(url: string): Promise<SitePreview | null> {
  const iframely = await iframelyPreview(url)
  if (previewHasSignal(iframely)) return iframely
  const met = await metMuseumPreview(url)
  if (previewHasSignal(met)) return met
  return scrapedPreview(url)
}

/** True when server unfurl still lacks a usable preview image. */
export function linkPreviewNeedsBrowser(asset: Pick<ZineLinkAsset, 'image' | 'title'>): boolean {
  return !asset.image
}

/** Normalize client/extension-supplied preview rows into zine assets. */
export function normalizeLinkPreviews(
  input: unknown,
): Map<string, ZineLinkAsset> {
  const out = new Map<string, ZineLinkAsset>()
  if (!Array.isArray(input)) return out
  for (const row of input) {
    if (!row || typeof row !== 'object') continue
    const rawUrl = typeof (row as { url?: unknown }).url === 'string'
      ? (row as { url: string }).url.trim()
      : typeof (row as { sourceUrl?: unknown }).sourceUrl === 'string'
        ? (row as { sourceUrl: string }).sourceUrl.trim()
        : ''
    if (!/^https?:\/\//i.test(rawUrl)) continue
    let host = ''
    try {
      host = new URL(rawUrl).hostname.replace(/^www\./, '')
    } catch {
      continue
    }
    const title = typeof (row as { title?: unknown }).title === 'string'
      ? (row as { title: string }).title.trim().slice(0, 240) || null
      : null
    const description = typeof (row as { description?: unknown }).description === 'string'
      ? (row as { description: string }).description.trim().slice(0, 480) || null
      : null
    const image = typeof (row as { image?: unknown }).image === 'string'
      && /^https?:\/\//i.test((row as { image: string }).image)
      ? (row as { image: string }).image.trim()
      : null
    const kindRaw = typeof (row as { kind?: unknown }).kind === 'string'
      ? (row as { kind: string }).kind
      : 'card'
    const kind = kindRaw === 'embed' || kindRaw === 'iframe' || kindRaw === 'card'
      ? kindRaw
      : 'card'
    out.set(rawUrl, {
      url: typeof (row as { resolvedUrl?: unknown }).resolvedUrl === 'string'
        && /^https?:\/\//i.test((row as { resolvedUrl: string }).resolvedUrl)
        ? (row as { resolvedUrl: string }).resolvedUrl
        : rawUrl,
      host,
      kind,
      title,
      description,
      image,
    })
  }
  return out
}

/** Does this response's headers permit us to render the page in an iframe? */
function headersAllowFraming(response: Response): boolean {
  const xfo = (response.headers.get('x-frame-options') || '').toLowerCase()
  if (xfo.includes('deny') || xfo.includes('sameorigin')) return false
  const csp = (response.headers.get('content-security-policy') || '').toLowerCase()
  const ancestors = csp.split(';').find(directive => directive.trim().startsWith('frame-ancestors'))
  if (ancestors && !ancestors.includes('*')) return false
  return true
}

export type ZineLinkAsset = {
  url: string
  host: string
  /**
   * embed  — media platform with a real player embed (rendered via data-embed)
   * iframe — page whose headers permit direct framing (verified by a live GET)
   * card   — everything else: preview card from OG metadata, links out
   */
  kind: 'embed' | 'iframe' | 'card'
  title: string | null
  description: string | null
  image: string | null
}

/**
 * Classify one link-dump URL for zine generation.
 * Preview metadata comes from Iframely-first enrichment; framing is a
 * separate probe (challenge responses never become KIND: IFRAME).
 */
export async function resolveZineLink(rawUrl: string): Promise<ZineLinkAsset> {
  const host = hostOf(rawUrl)
  const asset: ZineLinkAsset = {
    url: rawUrl,
    host,
    kind: 'card',
    title: null,
    description: null,
    image: null,
  }

  // True players (YouTube / Spotify / …) only. X/Instagram "embeds" blank
  // inside Sand's sandbox, so those fall through to CARD + IMAGE instead.
  if (isPlayerEmbedHost(rawUrl)) {
    const player = (await iframelyEmbed(rawUrl)) ?? nativeEmbed(rawUrl)
    if (player) {
      asset.kind = 'embed'
      const preview = await enrichedPreview(rawUrl)
      if (preview) Object.assign(asset, {
        title: preview.title,
        description: preview.description,
        image: preview.image,
      })
      return asset
    }
  }

  // Iframely / host APIs / scrape — never scrape-first (that burns time on
  // challenge pages and used to skip Iframely when junk titles landed).
  const preview = await enrichedPreview(rawUrl)
  if (preview) {
    asset.title = preview.title
    asset.description = preview.description
    asset.image = preview.image
  }

  // Shorteners and social posts: stay CARD. Framing t.co is useless, and
  // social provider iframes paint blank in our opaque-origin sandbox.
  if (isShortenerHost(rawUrl) || isSocialPreviewHost(rawUrl)) {
    return asset
  }

  try {
    const response = await fetch(rawUrl, {
      signal: AbortSignal.timeout(8000),
      headers: SCRAPE_HEADERS,
      redirect: 'follow',
    })
    const isHtml = (response.headers.get('content-type') || '').includes('text/html')
    const head = response.ok && isHtml
      ? (await response.text()).slice(0, 80_000)
      : ''
    if (isBotChallengeResponse(response, head)) {
      return asset
    }
    // Fill any remaining meta gaps from the live HTML only when it isn't a
    // wall. Description matters in Surf index rows too; Iframely often returns
    // a title/thumbnail while leaving that field empty.
    if (response.ok && isHtml && (!asset.image || !asset.title || !asset.description)) {
      const scraped = parseHtmlPreview(head)
      asset.title = asset.title || scraped.title
      asset.description = asset.description || scraped.description
      asset.image = asset.image || scraped.image
    }
    // Prefer a rich CARD when we already have an OG image — nested third-party
    // SPAs often blank inside the artifact sandbox even when headers allow
    // framing. Reserve IFRAME for pages with nothing better to show.
    if (
      response.ok
      && isHtml
      && headersAllowFraming(response)
      && !asset.image
      && !isShortenerHost(response.url || rawUrl)
    ) {
      asset.kind = 'iframe'
      if (response.url?.startsWith('https://')) {
        asset.url = response.url
        asset.host = hostOf(response.url) || asset.host
      }
    }
  } catch {
    // Unreachable page: stays a card with whatever Iframely/host APIs found.
  }
  return asset
}

/** Dark link-preview card built from OG metadata. All styles inline. */
function previewCardHtml(
  rawUrl: string,
  preview: SitePreview,
  opts: { fill?: boolean } = {},
): string | null {
  if (!preview.title && !preview.image) return null
  const host = hostOf(rawUrl)
  const fill = Boolean(opts.fill)
  const image = preview.image
    ? `<img src="${escapeHtml(preview.image)}" alt="" loading="lazy" style="display:block;width:100%;${fill ? 'height:min(52vh,420px);min-height:220px;' : 'max-height:260px;'}object-fit:cover;background:#101216;border:0" onerror="this.style.display='none'">`
    : ''
  const description = preview.description
    ? `<span style="display:block;font-size:13px;line-height:1.5;color:#8a919c;margin-top:4px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">${escapeHtml(preview.description.slice(0, 220))}</span>`
    : ''
  const shell = fill
    ? 'display:flex;flex-direction:column;width:100%;height:100%;min-height:220px;border:0;border-radius:0;overflow:hidden;background:#18181a;text-decoration:none;color:inherit'
    : 'display:block;border:1px solid #26292e;border-radius:10px;overflow:hidden;background:#16181c;text-decoration:none;color:inherit'
  return `<a href="${escapeHtml(rawUrl)}" target="_blank" rel="noopener noreferrer" style="${shell}">${image}<span style="display:block;padding:12px 14px 13px">${preview.title ? `<span style="display:block;font-size:14px;font-weight:600;line-height:1.4;color:#d6d9de">${escapeHtml(preview.title.slice(0, 140))}</span>` : ''}${description}<span style="display:block;font-size:11px;letter-spacing:0.02em;color:#5c636d;margin-top:7px;font-family:ui-monospace,monospace">${escapeHtml(host)}</span></span></a>`
}

async function sitePreviewCard(url: string, opts: { fill?: boolean } = {}): Promise<string | null> {
  const preview = await enrichedPreview(url)
  return preview ? previewCardHtml(url, preview, opts) : null
}

/** Resolve OG/Iframely metadata for chat link grids (no HTML wrapping). */
export async function previewMetaForUrl(url: string): Promise<SitePreview> {
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch { /* keep empty */ }
  const preview = await enrichedPreview(url)
  return {
    title: preview?.title || host || url,
    description: preview?.description || null,
    image: preview?.image || null,
    host,
  }
}

/**
 * Injected into rendered artifact documents so missing/broken images read as
 * intentional tiles (subtle diamond grid) instead of empty grey voids.
 */
export const MISSING_MEDIA_STYLE = `<style data-sand-missing-media>
.sand-media-fallback,[data-sand-missing-media]{
  display:flex;align-items:flex-end;justify-content:flex-start;
  min-height:140px;width:100%;box-sizing:border-box;padding:12px 14px;
  color:rgba(240,240,240,.55);font:600 12px/1.3 ui-monospace,Inconsolata,monospace;
  letter-spacing:.02em;
  background-color:#141414;
  background-image:repeating-conic-gradient(from 45deg,#1c1c1c 0deg 90deg,#141414 0deg 180deg);
  background-size:14px 14px;
}
img.sand-media-broken{display:none!important}
</style>
<script data-sand-missing-media>
(function(){
  function mark(img){
    if(!img||img.dataset.sandMediaHandled) return;
    img.dataset.sandMediaHandled='1';
    var tile=document.createElement('div');
    tile.className='sand-media-fallback';
    tile.setAttribute('data-sand-missing-media','');
    tile.textContent=img.getAttribute('alt')||img.getAttribute('title')||'';
    img.classList.add('sand-media-broken');
    if(img.parentNode) img.parentNode.insertBefore(tile, img.nextSibling);
  }
  function check(img){
    if(!img) return;
    if(img.complete && img.naturalWidth===0) mark(img);
    img.addEventListener('error', function(){ mark(img); }, { once:true });
  }
  document.querySelectorAll('img').forEach(check);
  new MutationObserver(function(mutations){
    mutations.forEach(function(m){
      m.addedNodes.forEach(function(node){
        if(node.nodeType!==1) return;
        if(node.tagName==='IMG') check(node);
        else if(node.querySelectorAll) node.querySelectorAll('img').forEach(check);
      });
    });
  }).observe(document.documentElement,{ childList:true, subtree:true });
})();
</script>`

export async function embedHtmlForUrl(url: string): Promise<string | null> {
  // v3: Spotify/YouTube resolve to the Sand Deck, not provider chrome.
  const cacheKey = `v3:${url}`
  const cached = embedCache.get(cacheKey)
  if (cached && cached.expires > Date.now()) return cached.html
  // Social posts + shorteners → OG card. Spotify/YouTube → custom deck.
  // Other players → Iframely/native iframe. Everything else → preview card.
  let html: string | null = null
  if (isSocialPreviewHost(url) || isShortenerHost(url)) {
    // Fill the Surf media zone — a tiny link-preview chip looks broken there.
    html = await sitePreviewCard(url, { fill: true })
  } else if (isDeckUrl(url)) {
    html = await buildSandDeck(url, await enrichedPreview(url))
    if (!html) html = nativeEmbed(url)
  } else if (isPlayerEmbedHost(url) || isEmbeddableHost(url)) {
    html = (await iframelyEmbed(url)) ?? nativeEmbed(url)
    // If a "player" host has no resolvable player, fall back to the card.
    if (!html) html = await sitePreviewCard(url, { fill: true })
  } else {
    html = await sitePreviewCard(url)
  }
  embedCache.set(cacheKey, {
    html,
    expires: Date.now() + (html ? HIT_TTL_MS : MISS_TTL_MS),
  })
  return html
}

const IFRAME_SRC_RE = /<iframe\b([^>]*?)\bsrc=(["'])(https?:\/\/[^"']+)\2([^>]*)>\s*<\/iframe>/gi

function isTrustedPlayerFrame(url: string) {
  const host = hostOf(url)
  if (!host) return false
  if (isPlayerEmbedHost(url)) return true
  // Iframely / native social player hosts — left alone when present.
  return (
    host === 'platform.twitter.com'
    || host.endsWith('iframe.ly')
    || host.endsWith('iframely.net')
    || host.endsWith('iframely.com')
    || host === 'if-cdn.com'
  )
}

/**
 * Replace unreliable direct iframes with OG preview cards at render time so
 * already-published Surfs improve on refresh without a rebuild. True players
 * (YouTube / Spotify / Iframely) are left alone.
 */
export async function repairUnreliableFrames(source: string): Promise<string> {
  const matches = [...source.matchAll(IFRAME_SRC_RE)]
  if (!matches.length) return source
  const replacements = new Map<string, string>()
  await Promise.all(matches.map(async match => {
    const url = match[3]
    if (!url || replacements.has(url) || isTrustedPlayerFrame(url)) return
    // Shorteners/social always; other third-party frames only when we have a
    // real preview image (otherwise keep the frame — it may be the only view).
    const force = isShortenerHost(url) || isSocialPreviewHost(url)
    const card = await sitePreviewCard(url, { fill: true })
    if (!card) return
    if (force || /<img\b/i.test(card)) replacements.set(url, card)
  }))
  if (!replacements.size) return source
  return source.replace(IFRAME_SRC_RE, (whole, _pre, _q, src) => replacements.get(src) || whole)
}

const PLACEHOLDER_RE = /<(div|figure|span)\b[^>]*\bdata-embed=(?:"([^"]*)"|'([^']*)')[^>]*>\s*<\/\1>/gi

function decodeAttr(value: string) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

/** Replace `<div data-embed="URL"></div>` placeholders with live embeds. */
export async function injectEmbeds(source: string): Promise<string> {
  const matches = [...source.matchAll(PLACEHOLDER_RE)]
  if (!matches.length) return source

  const urls = [...new Set(matches.map(match => decodeAttr(match[2] ?? match[3] ?? '')))]
  const resolved = new Map<string, string | null>()
  await Promise.all(urls.map(async url => {
    resolved.set(url, url ? await embedHtmlForUrl(url) : null)
  }))

  return source.replace(PLACEHOLDER_RE, (whole, _tag, doubleQuoted, singleQuoted) => {
    const url = decodeAttr(doubleQuoted ?? singleQuoted ?? '')
    const html = resolved.get(url)
    if (!html) return '' // no embed available: drop the placeholder, the link row remains
    const fill = isSocialPreviewHost(url) || isShortenerHost(url) || /height:min\(52vh/i.test(html) || /wvrld-deck/.test(html)
    const box = fill
      ? 'margin:0;width:100%;height:100%;min-height:220px;align-self:stretch;display:flex;flex-direction:column'
      : 'margin:10px 0 4px;width:100%'
    // width:100% keeps responsive provider embeds (padding-bottom trick) alive
    // even when the generated document places the placeholder in a flex row.
    return `<div class="wvrld-embed" style="${box}">${html}</div>`
  })
}
