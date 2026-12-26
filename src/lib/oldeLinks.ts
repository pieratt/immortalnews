/**
 * Wvrld link-list posts — client-safe parse/display helpers.
 * Unfurl itself lives on the server (resolveOldeLinks in oldeTech.ts)
 * and reuses Sand's Iframely → host API → OG scrape pipeline.
 */

import { isVvorldwideUrl } from '@/lib/vvorldwide'

/** Content extract for a posted tweet: the words and who said them. */
export type OldeTweet = {
  text: string
  /** Display name — "Annie Dillard". */
  name: string
  /** Screen name without the @ — "anniedillard". */
  handle: string
  /** Mirrored avatar URL (Cloudinary), when the fetch found one. */
  avatar: string | null
  /** Native X video (highest-bitrate mp4), when the tweet carried one. */
  video?: string | null
  /** Cover still for a native clip. Photos stay in `photos`. */
  poster?: string | null
  /** Still photographs on the tweet. Video thumbs stay out. */
  photos?: string[]
}

/** Account that posted an Instagram permalink. */
export type OldeInstagram = {
  handle: string
  name: string
  /** Mirrored avatar URL (Cloudinary). CDN hotlinks 403 in the browser. */
  avatar: string | null
}

/** Caption lifted off a pasted blog/Tumblr post. */
export type OldePage = {
  text: string
}

/** A Tumblr blog pasted as the blog itself — not one post. */
/** How many recent pictures a Tumblr blog card holds — one archive screen. */
export const OLDE_TUMBLR_COLLECTION = 40
/** How many of those a card shows: two rows on a 3:2 card. The rest wait in reserve for Replace. */
export const OLDE_TUMBLR_SHEET = 6

/** Height ÷ width of the picture block. Two rows of three squares fill a 3:2 card. */
const TUMBLR_CARD_RATIO = 2 / 3

/**
 * Two rows whose heights add up as close to a 3:2 card as the pictures
 * allow. A row's height is the card width divided by the sum of its
 * picture ratios, so the pictures stay at their own shape. Posting
 * order is kept when that layout is already the 3:2 one.
 */
export function tumblrSquareRows(sources: string[], ratios: Record<string, number> = {}): string[][] {
  const items = sources.filter(Boolean)
  if (items.length === 0) return []
  const rowCount = items.length <= 3 ? 1 : 2
  const even = evenTumblrRows(items, rowCount)
  if (rowCount === 1 || !items.some(src => (ratios[src] ?? 0) > 0)) return even
  const order = new Map(items.map((src, index) => [src, index]))
  let best = even
  let bestScore = tumblrStackGap(even, ratios)
  for (const plan of tumblrRowPlans(items.length, rowCount)) {
    eachTumblrAssignment(items, plan, rows => {
      const score = tumblrStackGap(rows, ratios)
      if (score >= bestScore - 0.015) return
      bestScore = score
      best = rows.map(row => [...row].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)))
    })
  }
  return [...best].sort((a, b) => (order.get(a[0]) ?? 0) - (order.get(b[0]) ?? 0))
}

function tumblrRatio(src: string, ratios: Record<string, number>) {
  const ratio = ratios[src]
  return ratio && ratio > 0 ? ratio : 1
}

function tumblrStackGap(rows: string[][], ratios: Record<string, number>) {
  const height = rows.reduce((total, row) => {
    const sum = row.reduce((span, src) => span + tumblrRatio(src, ratios), 0)
    return total + (sum > 0 ? 1 / sum : 1)
  }, 0)
  return Math.abs(height - TUMBLR_CARD_RATIO)
}

function evenTumblrRows(items: string[], rowCount: number) {
  const rows: string[][] = []
  const base = Math.floor(items.length / rowCount)
  let extra = items.length % rowCount
  let index = 0
  for (let row = 0; row < rowCount; row++) {
    const size = base + (extra > 0 ? 1 : 0)
    if (extra > 0) extra -= 1
    rows.push(items.slice(index, index + size))
    index += size
  }
  return rows.filter(row => row.length > 0)
}

function tumblrRowPlans(count: number, rowCount: number) {
  const min = 2
  const max = 5
  const plans: number[][] = []
  const walk = (left: number, slots: number, plan: number[]) => {
    if (slots === 1) {
      if (left >= min && left <= max) plans.push([...plan, left])
      return
    }
    const room = left - (slots - 1) * min
    for (let size = min; size <= max && size <= room; size++) {
      plan.push(size)
      walk(left - size, slots - 1, plan)
      plan.pop()
    }
  }
  if (count < rowCount * min || count > rowCount * max) return [evenTumblrRows(Array.from({ length: count }, (_, i) => String(i)), rowCount).map(row => row.length)]
  walk(count, rowCount, [])
  return plans
}

function eachTumblrAssignment(items: string[], plan: number[], visit: (rows: string[][]) => void) {
  const walk = (slot: number, rest: string[], rows: string[][]) => {
    if (slot === plan.length) {
      if (rest.length === 0) visit(rows)
      return
    }
    for (const combo of tumblrCombinations(rest, plan[slot])) {
      const chosen = new Set(combo)
      walk(slot + 1, rest.filter(item => !chosen.has(item)), [...rows, combo])
    }
  }
  walk(0, items, [])
}

function tumblrCombinations(items: string[], count: number) {
  const out: string[][] = []
  const picked: string[] = []
  const walk = (start: number) => {
    if (picked.length === count) {
      out.push([...picked])
      return
    }
    for (let i = start; i <= items.length - (count - picked.length); i++) {
      picked.push(items[i])
      walk(i + 1)
      picked.pop()
    }
  }
  walk(0)
  return out
}

export type OldeTumblr = {
  /** Subdomain, without .tumblr.com. */
  name: string
  title: string
  description: string | null
  avatar: string | null
  /** Recent pictures. The card shows these as a set, not one post. */
  images: string[]
}

/** An X account pasted as x.com/handle — not a status. */
export type OldeXProfile = {
  handle: string
  name: string
  bio: string | null
  /** Mirrored avatar URL (Cloudinary), when the fetch found one. */
  avatar: string | null
  location: string | null
}

/** Opening turn of a posted AI chat share: the question and the answer's start. */
export type OldeChat = {
  question: string
  answer: string
  /** The model that answered — "ChatGPT", "Claude". */
  model: string
  /** Conversation title when the share had one. */
  title?: string | null
}

export type OldeLink = {
  url: string
  host: string
  kind: 'embed' | 'iframe' | 'card'
  title: string | null
  description: string | null
  image: string | null
  /** The channel / artist behind a media link (from the host's oEmbed). */
  creator?: string | null
  /** Present only on tweet links whose content extract succeeded. */
  tweet?: OldeTweet | null
  /** Present only on Instagram permalinks whose account extract succeeded. */
  instagram?: OldeInstagram | null
  /** Present only on AI-chat share links whose Q/A extract succeeded. */
  chat?: OldeChat | null
  /** Caption lifted off a blog/Tumblr post at ingest. */
  page?: OldePage | null
  /** Present on a bare x.com profile (no status id). */
  xProfile?: OldeXProfile | null
  /** Present on a Tumblr blog URL (home or archive), not a single post. */
  tumblr?: OldeTumblr | null
  /**
   * Where this picture came from — the blog / tweet / YouTube / original
   * image URL. Cloudinary mirrors are display copies, not sources.
   */
  source?: string | null
}

const URL_IN_TEXT = /https?:\/\/[^\s<>"')\]]+/gi
const KINDS = new Set<OldeLink['kind']>(['embed', 'iframe', 'card'])

const HOST_ALIASES: Record<string, string> = {
  'youtu.be': 'youtube.com',
  'youtube.com': 'youtube.com',
  'm.youtube.com': 'youtube.com',
  'music.youtube.com': 'youtube.com',
  'open.spotify.com': 'spotify.com',
  'spotify.com': 'spotify.com',
  'twitter.com': 'x.com',
  'x.com': 'x.com',
  'mobile.twitter.com': 'x.com',
  'chat.openai.com': 'chatgpt.com',
  'chat.com': 'chatgpt.com',
  'chatgpt.com': 'chatgpt.com',
}

/** Unique http(s) URLs in text, capped at 32 — same rule as Sand unfurl. */
export function extractOldeUrls(text: string): string[] {
  return [...new Set(text.match(URL_IN_TEXT) || [])].slice(0, 32)
}

/** Image CDNs whose URLs carry no extension (X media: ?format=jpg). */
const IMAGE_HOSTS = ['pbs.twimg.com', 'res.cloudinary.com']
/** Host or suffix — Instagram/Tumblr CDNs rarely put .jpg in the path. */
const IMAGE_HOST_SUFFIXES = ['cdninstagram.com', 'fbcdn.net', 'media.tumblr.com']

function isImageCdnHost(hostname: string): boolean {
  if (IMAGE_HOSTS.includes(hostname)) return true
  return IMAGE_HOST_SUFFIXES.some(suffix => hostname === suffix || hostname.endsWith(`.${suffix}`))
}

/** A URL that IS an image — by extension, format= query, or image CDN host. */
/** A still or a GIF file. GIF has its own folder; this still recognizes the bytes. */
export function isOldeGifUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    if (/\.gif$/i.test(parsed.pathname)) return true
    return (parsed.searchParams.get('format') || '').toLowerCase() === 'gif'
  } catch {
    return /\.gif(\?|#|$)/i.test(url)
  }
}

/** A file URL whose path ends in .jpg, .jpeg, .png, or .gif. CDN hosts and format= flags do not count. */
export function isOldeExplicitRasterUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    if (isImageCdnHost(host)) return false
    return /\.(jpe?g|png|gif)$/i.test(parsed.pathname)
  } catch {
    return /\.(jpe?g|png|gif)(\?|#|$)/i.test(url)
  }
}

export function isOldeExplicitGifFileUrl(url: string): boolean {
  if (!isOldeExplicitRasterUrl(url)) return false
  try {
    return /\.gif$/i.test(new URL(url).pathname)
  } catch {
    return /\.gif(\?|#|$)/i.test(url)
  }
}

/** Posted file URLs the JPG and GIF desks are allowed to open. Mirrors do not count. */
export function oldeExplicitRasterUrls(quote: { imageUrl?: string | null; links?: unknown }): string[] {
  const urls: string[] = []
  const add = (raw?: string | null) => {
    const url = (raw || '').trim()
    if (!url || !isOldeExplicitRasterUrl(url) || urls.includes(url)) return
    urls.push(url)
  }
  add(typeof quote.imageUrl === 'string' ? quote.imageUrl : '')
  for (const link of parseOldeLinks(quote.links)) {
    add(link.url)
    add(link.source)
  }
  return urls
}

export function isOldeImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    if (/\.(jpe?g|png|gif|webp|avif|svg|bmp|ico|tiff?|heic|heif)$/i.test(parsed.pathname)) return true
    if (/^(jpe?g|png|gif|webp|avif|bmp|heic|heif)$/i.test(parsed.searchParams.get('format') || '')) return true
    return isImageCdnHost(parsed.hostname.replace(/^www\./, '').toLowerCase())
  } catch {
    return false
  }
}

/** Prefer the 1280px cut of a Tumblr photoset still. */
export function canonicalizeOldeImageUrl(url: string): string {
  try {
    const parsed = new URL(url)
    parsed.pathname = parsed.pathname.replace(
      /\/(tumblr_[a-zA-Z0-9]+)_\d{2,4}(\.(?:jpe?g|png|gif|webp))$/i,
      '/$1_1280$2',
    )
    return parsed.toString()
  } catch {
    return url
  }
}

/** Collapse Tumblr size variants so a 500px OG still and its 1280px twin are one picture. */
export function oldeImageDedupeKey(url: string): string {
  try {
    const parsed = new URL(url)
    const file = parsed.pathname.split('/').pop() || ''
    const tumblr = file.match(/^(tumblr_[a-zA-Z0-9]+)_/i)
    if (tumblr) return `tumblr:${tumblr[1].toLowerCase()}`
    parsed.hash = ''
    parsed.search = ''
    return parsed.toString()
  } catch {
    return url
  }
}

/** Decode leftover HTML entities so `…&amp;name=large` still matches. */
export function oldeNormalizePictureUrl(url: string): string {
  return (url || '').trim().replace(/&amp;/gi, '&')
}

/** Cloudinary public id is sha256(bytes) — same bytes, same hash. */
export function oldeCloudinaryBytesHash(url: string): string | null {
  try {
    const parsed = new URL(oldeNormalizePictureUrl(url))
    if (parsed.hostname.replace(/^www\./, '').toLowerCase() !== 'res.cloudinary.com') return null
    return parsed.pathname.match(/\/wvrld\/oldetech\/([a-f0-9]{64})/i)?.[1]?.toLowerCase() ?? null
  } catch {
    return null
  }
}

/**
 * Stable tokens for "this is the same picture / permalink" — Tumblr ids,
 * Twitter media ids, Cloudinary hashes, status ids. Used to pair a posted
 * still to its archive page instead of zipping leftovers by order.
 */
export function oldePictureIdentityKeys(url: string): string[] {
  const keys = new Set<string>()
  const trimmed = oldeNormalizePictureUrl(url)
  if (!trimmed) return []
  const cloud = oldeCloudinaryBytesHash(trimmed)
  if (cloud) keys.add(`cl:${cloud}`)
  try {
    const parsed = new URL(trimmed)
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    const path = parsed.pathname
    const tumblr = path.match(/(tumblr_[a-z0-9]+)/i)
    if (tumblr) keys.add(`tumblr:${tumblr[1].toLowerCase()}`)
    const tumblrHex = path.match(/\/([a-f0-9]{20,})(?:\/|$)/i)
    if (tumblrHex && host.includes('tumblr')) keys.add(`tumblrhex:${tumblrHex[1].toLowerCase()}`)
    const tw = path.match(/\/media\/([A-Za-z0-9_-]+)/)
    if (tw && (host.includes('twimg') || host.includes('twitter') || host === 'x.com')) {
      keys.add(`tw:${tw[1]}`)
    }
    const ig = path.match(/\/(?:p|reel)\/([A-Za-z0-9_-]+)/)
    if (ig && host.includes('instagram')) keys.add(`ig:${ig[1]}`)
    const tweet = path.match(/\/status(?:es)?\/(\d+)/)
    if (tweet && (host === 'x.com' || host.includes('twitter'))) keys.add(`tweet:${tweet[1]}`)
    const yt =
      host === 'youtu.be'
        ? path.slice(1).split('/')[0]
        : host.includes('youtube')
          ? parsed.searchParams.get('v') || path.match(/\/(?:shorts|embed|live)\/([\w-]{6,})/)?.[1]
          : null
    if (yt) keys.add(`yt:${yt}`)
  } catch {
    /* ignore */
  }
  const dedupe = oldeImageDedupeKey(trimmed)
  if (dedupe && !dedupe.startsWith('https://res.cloudinary.com')) keys.add(`dedupe:${dedupe.toLowerCase()}`)
  return [...keys]
}

export type OldePictureSourceSeed = {
  page: string
  images: string[]
}

/**
 * Pair each gallery picture to the archive page that actually carried it.
 * Identity only — leftover claims from pictures that left the card are
 * never filled in by position.
 */
export function matchOldePictureSources(
  gallery: string[],
  seeds: OldePictureSourceSeed[],
  hashByImageUrl?: Map<string, string>,
): Array<string | null> {
  const usableSeeds = seeds
    .map(seed => ({
      page: oldeUsableSource(seed.page) || '',
      images: seed.images.filter(Boolean),
    }))
    .filter(seed => seed.page)

  const pagesForKey = new Map<string, Set<string>>()
  const add = (key: string, page: string) => {
    const set = pagesForKey.get(key) ?? new Set()
    set.add(page)
    pagesForKey.set(key, set)
  }
  for (const seed of usableSeeds) {
    for (const key of oldePictureIdentityKeys(seed.page)) add(key, seed.page)
    for (const image of seed.images) {
      for (const key of oldePictureIdentityKeys(image)) add(key, seed.page)
      const hash = hashByImageUrl?.get(image)
      if (hash) add(`cl:${hash.toLowerCase()}`, seed.page)
    }
  }

  const localPages = new Set(usableSeeds.map(seed => seed.page))
  return gallery.map(url => {
    const candidate = new Set<string>()
    for (const key of oldePictureIdentityKeys(url)) {
      const pages = pagesForKey.get(key)
      if (pages) for (const page of pages) candidate.add(page)
    }
    if (!candidate.size) return null
    const local = [...candidate].filter(page => localPages.has(page))
    const pool = local.length ? local : [...candidate]
    return pool[0]
  })
}

/** Posted pictures on a quote: the lead imageUrl, then any image URLs in links. */
export function oldeQuotePictures(quote: { imageUrl?: string | null; links?: unknown }): string[] {
  const lead = typeof quote.imageUrl === 'string' ? quote.imageUrl.trim() : ''
  const seen = new Set<string>()
  const urls: string[] = []
  if (lead) {
    seen.add(lead)
    urls.push(lead)
  }
  for (const link of parseOldeLinks(quote.links)) {
    if (!isOldeImageUrl(link.url) || seen.has(link.url)) continue
    seen.add(link.url)
    urls.push(link.url)
  }
  return urls
}

/** A picture companion row — the image is its own preview; no unfurl. */
export function oldeImageLink(url: string, source?: string | null): OldeLink {
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch {
    /* keep '' */
  }
  const origin = oldeUsableSource(source)
  return {
    url,
    host,
    kind: 'card',
    title: null,
    description: null,
    image: url,
    ...(origin ? { source: origin } : {}),
  }
}

/**
 * Stamp each gallery picture with its originating URL. The lead lives on
 * imageUrl AND as a link row so provenance survives drags and expands.
 */
export function withOldePictureSources(
  links: OldeLink[],
  gallery: string[],
  sourceAt: (url: string, index: number) => string | null | undefined,
  replace = false,
): OldeLink[] {
  const nextPics = gallery.filter(Boolean)
  const nextSet = new Set(nextPics)
  const others = links.filter(link => !nextSet.has(link.url))
  const byUrl = new Map(links.map(link => [link.url, link]))
  const images = nextPics.map((url, index) => {
    const prev = byUrl.get(url)
    const source = oldeUsableSource(sourceAt(url, index) || (replace ? null : prev?.source))
    const base = prev && isOldeImageUrl(prev.url) ? { ...prev } : oldeImageLink(url)
    if (source) return { ...base, source }
    const cleared = { ...base }
    delete cleared.source
    return cleared
  })
  return [...others, ...images]
}

/**
 * Rewrite picture companions to match the editor gallery.
 * Previous extras drop; new extras append; other links (including a
 * freshly lifted image URL in the note) stay put.
 */
export function mergeOldePictureLinks(
  existing: OldeLink[],
  gallery: string[],
  previousGallery: string[] = [],
): OldeLink[] {
  const nextPics = gallery.filter(Boolean)
  const nextSet = new Set(nextPics)
  const managedOld = new Set(previousGallery.filter(Boolean))
  const kept = existing.filter(link => {
    if (!isOldeImageUrl(link.url)) return true
    if (nextSet.has(link.url)) return true
    return !managedOld.has(link.url)
  })
  return withOldePictureSources(kept, nextPics, url => {
    const prev = kept.find(link => link.url === url)
    return prev?.source
  })
}

/** Text tiles dragged into a mixed gallery. Not a public page. */
export const OLDE_PASSAGE_URL = 'https://wvrld.com/passage'

export function isOldePassageUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return (
      parsed.hostname.replace(/^www\./, '') === 'wvrld.com' &&
      parsed.pathname.startsWith('/passage')
    )
  } catch {
    return false
  }
}

export function isOldePassageLink(link: OldeLink): boolean {
  return isOldePassageUrl(link.url)
}

export function oldePassageLink(text: string, index = 0): OldeLink {
  const url = index ? `${OLDE_PASSAGE_URL}/${index}` : OLDE_PASSAGE_URL
  return {
    url,
    host: 'wvrld.com',
    kind: 'card',
    title: null,
    description: text.trim(),
  }
}

export function isOldePlayableUrl(url: string): boolean {
  if (isOldeImageUrl(url) || isOldePassageUrl(url)) return false
  const embed = oldeEmbedFor(url)
  return Boolean(embed && embed.frame !== 'picture')
}

function isMirroredOldeImage(url: string): boolean {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase() === 'res.cloudinary.com'
  } catch {
    return false
  }
}

/** A URL a visitor can open — not a Cloudinary copy, not an internal tile. */
export function oldeUsableSource(url: unknown): string | null {
  if (typeof url !== 'string') return null
  const trimmed = url.trim()
  if (!/^https?:\/\//i.test(trimmed)) return null
  if (isOldePassageUrl(trimmed)) return null
  if (isMirroredOldeImage(trimmed)) return null
  return trimmed
}

/**
 * Where a posted picture came from — the page that carried it, a playable
 * permalink (YouTube, Spotify, a tweet), or the original image URL. Cloudinary
 * mirrors stay out. Per-picture `source` wins so a grid can keep eight
 * different blog posts.
 */
export function oldePictureSourceUrl(
  quote: { imageUrl?: string | null; links?: unknown },
  pictureUrl?: string,
): string | null {
  const links = parseOldeLinks(quote.links).filter(link => !isOldePassageLink(link))
  const pics = oldeQuotePictures(quote)
  const pic = (pictureUrl || quote.imageUrl || pics[0] || '').trim()
  if (pic) {
    const stamped = links.find(link => link.url === pic)
    const fromStamp = oldeUsableSource(stamped?.source)
    if (fromStamp) return fromStamp
  }
  // A grid must not share one leftover page. A single still may open the
  // post's only permalink (YouTube, a tweet, a blog).
  if (pics.length <= 1) {
    const pages = links.filter(link => !isOldeImageUrl(link.url))
    const page = pages.find(link => !isOldePlayableUrl(link.url)) || pages[0]
    const fromPage = oldeUsableSource(page?.url)
    if (fromPage) return fromPage
  }
  if (pic && isOldeImageUrl(pic) && !isMirroredOldeImage(pic)) return pic
  return null
}

/**
 * The URL a click should open: the found object (tweet, Instagram,
 * player, shop, page), not `/quote/…`. A picture stamp wins when one
 * is passed so a photoset can keep distinct pages.
 */
export function oldeQuoteOutboundUrl(
  quote: { imageUrl?: string | null; links?: unknown } | null | undefined,
  pictureUrl?: string,
): string | null {
  if (!quote) return null
  if (pictureUrl) {
    const stamped = oldePictureSourceUrl(quote, pictureUrl)
    if (stamped) return stamped
  }
  const links = parseOldeLinks(quote.links).filter(link => !isOldePassageLink(link))
  const first = (test: (url: string) => boolean) => {
    const found = links.find(link => test(link.url))
    return found ? oldeUsableSource(found.url) : null
  }
  return (
    first(isOldeTweetUrl) ||
    first(isOldeInstagramUrl) ||
    first(isOldePlayableUrl) ||
    first(isOldeAmazonUrl) ||
    first(url => !isOldeImageUrl(url)) ||
    oldePictureSourceUrl(quote, pictureUrl)
  )
}

/** YouTube watch / youtu.be id, when the URL is a video permalink. */
export function oldeYoutubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    const raw =
      host === 'youtu.be'
        ? parsed.pathname.slice(1).split('/')[0]
        : host === 'youtube.com'
          || host === 'm.youtube.com'
          || host === 'music.youtube.com'
          || host === 'youtube-nocookie.com'
          ? parsed.searchParams.get('v')
            || parsed.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/)?.[1]
            || null
          : null
    if (!raw) return null
    let id = raw
    try {
      id = decodeURIComponent(raw)
    } catch {
      id = raw
    }
    // Display URLs truncate with an ellipsis ("ik-yqu…"). Those are not videos.
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
  } catch {
    /* keep null */
  }
  return null
}

/** OG / i.ytimg stills that duplicate a playable YouTube link in the same post. */
export function oldeIsVideoPosterUrl(pictureUrl: string, embedUrls: string[]): boolean {
  if (/ytimg\.com|img\.youtube\.com/i.test(pictureUrl)) {
    return embedUrls.some(url => isOldeYoutubeUrl(url))
  }
  for (const embedUrl of embedUrls) {
    const id = oldeYoutubeVideoId(embedUrl)
    if (id && pictureUrl.includes(id)) return true
  }
  return false
}

/** Drop poster stills when the real player is already on the post. */
export function oldeStripVideoPosters(pictures: string[], embedUrls: string[]): string[] {
  if (!embedUrls.length) return pictures
  return pictures.filter(url => !oldeIsVideoPosterUrl(url, embedUrls))
}

export function oldeEmbedLink(url: string): OldeLink {
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch {
    /* keep '' */
  }
  return { url, host, kind: 'embed', title: null, description: null }
}

export function oldePlayableUrls(quote: { links?: unknown }): string[] {
  return parseOldeLinks(quote.links)
    .filter(link => isOldePlayableUrl(link.url))
    .map(link => link.url)
}

export function oldePassageTexts(quote: { links?: unknown }): string[] {
  return parseOldeLinks(quote.links)
    .filter(isOldePassageLink)
    .map(link => (link.description || '').trim())
    .filter(Boolean)
}

export function mergeOldeEmbedLinks(existing: OldeLink[], embedUrls: string[]): OldeLink[] {
  const next = [...new Set(embedUrls.map(url => url.trim()).filter(Boolean))]
  const kept = existing.filter(link => !isOldePlayableUrl(link.url))
  const have = new Set(kept.map(link => link.url))
  const added = next
    .filter(url => !have.has(url))
    .map(url => existing.find(link => link.url === url) ?? oldeEmbedLink(url))
  return [...kept, ...added]
}

export function mergeOldePassageLinks(existing: OldeLink[], passages: string[]): OldeLink[] {
  const kept = existing.filter(link => !isOldePassageLink(link))
  const added = passages
    .map(text => text.trim())
    .filter(Boolean)
    .map((text, index) => oldePassageLink(text, index))
  return [...kept, ...added]
}

export type OldeGalleryItem =
  | { type: 'image'; url: string; source?: string }
  | { type: 'embed'; url: string }
  | { type: 'text'; text: string; fromNative?: boolean }

/** Pictures, then playable players, then extra text tiles — one gallery. */
export function oldeGalleryItems(
  quote: { imageUrl?: string | null; links?: unknown },
  pictures?: string[],
): OldeGalleryItem[] {
  const images = pictures ?? oldeQuotePictures(quote)
  return [
    ...images.map(url => ({ type: 'image' as const, url })),
    ...oldePlayableUrls(quote).map(url => ({ type: 'embed' as const, url })),
    ...oldePassageTexts(quote).map(text => ({ type: 'text' as const, text })),
  ]
}

/** Walk stored links so a YouTube can sit above pictures, a quote between, etc. */
export function oldeContentItems(
  quote: { imageUrl?: string | null; links?: unknown; text?: string | null },
  pictures?: string[],
): OldeGalleryItem[] {
  const images = pictures ?? oldeQuotePictures(quote)
  const picSet = new Set(images)
  const items: OldeGalleryItem[] = []
  const seenImg = new Set<string>()
  const seenEmbed = new Set<string>()
  const seenText = new Set<string>()
  for (const link of parseOldeLinks(quote.links)) {
    if (isOldeImageUrl(link.url) && picSet.has(link.url) && !seenImg.has(link.url)) {
      seenImg.add(link.url)
      items.push({
        type: 'image',
        url: link.url,
        ...(oldeUsableSource(link.source) ? { source: oldeUsableSource(link.source)! } : {}),
      })
      continue
    }
    if (isOldePlayableUrl(link.url) && !seenEmbed.has(link.url)) {
      seenEmbed.add(link.url)
      items.push({ type: 'embed', url: link.url })
      continue
    }
    if (isOldePassageLink(link)) {
      const text = (link.description || '').trim()
      if (text && !seenText.has(text)) {
        seenText.add(text)
        items.push({ type: 'text', text })
      }
    }
  }
  const missingPics = images.filter(url => !seenImg.has(url))
  if (missingPics.length) {
    items.unshift(...missingPics.map(url => ({ type: 'image' as const, url })))
  }
  for (const url of oldePlayableUrls(quote)) {
    if (!seenEmbed.has(url)) items.push({ type: 'embed', url })
  }
  const native = (quote.text ?? '').trim()
  if (native && !seenText.has(native)) {
    items.push({ type: 'text', text: native, fromNative: true })
  }
  return items
}

/** Rebuild storage from a drag-reordered tile list. Lead image stays on imageUrl;
    companions and media ride links in display order. */
export function applyOldeGalleryOrder(
  existingLinks: OldeLink[],
  gallery: OldeGalleryItem[],
  currentText: string,
): {
  imageUrl: string | null
  imageUrls: string[]
  embedUrls: string[]
  passages: string[]
  links: OldeLink[]
  text: string
} {
  const kept = existingLinks.filter(
    link =>
      !isOldeImageUrl(link.url) &&
      !isOldePlayableUrl(link.url) &&
      !isOldePassageLink(link),
  )
  const imageUrls = gallery.filter((item): item is { type: 'image'; url: string } => item.type === 'image').map(item => item.url)
  const embedUrls = gallery.filter((item): item is { type: 'embed'; url: string } => item.type === 'embed').map(item => item.url)
  const native = gallery.find(item => item.type === 'text' && item.fromNative)
  const passages = gallery
    .filter((item): item is { type: 'text'; text: string } => item.type === 'text')
    .map(item => item.text)
  const ordered: OldeLink[] = []
  for (const item of gallery) {
    if (item.type === 'image') {
      const prev = existingLinks.find(link => link.url === item.url)
      const source = oldeUsableSource(item.source || prev?.source)
      ordered.push({
        ...(prev && isOldeImageUrl(prev.url) ? prev : oldeImageLink(item.url)),
        ...(source ? { source } : {}),
      })
      continue
    }
    if (item.type === 'embed') {
      ordered.push(existingLinks.find(link => link.url === item.url) ?? oldeEmbedLink(item.url))
      continue
    }
    ordered.push(
      oldePassageLink(
        item.text,
        ordered.filter(isOldePassageLink).length,
      ),
    )
  }
  return {
    imageUrl: imageUrls[0] || null,
    imageUrls,
    embedUrls,
    passages,
    links: [...kept, ...ordered],
    text: native ? native.text : currentText,
  }
}

function parseGalleryOrderInput(value: unknown): OldeGalleryItem[] | null {
  if (!Array.isArray(value)) return null
  const out: OldeGalleryItem[] = []
  for (const row of value) {
    if (!row || typeof row !== 'object') continue
    const rec = row as Record<string, unknown>
    const type = rec.type
    if (type === 'image' && typeof rec.url === 'string' && rec.url.trim()) {
      const source = oldeUsableSource(rec.source)
      out.push({
        type: 'image',
        url: rec.url.trim(),
        ...(source ? { source } : {}),
      })
      continue
    }
    if (type === 'embed' && typeof rec.url === 'string' && rec.url.trim()) {
      out.push({ type: 'embed', url: rec.url.trim() })
      continue
    }
    if (type === 'text' && typeof rec.text === 'string' && rec.text.trim()) {
      out.push({
        type: 'text',
        text: rec.text.trim(),
        ...(rec.fromNative === true ? { fromNative: true } : {}),
      })
    }
  }
  return out.length ? out : null
}

export { parseGalleryOrderInput }

/** Leftover prose after the urls are lifted out. */
export function stripOldeUrls(text: string): string {
  return text.replace(URL_IN_TEXT, ' ').replace(/\s+/g, ' ').trim()
}

/** Put any link URLs that aren't already in the prose back into it. */
export function appendMissingOldeUrls(prose: string, links: OldeLink[]): string {
  const have = new Set(extractOldeUrls(prose))
  const extra = links.map(link => link.url).filter(url => !have.has(url))
  if (!extra.length) return prose
  return [prose.trim(), ...extra].filter(Boolean).join('\n')
}

function parseOldeTweet(value: unknown): OldeTweet | null {
  if (!value || typeof value !== 'object') return null
  const rec = value as Record<string, unknown>
  const text = typeof rec.text === 'string' ? rec.text.trim() : ''
  const handle = typeof rec.handle === 'string' ? rec.handle.replace(/^@/, '').trim() : ''
  if (!text || !handle) return null
  const video =
    typeof rec.video === 'string' && isOldeTweetVideoUrl(rec.video) ? rec.video : null
  const poster =
    typeof rec.poster === 'string' && isOldeImageUrl(rec.poster)
      ? oldeNormalizePictureUrl(rec.poster)
      : null
  const photos = Array.isArray(rec.photos)
    ? [...new Set(
        rec.photos
          .filter((url): url is string => typeof url === 'string')
          .map(url => oldeNormalizePictureUrl(url))
          .filter(url => url && isOldeImageUrl(url)),
      )]
    : []
  return {
    text,
    handle,
    name: typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : handle,
    avatar:
      typeof rec.avatar === 'string' && /^https?:\/\//i.test(rec.avatar) ? rec.avatar : null,
    ...(video ? { video } : {}),
    ...(poster ? { poster } : {}),
    ...(photos.length ? { photos } : {}),
  }
}

function parseOldeChat(value: unknown): OldeChat | null {
  if (!value || typeof value !== 'object') return null
  const rec = value as Record<string, unknown>
  const question = typeof rec.question === 'string' ? rec.question.trim() : ''
  const answer = typeof rec.answer === 'string' ? rec.answer.trim() : ''
  if (!question || !answer) return null
  return {
    question,
    answer,
    model: typeof rec.model === 'string' && rec.model.trim() ? rec.model.trim() : 'ChatGPT',
    title: typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : null,
  }
}

function parseOldeInstagram(value: unknown): OldeInstagram | null {
  if (!value || typeof value !== 'object') return null
  const rec = value as Record<string, unknown>
  const handle = oldeInstagramUsername(rec.handle)
  const name =
    typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : handle
  const avatar =
    typeof rec.avatar === 'string' && /^https?:\/\//i.test(rec.avatar.trim())
      ? oldeNormalizePictureUrl(rec.avatar)
      : null
  if (!handle && !avatar) return null
  return { handle, name: name || handle, avatar }
}

function parseOldePage(value: unknown): OldePage | null {
  if (!value || typeof value !== 'object') return null
  const rec = value as Record<string, unknown>
  const text = typeof rec.text === 'string' ? rec.text.trim() : ''
  return text ? { text } : null
}

/** Stored companions on a quote. No length cap: queue galleries keep
    every picture as a link row, and a 32-clip used to drop extras. */
export function parseOldeLinks(value: unknown): OldeLink[] {
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return []
    }
  }
  if (!Array.isArray(value)) return []
  const out: OldeLink[] = []
  for (const row of value) {
    if (!row || typeof row !== 'object') continue
    const rec = row as Record<string, unknown>
    const url = typeof rec.url === 'string' ? rec.url.trim() : ''
    if (!/^https?:\/\//i.test(url)) continue
    let host = typeof rec.host === 'string' ? rec.host.replace(/^www\./, '') : ''
    if (!host) {
      try {
        host = new URL(url).hostname.replace(/^www\./, '')
      } catch {
        host = ''
      }
    }
    const kind = KINDS.has(rec.kind as OldeLink['kind']) ? (rec.kind as OldeLink['kind']) : 'card'
    const tweet = parseOldeTweet(rec.tweet)
    const instagram = parseOldeInstagram(rec.instagram)
    const chat = parseOldeChat(rec.chat)
    const page = parseOldePage(rec.page)
    const xProfile = parseOldeXProfile(rec.xProfile)
    const tumblr = parseOldeTumblr(rec.tumblr)
    out.push({
      url,
      host,
      kind,
      title: typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : null,
      description:
        typeof rec.description === 'string' && rec.description.trim()
          ? rec.description.trim()
          : null,
      image:
        typeof rec.image === 'string' && rec.image.trim()
          ? oldeNormalizePictureUrl(rec.image)
          : null,
      ...(typeof rec.creator === 'string' && rec.creator.trim()
        ? { creator: rec.creator.trim() }
        : {}),
      ...(tweet ? { tweet } : {}),
      ...(instagram ? { instagram } : {}),
      ...(chat ? { chat } : {}),
      ...(page ? { page } : {}),
      ...(xProfile ? { xProfile } : {}),
      ...(tumblr ? { tumblr } : {}),
      ...(oldeUsableSource(rec.source) ? { source: oldeUsableSource(rec.source)! } : {}),
    })
  }
  return out
}

export function quoteHasLinks(quote: { links?: unknown } | null | undefined): boolean {
  return parseOldeLinks(quote?.links).length > 0
}

export function quoteMedia(
  quote: { imageUrl?: string | null; links?: unknown } | null | undefined,
): 'image' | 'links' | 'text' {
  if (quote && oldeQuotePictures(quote).length) return 'image'
  if (quoteHasLinks(quote)) return 'links'
  return 'text'
}

/* ─── Kinds ── pictures file as Images; known desks (X, Chat, Spotify,
   YouTube, Amazon, Instagram, PDF) win on URL; any other link lands in
   ?? instead of disappearing into .txt. A poster can overrule the sniff
   from the edit form — that override rides Quote.kind. ─────────── */

export const OLDE_KINDS = [
  'words',
  'images',
  'video',
  'music',
  'radio',
  'tweets',
  'pdf',
  'chat',
  'amazon',
  'instagram',
  'xusers',
  'tumblr',
  'wikipedia',
  'websites',
  'gif',
] as const
export type OldeKind = (typeof OLDE_KINDS)[number]

const OLDE_KIND_LABELS: Record<OldeKind, string> = {
  words: '.txt',
  pdf: '.pdf',
  chat: '.chat',
  music: '.spotify',
  radio: 'vvorldwide',
  video: '.youtube',
  images: '.jpg',
  tweets: '.x',
  amazon: '.amazon',
  instagram: '.instagram',
  xusers: 'Profiles',
  tumblr: 'Tumblr',
  wikipedia: 'Wikipedia',
  websites: 'www',
  gif: 'GIF',
}

export function isOldeKind(value: unknown): value is OldeKind {
  return typeof value === 'string' && (OLDE_KINDS as readonly string[]).includes(value)
}

export function oldeKindLabel(kind: OldeKind): string {
  return OLDE_KIND_LABELS[kind]
}

/** hostname matches `host` exactly or as a subdomain (bandcamp artist pages). */
function hostMatches(hostname: string, host: string): boolean {
  return hostname === host || hostname.endsWith(`.${host}`)
}

/** Music platforms — checked BEFORE video so music.youtube.com files as music. */
const MUSIC_HOSTS = [
  'music.youtube.com',
  'spotify.com',
  'soundcloud.com',
  'bandcamp.com',
  'music.apple.com',
  'tidal.com',
  'mixcloud.com',
  'last.fm',
]

const VIDEO_HOSTS = [
  'youtube.com',
  'youtu.be',
  'vimeo.com',
  'tiktok.com',
  'twitch.tv',
  'dailymotion.com',
  'instagram.com',
  'instagr.am',
]

function urlHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return ''
  }
}

export function isOldeMusicUrl(url: string): boolean {
  const hostname = urlHostname(url)
  return Boolean(hostname) && MUSIC_HOSTS.some(host => hostMatches(hostname, host))
}

export function isOldeVideoUrl(url: string): boolean {
  const hostname = urlHostname(url)
  if (!hostname) return false
  if (MUSIC_HOSTS.some(host => hostMatches(hostname, host))) return false
  return VIDEO_HOSTS.some(host => hostMatches(hostname, host))
}

const TWEET_HOSTS = ['x.com', 'twitter.com']

/** Any X/Twitter host. A status stays on Tweets; a bare profile is X users. */
export function isOldeTweetUrl(url: string): boolean {
  const hostname = urlHostname(url)
  return Boolean(hostname) && TWEET_HOSTS.some(host => hostMatches(hostname, host))
}

const CHAT_HOSTS = [
  'chatgpt.com',
  'chat.openai.com',
  'chat.com',
  'claude.ai',
  'claude.com',
  'gemini.google.com',
  'grok.com',
  'grok.x.ai',
  'perplexity.ai',
  'copilot.microsoft.com',
]

/** Article pages on any language Wikipedia. Other Wikimedia hosts stay Websites. */
export function isOldeWikipediaUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    if (host !== 'wikipedia.org' && !host.endsWith('.wikipedia.org')) return false
    const slug = parsed.pathname.split('/').filter(Boolean)
    return slug[0]?.toLowerCase() === 'wiki' && Boolean(slug[1])
  } catch {
    return false
  }
}

/** Article name for the Wikipedia card. " - Wikipedia" and the raw slug both work. */
export function oldeWikipediaTitle(link: { url: string; title?: string | null }): string {
  const raw = (link.title || '').replace(/\s+/g, ' ').trim()
  const stripped = raw
    .replace(/\s+[-|–—]\s+wikipedia$/i, '')
    .replace(/^wikipedia\s+[-|–—]\s+/i, '')
    .trim()
  if (stripped && !/^wikipedia$/i.test(stripped)) return stripped
  try {
    const slug = new URL(link.url).pathname.split('/').filter(Boolean)[1] || ''
    const name = decodeURIComponent(slug).replace(/_/g, ' ').trim()
    if (name) return name
  } catch {
    /* slug stays empty */
  }
  return 'Wikipedia'
}

/** Page title for a Websites card. A bare host is the fallback. */
export function oldeWebsiteTitle(link: { url: string; title?: string | null }): string {
  let host = ''
  try {
    host = new URL(link.url).hostname.replace(/^www\./, '')
  } catch {
    host = ''
  }
  const raw = (link.title || '').replace(/\s+/g, ' ').trim()
  if (raw && raw.toLowerCase() !== host.toLowerCase()) return raw
  return host || raw || link.url
}

/** Host and path for a title card, without the scheme or a leading www. */
export function oldeCardUrlLabel(url: string): string {
  let bare = url
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./i, '')
    const path = `${parsed.pathname}${parsed.search}`.replace(/\/$/, '')
    bare = `${host}${path === '/' ? '' : path}`
  } catch {
    bare = url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '')
  }
  if (bare.length <= 28) return bare
  return `${bare.slice(0, 24)}…`
}

/**
 * Public AI-chat URLs (ChatGPT, Claude, Gemini, …). A share link is the
 * found object; the card prints the original question and the start of
 * the answer. `g.co/gemini/…` is Gemini's short share; other g.co links
 * are not chats.
 */
export function isOldeChatUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    const hostname = parsed.hostname.replace(/^www\./, '').toLowerCase()
    if (hostname === 'g.co') return parsed.pathname.toLowerCase().startsWith('/gemini')
    return CHAT_HOSTS.some(host => hostMatches(hostname, host))
  } catch {
    return false
  }
}

const CHAT_GPT_HOSTS = ['chatgpt.com', 'chat.openai.com', 'chat.com']

/**
 * Address-bar conversation URLs (`/c/…`) are private. Only a Share-button
 * link (`/share/…`) can be filed.
 */
export function isOldePrivateChatGptUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    if (!CHAT_GPT_HOSTS.includes(host)) return false
    const segments = parsed.pathname.split('/').filter(Boolean)
    if (segments[0] === 'share' && segments.length >= 2) return false
    return true
  } catch {
    return false
  }
}

export const OLDE_CHAT_UNSHAREABLE =
  'This url is not shareable. (Please click Share and use that link)'

export const OLDE_CHAT_UNSHAREABLE_CODE = 'chat_unshareable'

const AMAZON_HOSTS = ['amazon.com', 'amzn.to', 'a.co']

/** Product pages and Amazon short links. */
export function isOldeAmazonUrl(url: string): boolean {
  const hostname = urlHostname(url)
  if (!hostname) return false
  if (AMAZON_HOSTS.some(host => hostMatches(hostname, host))) return true
  return hostname === 'a.co' || /^amazon\.[a-z.]+$/.test(hostname)
}

/** Fold a book title for catalog lookup — punctuation and case drop out. */
export function oldeWorkTitleKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

function oldeWorkTitleKeys(title: string): string[] {
  const full = oldeWorkTitleKey(title)
  if (!full) return []
  const short = oldeWorkTitleKey(title.split(':')[0] || '')
  return short && short !== full ? [full, short] : [full]
}

/**
 * Kindle library rows store `kindle://https%3A%2F%2Fwww.amazon.com%2Fdp%2F…#hl-N`.
 * Unwrap that (or a plain Amazon URL) to the product page.
 */
export function unwrapOldeKindleUrl(url: string): string | null {
  const trimmed = url.trim()
  const inner = (() => {
    const encoded = trimmed.match(/^kindle:\/\/(.+)$/i)?.[1]
    if (!encoded) return trimmed
    try {
      return decodeURIComponent(encoded)
    } catch {
      return ''
    }
  })()
  const page = inner.split('#')[0].trim()
  if (!page || !isOldeAmazonUrl(page)) return null
  return oldeUsableSource(page)
}

export function oldeAmazonSearchHref(author?: string | null, work?: string | null): string | null {
  const query = [work, author].map(part => (part || '').trim()).filter(Boolean).join(' ')
  if (!query) return null
  return `https://www.amazon.com/s?k=${encodeURIComponent(query)}`
}

export function oldeAmazonHrefFromLinks(links: unknown): string | null {
  for (const link of parseOldeLinks(links)) {
    const fromUrl = unwrapOldeKindleUrl(link.url)
    if (fromUrl) return fromUrl
    const fromSource = link.source ? unwrapOldeKindleUrl(link.source) : null
    if (fromSource) return fromSource
  }
  return null
}

export function oldeAmazonCatalogFromRows(
  rows: Array<{ title?: string | null; url?: string | null }>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const row of rows) {
    const href = unwrapOldeKindleUrl(row.url || '')
    if (!href || !row.title) continue
    for (const key of oldeWorkTitleKeys(row.title)) {
      if (!out[key]) out[key] = href
    }
  }
  return out
}

export function oldeAmazonCatalogHref(
  work: string | null | undefined,
  catalog?: Record<string, string> | null,
): string | null {
  if (!work || !catalog) return null
  for (const key of oldeWorkTitleKeys(work)) {
    if (catalog[key]) return catalog[key]
  }
  return null
}

/** Kindle / Amazon book page: stored ASIN, catalog match, else a title search. */
export function oldeAmazonBookHref(input: {
  links?: unknown
  author?: string | null
  work?: string | null
  catalog?: Record<string, string> | null
}): string | null {
  return (
    oldeAmazonHrefFromLinks(input.links)
    || oldeAmazonCatalogHref(input.work, input.catalog)
    || oldeAmazonSearchHref(input.author, input.work)
  )
}

/** ASIN from a product page or a `kindle://` library row. */
export function oldeAmazonAsin(url: string): string | null {
  const page = unwrapOldeKindleUrl(url) || (isOldeAmazonUrl(url) ? url.split('#')[0].trim() : '')
  if (!page) return null
  const match = page.match(/\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/ASIN|ASIN)\/([A-Z0-9]{10})(?:[/?#]|$)/i)
  return match?.[1] ? match[1].toUpperCase() : null
}

/** Amazon's public product image for an ASIN. Missing covers come back tiny. */
export function oldeAmazonCoverFromUrl(url: string): string | null {
  const asin = oldeAmazonAsin(url)
  return asin ? `https://images-na.ssl-images-amazon.com/images/P/${asin}.01.LZZZZZZZ.jpg` : null
}

function rawOldeLinkUrls(value: unknown): string[] {
  let parsed = value
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value)
    } catch {
      return []
    }
  }
  if (!Array.isArray(parsed)) return []
  const urls: string[] = []
  for (const row of parsed) {
    if (!row || typeof row !== 'object') continue
    const rec = row as { url?: unknown; source?: unknown }
    if (typeof rec.url === 'string' && rec.url.trim()) urls.push(rec.url.trim())
    if (typeof rec.source === 'string' && rec.source.trim()) urls.push(rec.source.trim())
  }
  return urls
}

/** Amazon's ASIN CDN still — often a 1×1 placeholder, never a locked cover. */
export function isOldeAmazonAsinCover(url: string) {
  return /images-na\.ssl-images-amazon\.com\/images\/P\//i.test(url)
}

/** One product per pasted Amazon URL. Highlight fragments do not make a new book. */
function canonicalOldeAmazonPath(url: string): string | null {
  const page = unwrapOldeKindleUrl(url) || (isOldeAmazonUrl(url) ? url.split('#')[0].trim() : '')
  if (!page) return null
  try {
    const parsed = new URL(page)
    const path = parsed.pathname.replace(/\/+$/, '')
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    return `${host}${path}`.toLowerCase()
  } catch {
    return null
  }
}

/**
 * Identity of an Amazon product on a quote: ASIN, else the product path.
 * Plain notes and other desks return null so they are never folded together.
 */
export function oldeAmazonProductKey(quote: { links?: unknown } | null | undefined): string | null {
  if (!quote) return null
  let pathKey: string | null = null
  for (const url of rawOldeLinkUrls(quote.links)) {
    const asin = oldeAmazonAsin(url)
    if (asin) return `asin:${asin}`
    if (!pathKey) pathKey = canonicalOldeAmazonPath(url)
  }
  return pathKey ? `url:${pathKey}` : null
}

type OldeAmazonCollapseQuote = {
  id: number
  userId: string
  createdAt: Date | string
  replyToId?: number | null
  imageUrl?: string | null
  links?: unknown
  work?: { id: number } | null
  repostOf?: {
    imageUrl?: string | null
    links?: unknown
    work?: { id: number } | null
  } | null
}

function oldeAmazonCollapseStamp(quote: OldeAmazonCollapseQuote): number {
  const at = quote.createdAt
  const time = at instanceof Date ? at.getTime() : new Date(at).getTime()
  return Number.isFinite(time) ? time : 0
}

/**
 * Many Kindle highlights of one book are the same paste repeated.
 * Keep the earliest post per person per product. A highlight that shares
 * that book's work, even without its own ASIN, folds in too.
 */
export function oldeCollapseAmazonProducts<T extends OldeAmazonCollapseQuote>(quotes: T[]): T[] {
  const displayOf = (quote: T) => quote.repostOf ?? quote
  const workBucket = (quote: T, workId: number) => `${quote.userId}\0work:${workId}`
  const productByWork = new Map<string, string>()
  for (const quote of quotes) {
    const display = displayOf(quote)
    const product = oldeAmazonProductKey(display)
    const workId = display.work?.id
    if (product && workId && !productByWork.has(workBucket(quote, workId))) {
      productByWork.set(workBucket(quote, workId), product)
    }
  }

  const productOf = (quote: T): string | null => {
    const display = displayOf(quote)
    const direct = oldeAmazonProductKey(display)
    if (direct) return direct
    const workId = display.work?.id
    if (!workId) return null
    const shared = productByWork.get(workBucket(quote, workId))
    if (shared) return shared
    // Kindle highlights often have no stored link. The work is the book.
    const kind = oldeKind(display)
    if (kind !== 'words' && kind !== 'amazon') return null
    return `work:${workId}`
  }

  const keeper = new Map<string, T>()
  for (const quote of quotes) {
    const product = productOf(quote)
    if (!product) continue
    const key = `${quote.userId}\0${product}`
    const prev = keeper.get(key)
    if (!prev) {
      keeper.set(key, quote)
      continue
    }
    const newer = oldeAmazonCollapseStamp(quote) - oldeAmazonCollapseStamp(prev)
    if (newer < 0 || (newer === 0 && quote.id < prev.id)) keeper.set(key, quote)
  }
  const keepIds = new Set([...keeper.values()].map(quote => quote.id))
  return quotes.filter(quote => {
    const display = displayOf(quote)
    const product = productOf(quote)
    if (product) return keepIds.has(quote.id)
    // A passage with no book is not a product, picture or not.
    if (quote.replyToId) return true
    const kind = oldeKind(display)
    if (kind !== 'words' && kind !== 'amazon') return true
    return false
  })
}

/** Product image for an ASIN, ignoring any stored screenshot. */
export function oldeAmazonProductCover(input: {
  href?: string | null
  links?: unknown
}): string | null {
  if (input.href) {
    const fromHref = oldeAmazonCoverFromUrl(input.href)
    if (fromHref) return fromHref
  }
  for (const url of rawOldeLinkUrls(input.links)) {
    const cover = oldeAmazonCoverFromUrl(url)
    if (cover) return cover
  }
  return null
}

/** Stored work image, then an ASIN cover from the book href or packed links. */
/** Unfurled product title and cover, when the quote has no work of its own. */
export function oldeAmazonLinkFace(links: unknown): { title: string; image: string } {
  let title = ''
  let image = ''
  for (const link of parseOldeLinks(links)) {
    if (!isOldeAmazonUrl(link.url)) continue
    if (!title && link.title?.trim()) title = link.title.trim()
    if (!image && link.image?.trim() && !isOldeAmazonAsinCover(link.image)) image = link.image.trim()
  }
  return { title, image }
}

export function oldeAmazonCoverSrc(input: {
  image?: string | null
  href?: string | null
  links?: unknown
}): string | null {
  const stored = (input.image || '').trim()
  if (stored && !isOldeAmazonAsinCover(stored)) return stored
  const linked = oldeAmazonLinkFace(input.links).image
  if (linked) return linked
  if (stored) return stored
  if (input.href) {
    const fromHref = oldeAmazonCoverFromUrl(input.href)
    if (fromHref) return fromHref
  }
  for (const url of rawOldeLinkUrls(input.links)) {
    const cover = oldeAmazonCoverFromUrl(url)
    if (cover) return cover
  }
  return null
}

/** Open Library search used as a last-resort cover hunt in the browser. */
export function oldeOpenLibraryCoverSearch(title: string, author?: string | null): string | null {
  const work = title.trim()
  if (!work) return null
  const query = new URLSearchParams({
    title: work,
    limit: '5',
    fields: 'cover_i,title,author_name',
  })
  const who = (author || '').trim()
  if (who) query.set('author', who)
  return `https://openlibrary.org/search.json?${query}`
}

const INSTAGRAM_HOSTS = ['instagram.com', 'instagr.am']

export function isOldeInstagramUrl(url: string): boolean {
  const hostname = urlHostname(url)
  return Boolean(hostname) && INSTAGRAM_HOSTS.some(host => hostMatches(hostname, host))
}

const INSTAGRAM_PATH_RESERVED = new Set([
  'p', 'reel', 'reels', 'tv', 'stories', 'explore', 'accounts', 'direct', 'about', 'legal',
])

/** Instagram screen name — letters, digits, period, underscore. */
export function oldeInstagramUsername(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim().replace(/^@/, '') : ''
  if (!raw || INSTAGRAM_PATH_RESERVED.has(raw.toLowerCase())) return ''
  return /^[A-Za-z0-9._]{1,30}$/.test(raw) ? raw : ''
}

/** Handle from a profile or /user/p/code permalink. Empty for /p/code with no user. */
export function oldeInstagramHandle(rawUrl: string): string {
  if (!isOldeInstagramUrl(rawUrl)) return ''
  try {
    const parts = new URL(rawUrl).pathname.split('/').filter(Boolean)
    if (!parts.length) return ''
    if (INSTAGRAM_PATH_RESERVED.has(parts[0].toLowerCase())) return ''
    return oldeInstagramUsername(parts[0])
  } catch {
    return ''
  }
}

/** Spotify specifically — other music hosts file under ?? until they get a desk. */
export function isOldeSpotifyUrl(url: string): boolean {
  const hostname = urlHostname(url)
  return Boolean(hostname) && hostMatches(hostname, 'spotify.com')
}

/** Keyless cover fetch — CORS is open. Mosaic uses this when unfurl left no image. */
export function oldeSpotifyOembedUrl(rawUrl: string): string | null {
  if (!isOldeSpotifyUrl(rawUrl)) return null
  return `https://open.spotify.com/oembed?url=${encodeURIComponent(rawUrl)}`
}

export function oldeSpotifyArtwork(
  link: { image?: string | null } | null | undefined,
): string | null {
  const image = link?.image?.trim()
  return image || null
}

/**
 * Playlist, album, or track name. A bare "Spotify" (or "Spotify - Web Player")
 * is the page title when the name never extracted, so it is not a title.
 */
export function oldeSpotifyDisplayTitle(title: string | null | undefined): string {
  const raw = (title || '').replace(/\s+/g, ' ').trim()
  if (/^spotify(?:\s*[|–—:-]\s*web\s+player)?$/i.test(raw)) return ''
  const stripped = raw.replace(/\s*[|–—:-]\s*spotify$/i, '').trim()
  if (!stripped || /^spotify$/i.test(stripped)) return ''
  if (/^(?:open\.)?spotify\.com$/i.test(stripped)) return ''
  return stripped
}

/** Best still for a YouTube permalink: stored unfurl, else maxres by id. */
export function oldeYoutubePoster(
  url: string,
  link?: { image?: string | null } | null,
): string | null {
  const stored = link?.image?.trim()
  if (stored) return stored
  const id = oldeYoutubeVideoId(url)
  return id ? `https://i.ytimg.com/vi/${id}/maxresdefault.jpg` : null
}

/** hqdefault always exists; 4:3 bars get cover-cropped by the tile. */
export function oldeYoutubePosterFallback(url: string): string | null {
  const id = oldeYoutubeVideoId(url)
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null
}

/** YouTube specifically — Vimeo / TikTok / etc. wait in ??. */
export function isOldeYoutubeUrl(url: string): boolean {
  const hostname = urlHostname(url)
  if (!hostname) return false
  if (MUSIC_HOSTS.some(host => hostMatches(hostname, host))) return false
  return hostMatches(hostname, 'youtube.com') || hostMatches(hostname, 'youtu.be')
}

export function oldeChatModelName(url: string): string {
  const hostname = urlHostname(url)
  if (hostname === 'g.co' || hostname.includes('gemini')) return 'Gemini'
  if (hostname.includes('claude')) return 'Claude'
  if (hostname.includes('grok')) return 'Grok'
  if (hostname.includes('perplexity')) return 'Perplexity'
  if (hostname.includes('copilot')) return 'Copilot'
  return 'ChatGPT'
}

/** A document link — path ends in .pdf, or a known paper host. */
export function isOldePdfUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (/\.pdf$/i.test(parsed.pathname)) return true
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    return host === 'arxiv.org' || host.endsWith('.arxiv.org')
  } catch {
    return false
  }
}

/** The numeric status id, when the URL points at one tweet. */
export function oldeTweetId(url: string): string | null {
  if (!isOldeTweetUrl(url)) return null
  try {
    return new URL(url).pathname.match(/\/status(?:es)?\/(\d+)/)?.[1] ?? null
  } catch {
    return null
  }
}

/** Site sections that share the x.com host but are not accounts. */
const X_PROFILE_RESERVED = new Set([
  'home',
  'explore',
  'search',
  'i',
  'intent',
  'share',
  'compose',
  'settings',
  'messages',
  'notifications',
  'hashtag',
  'jobs',
  'tos',
  'privacy',
  'login',
  'signup',
  'download',
])

/**
 * Screen name when the URL is exactly one X account
 * (`x.com/Plinz`), not a status, search, or intent.
 */
export function oldeXProfileHandle(url: string): string | null {
  if (!isOldeTweetUrl(url) || oldeTweetId(url)) return null
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean)
    if (parts.length !== 1) return null
    const handle = parts[0]
    if (!/^[A-Za-z0-9_]{1,15}$/.test(handle)) return null
    if (X_PROFILE_RESERVED.has(handle.toLowerCase())) return null
    return handle
  } catch {
    return null
  }
}

function parseOldeXProfile(value: unknown): OldeXProfile | null {
  if (!value || typeof value !== 'object') return null
  const rec = value as Record<string, unknown>
  const handle = typeof rec.handle === 'string' ? rec.handle.trim() : ''
  if (!/^[A-Za-z0-9_]{1,15}$/.test(handle)) return null
  return {
    handle,
    name: typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : handle,
    bio: typeof rec.bio === 'string' && rec.bio.trim() ? rec.bio.trim() : null,
    avatar: typeof rec.avatar === 'string' && rec.avatar.trim() ? rec.avatar.trim() : null,
    location: typeof rec.location === 'string' && rec.location.trim() ? rec.location.trim() : null,
  }
}

/** Data attributes the X-users grid reads off a thread node. */
export function oldeXUserAttrs(
  quote: { kind?: string | null; imageUrl?: string | null; links?: unknown } | null | undefined,
): {
  'data-olde-x-handle'?: string
  'data-olde-x-name'?: string
  'data-olde-x-bio'?: string
  'data-olde-x-face'?: string
  'data-olde-x-place'?: string
  'data-olde-x-url'?: string
} {
  if (!quote || oldeKind(quote) !== 'xusers') return {}
  const link = parseOldeLinks(quote.links).find(row => oldeXProfileHandle(row.url))
  if (!link) return {}
  const handle = link.xProfile?.handle || oldeXProfileHandle(link.url)
  if (!handle) return {}
  return {
    'data-olde-x-handle': handle,
    'data-olde-x-name': link.xProfile?.name || link.title || handle,
    'data-olde-x-bio': link.xProfile?.bio || '',
    'data-olde-x-face': link.xProfile?.avatar || '',
    'data-olde-x-place': link.xProfile?.location || '',
    'data-olde-x-url': `https://x.com/${handle}`,
  }
}

/**
 * Blog name when the URL is the Tumblr itself (home or /archive),
 * not a single post.
 */
export function oldeTumblrBlog(url: string): string | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    const parts = parsed.pathname.split('/').filter(Boolean)
    const postAt = parts.findIndex(part => part === 'post' || part === 'posts')
    if (postAt >= 0 && /^\d{8,}$/.test(parts[postAt + 1] || '')) return null
    if (host === 'tumblr.com' && /^\d{8,}$/.test(parts[1] || '')) return null
    let name = ''
    if (host.endsWith('.tumblr.com')) {
      name = host.slice(0, -'.tumblr.com'.length)
      if (!name || name.includes('.') || name === 'www' || name === 'assets' || name === 'static' || name === 'api') {
        return null
      }
      if (parts.length === 0) return name
      if (parts.length === 1 && parts[0] === 'archive') return name
      return null
    }
    if (host === 'tumblr.com' && parts.length === 1 && /^[A-Za-z0-9-]{1,32}$/.test(parts[0])) {
      return parts[0]
    }
    return null
  } catch {
    return null
  }
}

function parseOldeTumblr(value: unknown): OldeTumblr | null {
  if (!value || typeof value !== 'object') return null
  const rec = value as Record<string, unknown>
  const name = typeof rec.name === 'string' ? rec.name.trim() : ''
  if (!/^[A-Za-z0-9-]{1,32}$/.test(name)) return null
  const images = Array.isArray(rec.images)
    ? rec.images.filter((item): item is string => typeof item === 'string' && /^https?:\/\//i.test(item.trim())).map(item => item.trim()).slice(0, OLDE_TUMBLR_COLLECTION)
    : []
  return {
    name,
    title: typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : name,
    description: typeof rec.description === 'string' && rec.description.trim() ? rec.description.trim() : null,
    avatar: typeof rec.avatar === 'string' && rec.avatar.trim() ? rec.avatar.trim() : null,
    images,
  }
}

/** Data attributes the Tumblr grid reads off a thread node. */
export function oldeTumblrAttrs(
  quote: { kind?: string | null; imageUrl?: string | null; links?: unknown } | null | undefined,
): {
  'data-olde-t-name'?: string
  'data-olde-t-title'?: string
  'data-olde-t-bio'?: string
  'data-olde-t-images'?: string
  'data-olde-t-url'?: string
} {
  if (!quote || oldeKind(quote) !== 'tumblr') return {}
  const link = parseOldeLinks(quote.links).find(row => oldeTumblrBlog(row.url))
  if (!link) return {}
  const name = link.tumblr?.name || oldeTumblrBlog(link.url)
  if (!name) return {}
  return {
    'data-olde-t-name': name,
    'data-olde-t-title': link.tumblr?.title || link.title || name,
    'data-olde-t-bio': link.tumblr?.description || '',
    'data-olde-t-images': (link.tumblr?.images ?? []).slice(0, OLDE_TUMBLR_COLLECTION).join(' '),
    'data-olde-t-url': `https://${name}.tumblr.com/`,
  }
}

/** Stable id for one X still so `name=small` and `name=orig` collapse. */
export function oldeTweetPhotoKey(url: string): string {
  try {
    const parsed = new URL(oldeNormalizePictureUrl(url))
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    if (host === 'pbs.twimg.com' || host.endsWith('.twimg.com')) {
      const media = parsed.pathname.match(/\/media\/([^./]+)/)
      if (media) return `tw:${media[1]}`
    }
    parsed.hash = ''
    parsed.search = ''
    return parsed.toString()
  } catch {
    return url
  }
}

/** Ask X's CDN for the original file, not the embed widget's small cut. */
export function oldeTweetPhotoUrl(url: string): string {
  const raw = url.trim()
  if (!raw) return ''
  if (!/pbs\.twimg\.com\/media\//i.test(raw)) return raw
  if (/[?&]name=/.test(raw)) return raw.replace(/([?&]name=)[^&]+/i, '$1orig')
  if (/:(?:small|medium|large|thumb|orig)$/i.test(raw)) {
    return raw.replace(/:(?:small|medium|large|thumb|orig)$/i, ':orig')
  }
  return raw.includes('?') ? `${raw}&name=orig` : `${raw}?name=orig`
}

/** Same still across `name=small` / `name=orig` and mirrored copies. */
export function oldePicturesMatch(a: string, b: string): boolean {
  const left = oldeNormalizePictureUrl(a)
  const right = oldeNormalizePictureUrl(b)
  if (!left || !right) return false
  if (left === right) return true
  if (oldeTweetPhotoKey(left) === oldeTweetPhotoKey(right)) return true
  const rightKeys = new Set(oldePictureIdentityKeys(right))
  return oldePictureIdentityKeys(left).some(key => rightKeys.has(key))
}

/** Gallery leads plus stills that only live on a tweet extract. */
export function oldeQuoteMediaPictures(
  quote: { imageUrl?: string | null; links?: unknown },
): string[] {
  const seen = new Set<string>()
  const urls: string[] = []
  const add = (raw: string | null | undefined) => {
    const url = typeof raw === 'string' ? raw.trim() : ''
    if (!url || !isOldeImageUrl(url)) return
    const key = oldeTweetPhotoKey(url)
    if (seen.has(key)) return
    seen.add(key)
    urls.push(url)
  }
  for (const url of oldeQuotePictures(quote)) add(url)
  for (const link of parseOldeLinks(quote.links)) {
    for (const photo of link.tweet?.photos ?? []) add(photo)
    for (const photo of link.tumblr?.images ?? []) add(photo)
    add(link.image)
  }
  return urls
}

function dedupeFeatureStills(urls: Array<string | null | undefined>): string[] {
  const out: string[] = []
  for (const raw of urls) {
    const url = typeof raw === 'string' ? raw.trim() : ''
    if (!url || !isOldeImageUrl(url)) continue
    if (out.some(have => oldePicturesMatch(have, url))) continue
    out.push(url)
  }
  return out
}

/**
 * Pictures for a post permalink. A tweet carousel stays the photo set
 * (not the stacked mosaic cell, and not the small preview duplicate).
 * One YouTube poster is the still when the post has no gallery.
 * A Spotify cover stays a plate so the permalink can carry the shelf
 * reflection and hover.
 */
export function oldePostFeatureStills(
  quote: { imageUrl?: string | null; links?: unknown },
): string[] {
  const links = parseOldeLinks(quote.links).filter(link => !isOldePassageLink(link))
  for (const link of links) {
    const stills = oldeTweetFaceStills(link)
    if (stills.length) return dedupeFeatureStills(stills)
  }
  const tumblr = dedupeFeatureStills(links.flatMap(link => link.tumblr?.images ?? []))
  if (tumblr.length) return tumblr.slice(0, OLDE_TUMBLR_SHEET)
  if (links.some(link => isOldeInstagramUrl(link.url))) {
    const ig = dedupeFeatureStills([oldeInstagramStill(quote), ...oldeQuotePictures(quote)])
    if (ig.length) return ig
  }
  const spotify = links.some(link => isOldeSpotifyUrl(link.url))
  const pictures = dedupeFeatureStills(oldeQuotePictures(quote))
  if (pictures.length && !spotify) return pictures
  for (const link of links) {
    if (!link.image || !isOldeImageUrl(link.image)) continue
    if (isOldeYoutubeUrl(link.url)) return [link.image]
  }
  return []
}

function leadPictureAfterDrop(links: OldeLink[]): string | null {
  for (const link of links) {
    const photo = link.tweet?.photos?.[0]
    if (photo) return photo
  }
  const gallery = oldeQuotePictures({ imageUrl: null, links })
  if (gallery[0]) return gallery[0]
  for (const link of links) {
    if (link.image && isOldeImageUrl(link.image)) return link.image
  }
  return null
}

/**
 * Drop one still from a post — a gallery companion or one photo on a
 * tweet — without touching the remaining pictures or the permalink.
 */
export function dropOldeQuotePicture(
  quote: { imageUrl?: string | null; links?: unknown },
  drop: string,
): { imageUrl: string | null; links: OldeLink[]; removed: boolean } {
  const target = oldeNormalizePictureUrl(drop)
  const linksIn = parseOldeLinks(quote.links)
  const currentLead =
    typeof quote.imageUrl === 'string' ? oldeNormalizePictureUrl(quote.imageUrl) : ''
  if (!target) {
    return { imageUrl: currentLead || null, links: linksIn, removed: false }
  }
  let removed = false
  let imageUrl = currentLead
  if (imageUrl && oldePicturesMatch(imageUrl, target)) {
    imageUrl = ''
    removed = true
  }
  const links = linksIn
    .map(link => {
      let next = { ...link }
      if (next.tweet?.photos?.length) {
        const photos = next.tweet.photos.filter(url => {
          if (oldePicturesMatch(url, target)) {
            removed = true
            return false
          }
          return true
        })
        if (photos.length !== next.tweet.photos.length) {
          if (photos.length) {
            next = { ...next, tweet: { ...next.tweet, photos } }
          } else {
            const { photos: _omit, ...tweet } = next.tweet
            next = { ...next, tweet }
          }
        }
      }
      if (next.image && oldePicturesMatch(next.image, target)) {
        next = { ...next, image: null }
        removed = true
      }
      if (next.tumblr?.images?.length) {
        const images = next.tumblr.images.filter(url => {
          if (oldePicturesMatch(url, target)) {
            removed = true
            return false
          }
          return true
        })
        if (images.length !== next.tumblr.images.length) {
          next = { ...next, tumblr: { ...next.tumblr, images } }
        }
      }
      const remaining = next.tweet?.photos ?? []
      if (remaining.length) {
        const imageStillHere =
          next.image != null && remaining.some(photo => oldePicturesMatch(photo, next.image!))
        if (!imageStillHere) next = { ...next, image: remaining[0] }
      }
      return next
    })
    .filter(link => {
      if (isOldeImageUrl(link.url) && oldePicturesMatch(link.url, target)) {
        removed = true
        return false
      }
      return true
    })
  if (!imageUrl) imageUrl = leadPictureAfterDrop(links) ?? ''
  return { imageUrl: imageUrl || null, links, removed }
}

/**
 * Swap one square on a Tumblr card for the next picture in reserve.
 * The reserve is everything past the shown block. The incoming picture
 * takes the same slot; the outgoing one goes to the back of the queue,
 * so repeated presses cycle through the whole collection and nothing
 * is thrown away.
 */
export function replaceOldeTumblrPicture(
  quote: { links?: unknown },
  swap: string,
): { links: OldeLink[]; incoming: string | null; replaced: boolean } {
  const target = oldeNormalizePictureUrl(swap)
  let incoming: string | null = null
  let replaced = false
  const links = parseOldeLinks(quote.links).map(link => {
    const images = link.tumblr?.images
    if (replaced || !images?.length) return link
    const index = images.findIndex(url => oldePicturesMatch(url, target))
    if (index < 0 || index >= OLDE_TUMBLR_SHEET) return link
    if (images.length <= OLDE_TUMBLR_SHEET) return link
    const next = [...images]
    const [fresh] = next.splice(OLDE_TUMBLR_SHEET, 1)
    const [outgoing] = next.splice(index, 1, fresh)
    next.push(outgoing)
    incoming = fresh
    replaced = true
    return { ...link, tumblr: { ...link.tumblr!, images: next } }
  })
  return { links, incoming, replaced }
}

export function isOldeTweetVideoStill(url: string): boolean {
  return /\/(?:tweet_video_thumb|ext_tw_video_thumb|amplify_video_thumb)\//i.test(url)
}

function pushTweetPhoto(out: Map<string, string>, raw: unknown, type?: unknown) {
  if (type === 'video' || type === 'animated_gif') return
  const url = typeof raw === 'string' ? raw.trim() : ''
  if (!url || !isOldeImageUrl(url) || isOldeTweetVideoStill(url)) return
  if (/profile_images/i.test(url)) return
  const upgraded = oldeTweetPhotoUrl(url)
  const key = oldeTweetPhotoKey(upgraded)
  if (!out.has(key)) out.set(key, upgraded)
}

function collectTweetPhotos(data: unknown, out: Map<string, string>) {
  if (!data || typeof data !== 'object') return
  const rec = data as Record<string, unknown>
  const media = rec.mediaDetails
  if (Array.isArray(media)) {
    for (const item of media) {
      if (!item || typeof item !== 'object') continue
      const detail = item as Record<string, unknown>
      pushTweetPhoto(
        out,
        detail.media_url_https || detail.media_url || detail.mediaUrlHttps,
        detail.type,
      )
    }
  }
  const photos = rec.photos
  if (Array.isArray(photos)) {
    for (const item of photos) {
      if (typeof item === 'string') pushTweetPhoto(out, item)
      else if (item && typeof item === 'object') {
        const photo = item as Record<string, unknown>
        pushTweetPhoto(out, photo.url || photo.media_url_https, photo.type)
      }
    }
  }
  const fx = rec.tweet && typeof rec.tweet === 'object'
    ? (rec.tweet as Record<string, unknown>).media
    : rec.media
  if (fx && typeof fx === 'object') {
    const pack = fx as Record<string, unknown>
    for (const list of [pack.photos, pack.all]) {
      if (!Array.isArray(list)) continue
      for (const item of list) {
        if (!item || typeof item !== 'object') continue
        const photo = item as Record<string, unknown>
        pushTweetPhoto(out, photo.url || photo.media_url_https, photo.type)
      }
    }
  }
}

/** Parent stills first; quoted-tweet stills follow. Video thumbs stay out. */
export function oldeTweetPhotoUrls(data: unknown): string[] {
  const out = new Map<string, string>()
  if (!data || typeof data !== 'object') return []
  const rec = data as Record<string, unknown>
  collectTweetPhotos(data, out)
  collectTweetPhotos(rec.quoted_tweet ?? rec.quotedTweet, out)
  return [...out.values()]
}

function pushTweetPoster(out: Map<string, string>, raw: unknown) {
  const url = typeof raw === 'string' ? raw.trim() : ''
  if (!url || !isOldeImageUrl(url)) return
  if (/profile_images/i.test(url)) return
  const upgraded = oldeTweetPhotoUrl(url)
  const key = oldeTweetPhotoKey(upgraded) || upgraded
  if (!out.has(key)) out.set(key, upgraded)
}

function collectTweetPosters(data: unknown, out: Map<string, string>) {
  if (!data || typeof data !== 'object') return
  const rec = data as Record<string, unknown>
  const media = rec.mediaDetails
  if (Array.isArray(media)) {
    for (const item of media) {
      if (!item || typeof item !== 'object') continue
      const detail = item as Record<string, unknown>
      if (detail.type !== 'video' && detail.type !== 'animated_gif') continue
      pushTweetPoster(
        out,
        detail.media_url_https || detail.media_url || detail.mediaUrlHttps || detail.poster,
      )
    }
  }
  const fx = rec.tweet && typeof rec.tweet === 'object'
    ? (rec.tweet as Record<string, unknown>).media
    : rec.media
  if (fx && typeof fx === 'object') {
    const pack = fx as Record<string, unknown>
    for (const list of [pack.videos, pack.all]) {
      if (!Array.isArray(list)) continue
      for (const item of list) {
        if (!item || typeof item !== 'object') continue
        const video = item as Record<string, unknown>
        const type = typeof video.type === 'string' ? video.type.toLowerCase() : ''
        if (type && type !== 'video' && type !== 'gif' && type !== 'animated_gif') continue
        pushTweetPoster(out, video.thumbnail_url || video.poster || video.media_url_https)
      }
    }
  }
}

/** Poster stills for native clips — the frames `oldeTweetPhotoUrls` skips. */
export function oldeTweetVideoPosterUrls(data: unknown): string[] {
  const out = new Map<string, string>()
  if (!data || typeof data !== 'object') return []
  const rec = data as Record<string, unknown>
  collectTweetPosters(data, out)
  collectTweetPosters(rec.quoted_tweet ?? rec.quotedTweet, out)
  return [...out.values()]
}

/** The face of a tweet tile: photos, else the clip poster, else the OG image. */
export function oldeTweetFaceStills(link: OldeLink): string[] {
  const tweet = link.tweet
  if (!tweet) return []
  if (tweet.photos?.length) return tweet.photos.filter(url => isOldeImageUrl(url))
  if (tweet.poster && isOldeImageUrl(tweet.poster)) return [tweet.poster]
  if (link.image && isOldeImageUrl(link.image)) return [link.image]
  return []
}

/** Stamp a mirrored clip still onto the matching tweet permalink. */
export function applyOldeTweetPoster(
  links: OldeLink[],
  url: string,
  poster: string,
): OldeLink[] {
  const id = oldeTweetId(url)
  const still = poster.trim()
  if (!id || !still) return links
  let changed = false
  const next = links.map(link => {
    if (oldeTweetId(link.url) !== id || !link.tweet) return link
    if (link.tweet.poster === still) return link
    changed = true
    return {
      ...link,
      image: link.image || still,
      tweet: { ...link.tweet, poster: still },
    }
  })
  return changed ? next : links
}

/** Progressive mp4s on X's video CDN — playable in a <video>, not a page. */
export function isOldeTweetVideoUrl(url: string): boolean {
  const hostname = urlHostname(url)
  if (!hostname) return false
  if (hostname !== 'video.twimg.com' && !hostname.endsWith('.video.twimg.com')) return false
  try {
    return /\.mp4(?:$|\?)/i.test(new URL(url).pathname)
  } catch {
    return false
  }
}

/** X/Twitter hosts — not "outside" content when they ride along on a tweet. */
export function isOldeTweetSelfUrl(url: string): boolean {
  const hostname = urlHostname(url)
  if (!hostname) return false
  return (
    hostname === 't.co' ||
    hostname === 'pic.twitter.com' ||
    hostMatches(hostname, 'x.com') ||
    hostMatches(hostname, 'twitter.com') ||
    hostMatches(hostname, 'twimg.com') ||
    hostMatches(hostname, 'pscp.tv')
  )
}

function coerceOutboundUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(youtu\.be|youtube\.com|m\.youtube\.com|music\.youtube\.com|open\.spotify\.com|vimeo\.com|soundcloud\.com|instagram\.com|instagr\.am)\//i.test(
          trimmed,
        )
      ? `https://${trimmed}`
      : null
  if (!withScheme) return null
  try {
    const parsed = new URL(withScheme)
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    if (
      host === 'youtu.be'
      || host === 'youtube.com'
      || host === 'm.youtube.com'
      || host === 'music.youtube.com'
      || host === 'youtube-nocookie.com'
    ) {
      const id = oldeYoutubeVideoId(parsed.toString())
      return id ? `https://www.youtube.com/watch?v=${id}` : null
    }
    if (/[…]|\.{3}/.test(parsed.toString())) return null
    parsed.hash = ''
    return parsed.toString()
  } catch {
    return null
  }
}

function pushTweetOutbound(out: Set<string>, raw: unknown) {
  if (typeof raw !== 'string') return
  const url = coerceOutboundUrl(raw)
  if (!url || isOldeTweetSelfUrl(url)) return
  out.add(url)
}

function walkTweetUrlEntities(entities: unknown, out: Set<string>) {
  if (!entities || typeof entities !== 'object') return
  const urls = (entities as { urls?: unknown }).urls
  if (!Array.isArray(urls)) return
  for (const row of urls) {
    if (!row || typeof row !== 'object') continue
    const item = row as Record<string, unknown>
    pushTweetOutbound(out, item.expanded_url)
    pushTweetOutbound(out, item.unwound_url)
    pushTweetOutbound(out, item.expandedUrl)
    pushTweetOutbound(out, item.display_url)
    pushTweetOutbound(out, item.displayUrl)
  }
}

function walkTweetCard(card: unknown, out: Set<string>) {
  if (!card || typeof card !== 'object') return
  const rec = card as Record<string, unknown>
  pushTweetOutbound(out, rec.url)
  const bindings = rec.binding_values
  if (!bindings || typeof bindings !== 'object') return
  for (const value of Object.values(bindings as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue
    const binding = value as Record<string, unknown>
    pushTweetOutbound(out, binding.string_value)
  }
}

/**
 * Outside links attached to a tweet — YouTube cards, expanded t.co
 * destinations, quoted-tweet media. X's own permalinks stay out.
 */
export function oldeTweetOutboundUrls(data: unknown): string[] {
  const out = new Set<string>()
  if (!data || typeof data !== 'object') return []
  const rec = data as Record<string, unknown>
  walkTweetUrlEntities(rec.entities, out)
  const legacy = rec.legacy
  if (legacy && typeof legacy === 'object') {
    walkTweetUrlEntities((legacy as Record<string, unknown>).entities, out)
  }
  walkTweetCard(rec.card, out)
  const quoted = rec.quoted_tweet ?? rec.quotedTweet
  if (quoted && typeof quoted === 'object') {
    walkTweetUrlEntities((quoted as Record<string, unknown>).entities, out)
    walkTweetCard((quoted as Record<string, unknown>).card, out)
  }
  return [...out]
}

function collectTweetVideoVariants(node: unknown, out: Array<{ bitrate: number; url: string }>) {
  if (!node || typeof node !== 'object') return
  const rec = node as Record<string, unknown>
  const variants = rec.variants
  if (!Array.isArray(variants)) return
  for (const row of variants) {
    if (!row || typeof row !== 'object') continue
    const item = row as Record<string, unknown>
    const type = String(item.content_type ?? item.type ?? '')
    const src = typeof item.src === 'string' ? item.src : typeof item.url === 'string' ? item.url : ''
    if (!src || !/mp4/i.test(type) || !isOldeTweetVideoUrl(src)) continue
    const bitrate = typeof item.bitrate === 'number' ? item.bitrate : 0
    out.push({ bitrate, url: src })
  }
}

function tweetVideoRank(row: { bitrate: number; url: string }): number {
  if (row.bitrate > 0) return row.bitrate
  const dim = row.url.match(/\/(\d+)x(\d+)\//)
  if (!dim) return 0
  return Number(dim[1]) * Number(dim[2])
}

function pickBestTweetVideo(found: Array<{ bitrate: number; url: string }>): string | null {
  if (!found.length) return null
  let bestUrl = found[0].url
  let bestRank = tweetVideoRank(found[0])
  for (const row of found.slice(1)) {
    const rank = tweetVideoRank(row)
    if (rank > bestRank) {
      bestRank = rank
      bestUrl = row.url
    }
  }
  return bestUrl
}

function walkTweetOwnVideos(node: unknown, out: Array<{ bitrate: number; url: string }>) {
  if (!node || typeof node !== 'object') return
  const rec = node as Record<string, unknown>
  collectTweetVideoVariants(rec.video, out)
  const media = rec.mediaDetails
  if (!Array.isArray(media)) return
  for (const item of media) {
    if (!item || typeof item !== 'object') continue
    const detail = item as Record<string, unknown>
    collectTweetVideoVariants(detail.video_info, out)
    collectTweetVideoVariants(detail.videoInfo, out)
  }
}

/**
 * Highest-bitrate native mp4 on a syndication tweet payload.
 * Photos and HLS playlists stay out; YouTube cards are extraUrls, not this.
 */
export function oldeTweetNativeVideoUrl(data: unknown): string | null {
  const own: Array<{ bitrate: number; url: string }> = []
  walkTweetOwnVideos(data, own)
  const fromOwn = pickBestTweetVideo(own)
  if (fromOwn) return fromOwn
  if (!data || typeof data !== 'object') return null
  const rec = data as Record<string, unknown>
  const quoted = rec.quoted_tweet ?? rec.quotedTweet
  const nested: Array<{ bitrate: number; url: string }> = []
  walkTweetOwnVideos(quoted, nested)
  return pickBestTweetVideo(nested)
}

/** oEmbed HTML: the visible youtu.be / youtube.com text on a t.co anchor. */
export function oldeTweetOutboundUrlsFromHtml(html: string): string[] {
  const out = new Set<string>()
  const tag = /<a\b[^>]*>([\s\S]*?)<\/a>/gi
  let match: RegExpExecArray | null
  while ((match = tag.exec(html))) {
    const inner = match[1].replace(/<[^>]+>/g, '').trim()
    pushTweetOutbound(out, inner)
  }
  return [...out]
}

/**
 * Which category an entry files under: the poster's explicit override first,
 * then the picture, then the link sniff. Known desks (X, Chat, Spotify,
 * YouTube, Amazon, Instagram, PDF, Wikipedia) win; any other page lands
 * in Websites instead of disappearing into .txt.
 */
export function oldeQuoteIsInstagramReel(
  quote: { links?: unknown } | null | undefined,
): boolean {
  return parseOldeLinks(quote?.links).some(link => oldeInstagramShortcode(link.url)?.type === 'reel')
}

export function oldeQuoteHasSocialVideo(
  quote: { links?: unknown } | null | undefined,
): boolean {
  return oldeQuoteIsInstagramReel(quote)
}

/** Photos riding with a clip — those stay on X / Instagram, not YouTube. */
export function oldeQuoteHasCompanionPictures(
  quote: { imageUrl?: string | null; links?: unknown } | null | undefined,
): boolean {
  if (!quote) return false
  const links = parseOldeLinks(quote.links)
  if (links.some(link => (link.tweet?.photos?.length ?? 0) > 0)) return true
  const reelStill = oldeInstagramStill(quote)
  const pictures = oldeQuotePictures(quote).filter(url => url !== reelStill)
  return oldeStripVideoPosters(pictures, oldePlayableUrls(quote)).length > 0
}

export function oldeKind(
  quote: { kind?: string | null; imageUrl?: string | null; links?: unknown } | null | undefined,
): OldeKind {
  const links = parseOldeLinks(quote?.links).filter(link => !isOldePassageLink(link))
  // A tweet with a YouTube embed belongs on YouTube. Native X clips
  // (animated, film, amplify) stay on X.
  if (links.some(link => oldeYoutubeVideoId(link.url))) return 'video'
  // A stored `video` kind from the old "tweet clip → YouTube" rule
  // should not pin native X film on the YouTube desk.
  if (
    isOldeKind(quote?.kind)
    && quote.kind !== 'video'
    && quote.kind !== 'websites'
    && quote.kind !== 'images'
    && quote.kind !== 'gif'
    && quote?.kind !== 'other'
  ) return quote.kind
  // A status is the found object even when it drags other links along.
  // A bare profile is its own folder — checked before the host-wide tweet rule.
  if (links.some(link => oldeTweetId(link.url))) return 'tweets'
  if (links.some(link => oldeXProfileHandle(link.url))) return 'xusers'
  if (links.some(link => isOldeTweetUrl(link.url))) return 'tweets'
  if (links.some(link => oldeTumblrBlog(link.url))) return 'tumblr'
  if (links.some(link => isOldeInstagramUrl(link.url))) return 'instagram'
  if (
    isOldeKind(quote?.kind)
    && quote.kind !== 'websites'
    && quote.kind !== 'images'
    && quote.kind !== 'gif'
    && quote?.kind !== 'other'
  ) return quote.kind
  if (links.some(link => isOldeChatUrl(link.url))) return 'chat'
  if (links.some(link => isOldeAmazonUrl(link.url))) return 'amazon'
  if (links.some(link => isOldePdfUrl(link.url))) return 'pdf'
  if (links.some(link => isOldeSpotifyUrl(link.url))) return 'music'
  if (links.some(link => isOldeWikipediaUrl(link.url))) return 'wikipedia'
  if (links.some(link => isVvorldwideUrl(link.url))) return 'radio'
  const pageLinks = links.filter(link => !isOldeImageUrl(link.url))
  const raster = quote ? oldeExplicitRasterUrls(quote) : []
  const stills = raster.filter(url => !isOldeExplicitGifFileUrl(url))
  // A lone .gif file is the GIF folder. .jpg / .jpeg / .png (and a gif mixed
  // in with them) are JPG. Extensionless CDN stills and format= flags stay
  // off both desks — they are not a file you can open.
  if (raster.length && pageLinks.length === 0) {
    if (stills.length === 0) return 'gif'
    return 'images'
  }
  if (pageLinks.length) return 'websites'
  if (quote && oldeQuotePictures(quote).length) return 'words'
  if (links.length) return 'websites'
  return 'words'
}

/**
 * Mosaic / visual-internet: pictures, players, and tweet/instagram stills.
 * Plain quotes and text-only tweets stay out.
 */
export function oldeQuoteIsVisual(
  quote: { kind?: string | null; imageUrl?: string | null; links?: unknown } | null | undefined,
): boolean {
  if (!quote) return false
  if (oldeQuotePictures(quote).length) return true
  if (oldePlayableUrls(quote).length) return true
  if (oldeInstagramStill(quote)) return true
  for (const link of parseOldeLinks(quote.links)) {
    if (isOldeInstagramUrl(link.url)) return true
    if (link.tweet?.photos?.length || link.tweet?.video) return true
    if (oldeTweetId(link.url) && link.image && isOldeImageUrl(link.image)) return true
  }
  const kind = oldeKind(quote)
  return kind === 'music' || kind === 'video' || kind === 'images' || kind === 'instagram'
}

/** Newest public id per kind. Quotes must already be newest-first. */
export function oldeLatestIdByKind(
  quotes: Array<{
    id: number
    kind?: string | null
    imageUrl?: string | null
    links?: unknown
    repostOf?: { kind?: string | null; imageUrl?: string | null; links?: unknown } | null
  }>,
): Partial<Record<OldeKind, number>> {
  const latest: Partial<Record<OldeKind, number>> = {}
  for (const quote of quotes) {
    const kind = oldeKind(quote.repostOf ?? quote)
    if (latest[kind] == null) latest[kind] = quote.id
  }
  return latest
}

/** Mosaic types — one desk at a time. Tweets first; Amazon is text. */
export const OLDE_MOSAIC_KINDS = ['tweets', 'instagram', 'music', 'video', 'amazon'] as const
export type OldeMosaicKind = (typeof OLDE_MOSAIC_KINDS)[number]

export function isOldeMosaicKind(kind: string | null | undefined): kind is OldeMosaicKind {
  return Boolean(kind) && (OLDE_MOSAIC_KINDS as readonly string[]).includes(kind)
}

/** Mosaic starts on tweets when no type is picked. */
export function oldeActiveMosaicKind(kind?: string[] | null): OldeMosaicKind {
  const pick = kind?.find(isOldeMosaicKind)
  return pick ?? 'tweets'
}

/** Folders past the first shelf. They file in the record and have their own desk. */
export const OLDE_PAGE_DESKS = ['xusers', 'tumblr', 'chat', 'images', 'pdf', 'wikipedia', 'websites', 'gif', 'radio'] as const

/** Fixed folder order, three shelves (5 + 5 + 4). */
export const OLDE_DOCK_KIND_ORDER: OldeKind[] = [
  ...OLDE_MOSAIC_KINDS,
  'tumblr',
  'xusers',
  'chat',
  'wikipedia',
  'images',
  'websites',
  'radio',
  'pdf',
  'gif',
]

/**
 * Folders with a post lead, newest update first. Empty folders stay in
 * OLDE_DOCK_KIND_ORDER at the end. Counts alone do not reshuffle the row.
 */
export function oldeDockKindOrder(
  _counts: Partial<Record<string, number>> = {},
  updated: Partial<Record<string, number>> = {},
): OldeKind[] {
  const used: OldeKind[] = []
  const unused: OldeKind[] = []
  for (const kind of OLDE_DOCK_KIND_ORDER) {
    const at = updated[kind]
    if (typeof at === 'number' && Number.isFinite(at)) used.push(kind)
    else unused.push(kind)
  }
  used.sort((a, b) => {
    const delta = (updated[b] ?? 0) - (updated[a] ?? 0)
    if (delta !== 0) return delta
    return OLDE_DOCK_KIND_ORDER.indexOf(a) - OLDE_DOCK_KIND_ORDER.indexOf(b)
  })
  return [...used, ...unused]
}
export type OldePageDesk = OldeMosaicKind | (typeof OLDE_PAGE_DESKS)[number]

export function isOldePageDesk(kind: string | null | undefined): kind is OldePageDesk {
  return isOldeMosaicKind(kind) || (OLDE_PAGE_DESKS as readonly string[]).includes(kind || '')
}

/** Which folder a `?kind=` list is asking for. Empty means the tweets desk. */
export function oldePageDesk(kinds: string[]): OldePageDesk {
  for (const desk of OLDE_PAGE_DESKS) {
    if (kinds.includes(desk)) return desk
  }
  return oldeActiveMosaicKind(kinds)
}

/** Kinds a folder page should keep. Amazon also carries plain text. */
export function oldeMosaicQueryKinds(kinds: string[]): OldeKind[] {
  const desk = oldePageDesk(kinds)
  if (desk === 'amazon') return oldeMosaicFilterKinds('amazon')
  return [desk]
}

/** Amazon desk also carries plain text notes (the old .txt pile). */
export function oldeMosaicFilterKinds(kind: OldeMosaicKind): OldeKind[] {
  return kind === 'amazon' ? ['amazon', 'words'] : [kind]
}

export function oldeMosaicKindMatches(unitKind: string | null | undefined, kind: OldeMosaicKind): boolean {
  if (kind === 'amazon') return unitKind === 'amazon' || unitKind === 'words'
  return unitKind === kind
}

function quoteHasMosaicPlatform(quote: { links?: unknown }): boolean {
  return parseOldeLinks(quote.links).some(
    link =>
      (isOldeTweetUrl(link.url) && !oldeXProfileHandle(link.url))
      || isOldeInstagramUrl(link.url)
      || isOldeYoutubeUrl(link.url)
      || isOldeSpotifyUrl(link.url),
  )
}

/** Amazon/text mosaic: a highlight card, not talk/queue with no passage. */
export function oldeQuoteHasMosaicText(quote: {
  text?: string | null
  replyToId?: string | number | null
  author?: unknown
  citation?: unknown
  links?: unknown
} | null | undefined): boolean {
  if (!quote) return false
  const isComment = Boolean(quote.replyToId) && !quote.author && !quote.citation
  if (isComment) return false
  if ((quote.text || '').trim()) return true
  if (oldePassageTexts(quote).some(text => Boolean(text.trim()))) return true
  // A pasted product is a card even when the note has no highlight.
  return Boolean(oldeAmazonProductKey(quote))
}

/** Mosaic wall: visual posts from X / Instagram / YouTube / Spotify. */
export function oldeQuoteIsMosaicVisual(
  quote: { kind?: string | null; imageUrl?: string | null; links?: unknown } | null | undefined,
): boolean {
  if (!quote || !oldeQuoteIsVisual(quote)) return false
  return isOldeMosaicKind(oldeKind(quote)) || quoteHasMosaicPlatform(quote)
}

/** A display name worth keeping when it is not just the handle. */
function oldeSourceAlias(display: string | null | undefined, handle: string) {
  const shown = (display || '').replace(/\s+/g, ' ').trim()
  const bare = shown.replace(/@/g, '').trim().toLowerCase()
  const user = handle.replace(/@/g, '').trim().toLowerCase()
  if (!bare || !user || bare === user) return ''
  return shown
}

/** Twitter / Instagram / Spotify / YouTube account that carried the post — not a derived author. */
export function oldeQuoteSocialSource(
  quote: { links?: unknown } | null | undefined,
): { slug: string; name: string; face: string; alias?: string } | null {
  if (!quote) return null
  for (const link of parseOldeLinks(quote.links)) {
    const handle = link.tweet?.handle?.replace(/^@/, '').trim()
    if (!handle) continue
    const alias = oldeSourceAlias(link.tweet?.name, handle)
    return {
      slug: handle.toLowerCase(),
      name: `@${handle}`,
      // Platform mark is its own hover badge. Empty until the extract
      // carries the account photo — never the x.com favicon.
      face: link.tweet?.avatar || '',
      ...(alias ? { alias } : {}),
    }
  }
  for (const link of parseOldeLinks(quote.links)) {
    if (!isOldeInstagramUrl(link.url)) continue
    const handle = link.instagram?.handle || oldeInstagramHandle(link.url)
    const alias = handle ? oldeSourceAlias(link.instagram?.name, handle) : ''
    return {
      slug: (handle || 'instagram').toLowerCase(),
      name: handle ? `@${handle}` : (link.instagram?.name || 'instagram'),
      // Permalink stills live on `link.image` — never use those as the
      // source face or the hover mark is a miniature of the photo itself.
      // Empty until the account extract lands: the Instagram favicon is
      // not a stand-in (it used to flash on every mosaic still).
      face: link.instagram?.avatar || '',
      ...(alias ? { alias } : {}),
    }
  }
  for (const link of parseOldeLinks(quote.links)) {
    if (!isOldeSpotifyUrl(link.url)) continue
    // Page title is often just "Spotify" when the artist never extracted.
    const name = (link.creator || '').trim()
    if (!name) continue
    return {
      slug: name.toLowerCase().replace(/\s+/g, '-'),
      name,
      face:
        link.image && isOldeImageUrl(link.image)
          ? link.image
          : oldeFaviconSrc('https://open.spotify.com', 64),
    }
  }
  for (const link of parseOldeLinks(quote.links)) {
    if (!isOldeYoutubeUrl(link.url)) continue
    const name = (link.creator || link.title || 'YouTube').trim()
    return {
      slug: name.toLowerCase().replace(/\s+/g, '-'),
      name,
      // Watch thumbs live on `link.image` — same trap as Instagram stills.
      face: oldeFaviconSrc('https://www.youtube.com', 64),
    }
  }
  return null
}

/** Mosaic desk a filed kind belongs on. Plain text rides with Kindle. */
export function oldeMosaicDeskOf(kind: OldeKind): OldeMosaicKind | null {
  if (kind === 'amazon' || kind === 'words') return 'amazon'
  if (isOldeMosaicKind(kind)) return kind
  return null
}

export type OldeSourceCredit = {
  slug: string
  name: string
  face: string
  desk: OldePageDesk
  /** Display name when it is not the handle, so search can find either. */
  alias?: string
}

/** Artist or channel named on a Spotify or YouTube link. A tweet that
 *  merely shared the clip is not the source. */
function oldePlatformArtist(
  quote: { links?: unknown },
  desk: 'music' | 'video',
): { slug: string; name: string; face: string } | null {
  for (const link of parseOldeLinks(quote.links)) {
    const match = desk === 'music' ? isOldeSpotifyUrl(link.url) : isOldeYoutubeUrl(link.url)
    if (!match) continue
    const name = (link.creator || '').trim()
    if (!name || !oldeSourceNameIsPerson(name)) continue
    return {
      slug: name.toLowerCase().replace(/\s+/g, '-'),
      name,
      face: desk === 'music' && link.image && isOldeImageUrl(link.image)
        ? link.image
        : oldeFaviconSrc(desk === 'music' ? 'https://open.spotify.com' : 'https://www.youtube.com', 64),
    }
  }
  return null
}

function oldeSourceNameIsPerson(name: string) {
  const bare = name.replace(/^@/, '').trim().toLowerCase()
  return bare.length > 1 && !['spotify', 'youtube', 'playlist', 'various artists', 'unknown'].includes(bare)
}

/**
 * Who a post is credited to. X and Instagram are the account. Spotify and
 * YouTube are the artist or channel on the link. Everything else is the
 * extracted author (the musician, writer, painter), never the member who filed it.
 */
export function oldeQuoteSourceCredit(
  quote: {
    kind?: string | null
    imageUrl?: string | null
    links?: unknown
    author?: { name?: string | null; slug?: string | null; imageUrl?: string | null } | null
  } | null | undefined,
): OldeSourceCredit | null {
  if (!quote) return null
  const kind = oldeKind(quote)
  const desk: OldePageDesk | null = kind === 'words' ? 'amazon' : isOldePageDesk(kind) ? kind : null
  if (!desk) return null
  if (desk === 'music' || desk === 'video') {
    const artist = oldePlatformArtist(quote, desk)
    if (artist) return { ...artist, desk }
  } else if (desk === 'tweets' || desk === 'instagram' || desk === 'xusers') {
    const social = oldeQuoteSocialSource(quote)
    if (!social?.slug) return null
    return {
      slug: social.slug,
      name: social.name,
      face: social.face,
      desk,
      ...(social.alias ? { alias: social.alias } : {}),
    }
  }
  const name = quote.author?.name?.trim() || ''
  const slug = quote.author?.slug?.trim() || ''
  if (!name || !slug) return null
  return {
    slug,
    name,
    face: quote.author?.imageUrl?.trim() || '',
    desk,
  }
}

export function oldeLinkTitle(link: OldeLink): string {
  if (link.title) return link.title
  try {
    return new URL(link.url).hostname.replace(/^www\./, '')
  } catch {
    return link.host || link.url
  }
}

const CHAT_WINDOW_NOISE = /^(chatgpt|claude|gemini|grok|perplexity|copilot|microsoft copilot)$/i

/** Conversation name for the mosaic card. Product names and " - ChatGPT" suffixes drop out. */
export function oldeChatWindowTitle(link: {
  url: string
  title?: string | null
  chat?: { title?: string | null; model?: string | null } | null
}): string {
  const raw = (link.chat?.title || link.title || '').replace(/\s+/g, ' ').trim()
  const stripped = raw
    .replace(/^(chatgpt|claude|gemini|grok|perplexity|copilot)\s+[-|–—]\s+/i, '')
    .replace(/\s+[-|–—]\s+(chatgpt|claude|gemini|grok|perplexity|copilot)$/i, '')
    .trim()
  if (stripped && !CHAT_WINDOW_NOISE.test(stripped)) return stripped
  return link.chat?.model?.trim() || oldeChatModelName(link.url)
}

function faviconDomain(urlOrHost: string): string {
  let host = urlOrHost
  try {
    host = urlOrHost.includes('://') ? new URL(urlOrHost).hostname : urlOrHost
  } catch {
    /* keep */
  }
  host = host.replace(/^www\./, '').toLowerCase()
  if (HOST_ALIASES[host]) return HOST_ALIASES[host]
  if (host.endsWith('.youtube.com')) return 'youtube.com'
  if (host.endsWith('.spotify.com')) return 'spotify.com'
  return host
}

export function oldeFaviconSrc(urlOrHost: string, size = 32): string {
  const domain = faviconDomain(urlOrHost)
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=${size}`
}

/** Spotify's OG description ends with the release year ("… · Song · 2026"). */
export function oldeMediaYearFromDescription(description: string | null | undefined): string {
  const match = description?.match(/·\s*((?:19|20)\d{2})\s*$/)
  return match?.[1] ?? ''
}

/**
 * A year already written into the pasted note — "(1537)" or a trailing
 * "· 1982" — so posts keep the year the poster supplied even when the
 * librarian leaves workYear blank. Accepts any plausible year, not just
 * modern ones; Paracelsus is not a Spotify track.
 */
export function oldeYearFromText(text: string | null | undefined): string {
  if (!text) return ''
  const match = text.match(/\((-?\d{1,4}(?:\s*(?:BC|BCE|B\.C\.?))?)\)\s*$/i)
    || text.match(/·\s*(-?\d{1,4}(?:\s*(?:BC|BCE|B\.C\.?))?)\s*$/i)
  if (!match) return ''
  const raw = match[1].trim()
  const bc = /bc|bce|b\.c/i.test(raw)
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n) || n === 0) return ''
  const year = bc || n < 0 ? -Math.abs(n) : Math.abs(n)
  if (year < -4000 || year > 2100) return ''
  if (year < 0) return `${Math.abs(year)} BC`
  if (year < 100 && !bc) return ''
  return String(year)
}

/* ─── Players ── the media rails: a YouTube/Spotify (etc.) link renders its
   actual player inside the card, in the picture's left-column slot. The
   embed src derives from the URL alone, so old posts get players too. ─── */

export type OldeEmbed = {
  src: string
  /** CSS aspect-ratio for video players; audio players use a fixed height. */
  aspect?: string
  height?: number
  /** Sit in the picture slot and crop platform chrome, not the media rail. */
  frame?: 'picture'
}

/** Signed Instagram CDN stills — they 403 when hotlinked and expire. */
export function isOldeInstagramCdnUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
    return host === 'cdninstagram.com' || host.endsWith('.cdninstagram.com')
  } catch {
    return false
  }
}

/** Instagram profile-picture CDN path — not a post still. */
export function isOldeInstagramProfilePic(url: string): boolean {
  return /\/t51\.2885-19\//i.test(url)
}

/** Instagram permalink that still needs its account face fetched. */
export function oldeQuoteInstagramHealLink(
  quote: { links?: unknown } | null | undefined,
): OldeLink | null {
  if (!quote) return null
  for (const link of parseOldeLinks(quote.links)) {
    if (!isOldeInstagramUrl(link.url)) continue
    if (!oldeInstagramShortcode(link.url)) continue
    if (link.instagram?.avatar) continue
    return link
  }
  return null
}

/** Quote-page remirror for a permalink that never got a Cloudinary still. */
export function oldeInstagramStillHref(
  quoteId: number | string | null | undefined,
): string | null {
  const id = Number(quoteId)
  if (!Number.isFinite(id) || id < 1) return null
  return `/api/quotes/instagram-still?id=${id}`
}

/** Stamp a mirrored still onto the matching Instagram permalink. */
export function applyOldeInstagramStill(
  links: OldeLink[],
  url: string,
  image: string,
): OldeLink[] {
  const code = oldeInstagramShortcode(url)?.code
  const still = image.trim()
  if (!code || !still) return links
  let changed = false
  const next = links.map(link => {
    if (oldeInstagramShortcode(link.url)?.code !== code) return link
    if (link.image && isCloudinaryUrl(link.image)) return link
    changed = true
    return { ...link, image: still }
  })
  return changed ? next : links
}

/** Stamp a fetched account face onto the matching Instagram permalink. */
export function applyOldeInstagramExtract(
  links: OldeLink[],
  url: string,
  extract: OldeInstagram,
): OldeLink[] {
  const code = oldeInstagramShortcode(url)?.code
  if (!code) return links
  let changed = false
  const next = links.map(link => {
    if (oldeInstagramShortcode(link.url)?.code !== code) return link
    const prev = link.instagram
    if (prev?.avatar && (prev.handle || !extract.handle)) return link
    changed = true
    return {
      ...link,
      instagram: {
        handle: extract.handle || prev?.handle || '',
        name: extract.name || prev?.name || extract.handle || prev?.handle || '',
        avatar: extract.avatar || prev?.avatar || null,
      },
    }
  })
  return changed ? next : links
}

/** Instagram / Facebook CDN stills the browser cannot hotlink. */
export function isOldeInstagramHotlink(url: string): boolean {
  if (isOldeInstagramCdnUrl(url)) return true
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
    return host === 'fbcdn.net' || host.endsWith('.fbcdn.net')
  } catch {
    return false
  }
}

/** Iframely's Instagram "thumbnail" is a screenshot of the embed widget. */
export function isOldeInstagramWidgetStill(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
    return host === 'iframe.ly'
      || host.endsWith('.iframe.ly')
      || host === 'if-cdn.com'
      || host.endsWith('.if-cdn.com')
  } catch {
    return false
  }
}

function isCloudinaryUrl(url: string): boolean {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase() === 'res.cloudinary.com'
  } catch {
    return false
  }
}

/**
 * A durable photograph for an Instagram permalink — the mirrored
 * Cloudinary copy on imageUrl or the unfurled link preview. Signed
 * CDN stills are skipped; those belong to an embed fallback.
 */
export function oldeInstagramStill(
  quote: { imageUrl?: string | null; links?: unknown },
): string | null {
  const ig = parseOldeLinks(quote.links).find(link => oldeInstagramShortcode(link.url))
  if (!ig) return null
  for (const url of [quote.imageUrl, ig.image]) {
    const value = typeof url === 'string' ? url.trim() : ''
    if (value && isCloudinaryUrl(value)) return value
  }
  return null
}

/** Instagram post / reel / TV shortcode, or null for profiles. */
export function oldeInstagramShortcode(
  rawUrl: string,
): { type: 'p' | 'reel'; code: string; index?: number } | null {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '').toLowerCase()
  if (host !== 'instagram.com' && host !== 'instagr.am') return null
  const match = url.pathname.match(/\/(p|reel|reels|tv)\/([A-Za-z0-9_-]+)/)
  if (!match) return null
  const type = match[1] === 'p' ? 'p' : 'reel'
  const rawIndex = url.searchParams.get('img_index') || url.searchParams.get('imgindex')
  const index = Number.parseInt(rawIndex || '', 10)
  return {
    type,
    code: match[2],
    ...(Number.isFinite(index) && index > 0 ? { index } : {}),
  }
}

/** Canonical permalink, keeping a carousel slide when the paste named one. */
export function oldeInstagramPermalink(rawUrl: string): string | null {
  const instagram = oldeInstagramShortcode(rawUrl)
  if (!instagram) return null
  const path = `https://www.instagram.com/${instagram.type}/${instagram.code}/`
  return instagram.index ? `${path}?img_index=${instagram.index}` : path
}

/**
 * Instagram's own media redirect — the full photograph, not the square
 * OG / oEmbed crop (`stp=c…_s640x640`).
 */
export function oldeInstagramMediaUrl(rawUrl: string): string | null {
  const instagram = oldeInstagramShortcode(rawUrl)
  if (!instagram) return null
  const path = `https://www.instagram.com/${instagram.type}/${instagram.code}/media/?size=l`
  return instagram.index ? `${path}&img_index=${instagram.index}` : path
}

/**
 * Pull a balanced JSON array or object out of an HTML blob. Instagram
 * inlines carousel children as raw JSON inside a script tag.
 */
function extractOldeJsonValue(html: string, start: number): string | null {
  const open = html[start]
  if (open !== '[' && open !== '{') return null
  let depth = 0
  let inString = false
  let escape = false
  for (let i = start; i < html.length; i++) {
    const ch = html[i]
    if (inString) {
      if (escape) {
        escape = false
        continue
      }
      if (ch === '\\') {
        escape = true
        continue
      }
      if (ch === '"') inString = false
      continue
    }
    if (ch === '"') {
      inString = true
      continue
    }
    if (ch === '[' || ch === '{') depth += 1
    else if (ch === ']' || ch === '}') {
      depth -= 1
      if (depth === 0) return html.slice(start, i + 1)
    }
  }
  return null
}

/** Full-frame still for one carousel child. Center-crops (`stp=c…`) lose the photograph. */
function oldeInstagramCandidateUrl(item: unknown): string | null {
  if (!item || typeof item !== 'object') return null
  const rec = item as {
    image_versions2?: { candidates?: Array<{ url?: unknown }> }
    display_uri?: unknown
  }
  const urls = (rec.image_versions2?.candidates ?? [])
    .map(candidate => (typeof candidate?.url === 'string' ? candidate.url : ''))
    .filter(url => url.startsWith('http'))
  const full = urls.find(url => {
    try {
      const stp = new URL(url).searchParams.get('stp') || ''
      return !stp.startsWith('c')
    } catch {
      return false
    }
  })
  if (full) return full
  if (urls[0]) return urls[0]
  return typeof rec.display_uri === 'string' && rec.display_uri.startsWith('http')
    ? rec.display_uri
    : null
}

/**
 * Ordered carousel stills from a post page. `/media/?size=l` ignores
 * `img_index` and always redirects to slide 1; the children live here.
 */
/**
 * Account photo from a profile page. Iframely often returns only the
 * favicon; the page JSON still names `profile_pic_url`.
 */
export function oldeInstagramProfilePicFromHtml(html: string): string | null {
  if (!html) return null
  const decoded = html.replace(/\\u0026/g, '&').replace(/\\\//g, '/')
  let best: { url: string; size: number } | null = null
  for (const match of decoded.matchAll(/profile_pic_url"\s*:\s*"(https:\/\/[^"]+)"/g)) {
    const raw = match[1].replace(/&amp;/g, '&')
    let url: URL
    try {
      url = new URL(raw)
    } catch {
      continue
    }
    const host = url.hostname.replace(/^www\./, '').toLowerCase()
    const onCdn = host.includes('cdninstagram') || host === 'fbcdn.net' || host.endsWith('.fbcdn.net')
    if (!onCdn || !/\/t51\.[0-9]+-19\//.test(url.pathname)) continue
    const box = (url.searchParams.get('stp') || '').match(/s(\d+)x\d+/)
    const size = box ? Number(box[1]) : 0
    if (!best || size > best.size) best = { url: raw, size }
  }
  return best?.url ?? null
}

export function oldeInstagramSlidesFromHtml(html: string): string[] {
  const marker = 'carousel_media":['
  const at = html.indexOf(marker)
  if (at < 0) return []
  const raw = extractOldeJsonValue(html, at + marker.length - 1)
  if (!raw) return []
  let items: unknown
  try {
    items = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(items)) return []
  const slides: string[] = []
  for (const item of items) {
    const url = oldeInstagramCandidateUrl(item)
    if (url) slides.push(url)
  }
  return slides
}

/** 1-based carousel slide, matching Instagram's `img_index`. */
export function oldeInstagramSlideAt(slides: string[], index: number): string | null {
  if (!slides.length || !Number.isFinite(index) || index < 1) return null
  return slides[index - 1] || null
}

/** The playable embed for a URL, or null when the host has no clean player. */
export function oldeEmbedFor(rawUrl: string): OldeEmbed | null {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase()

  // YouTube — a real 11-character id only. Truncated card text is not a second video.
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    const id = oldeYoutubeVideoId(rawUrl)
    return id ? { src: `https://www.youtube-nocookie.com/embed/${id}`, aspect: '16 / 9' } : null
  }

  // Spotify — the compact player; tracks run short, collections taller.
  if (host === 'open.spotify.com') {
    const match = url.pathname.match(
      /^\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/,
    )
    if (match) {
      const [, type, id] = match
      const height = type === 'track' ? 152 : type === 'episode' ? 232 : 352
      return { src: `https://open.spotify.com/embed/${type}/${id}?theme=0`, height }
    }
  }

  // Vimeo
  if (host === 'vimeo.com') {
    const match = url.pathname.match(/^\/(\d+)/)
    if (match) return { src: `https://player.vimeo.com/video/${match[1]}`, aspect: '16 / 9' }
  }

  // SoundCloud — track/set pages only, not profiles.
  if (host === 'soundcloud.com' && url.pathname.split('/').filter(Boolean).length >= 2) {
    return {
      src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(rawUrl)}&color=%23555555&inverse=true`,
      height: 166,
    }
  }

  // Instagram — official embed, cropped to the photograph in the
  // picture slot. hidecaption keeps the iframe shorter so the crop
  // can hide the profile bar without stretching the still.
  const instagram = oldeInstagramShortcode(rawUrl)
  if (instagram) {
    const slide = instagram.index ? `&img_index=${instagram.index}` : ''
    return {
      src: `https://www.instagram.com/${instagram.type}/${instagram.code}/embed/?hidecaption=1${slide}`,
      aspect: instagram.type === 'reel' ? '9 / 16' : '3 / 4',
      frame: 'picture',
    }
  }

  return null
}
