/**
 * Page extracts for mixed-media ingest. A pasted blog/Tumblr URL should
 * file the pictures, caption, and outbound links the page actually carries
 * — not just the OG still.
 */

import {
  canonicalizeOldeImageUrl,
  isOldeAmazonUrl,
  isOldeChatUrl,
  isOldeImageUrl,
  isOldeInstagramUrl,
  isOldeMusicUrl,
  isOldePdfUrl,
  isOldeTweetUrl,
  isOldeVideoUrl,
  oldeImageDedupeKey,
  oldeTumblrBlog,
} from '@/lib/oldeLinks'

const PAGE_IMAGE_MAX = 8
const PAGE_TEXT_MAX = 2000
const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

export type OldePageExtract = {
  text: string
  images: string[]
  urls: string[]
}

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

export function htmlToOldePageText(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<\/div>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

/** Caption before a "Links:" block — those hrefs file as companions. */
export function splitOldePageCaption(text: string): string {
  const cut = text.search(/\n\s*(?:[-–—]\s*){1,3}\n+\s*Links:/i)
  if (cut > 0) return text.slice(0, cut).trim()
  const links = text.search(/\n\s*Links:/i)
  return links > 0 ? text.slice(0, links).trim() : text.trim()
}

/** Tumblr permalink id from /post/123 or tumblr.com/blog/123. */
export function oldeTumblrPostId(url: string): string | null {
  try {
    const parsed = new URL(url)
    const parts = parsed.pathname.split('/').filter(Boolean)
    const postIdx = parts.findIndex(part => part === 'post' || part === 'posts')
    if (postIdx >= 0 && /^\d{8,}$/.test(parts[postIdx + 1] || '')) return parts[postIdx + 1]
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    if (host === 'tumblr.com' && /^\d{8,}$/.test(parts[1] || '')) return parts[1]
    return null
  } catch {
    return null
  }
}

function tumblrApiOrigin(url: string): string | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '')
    if (host === 'tumblr.com') {
      const name = parsed.pathname.split('/').filter(Boolean)[0]
      return name && !/^\d+$/.test(name) ? `https://${name}.tumblr.com` : null
    }
    return `${parsed.protocol}//${parsed.host}`
  } catch {
    return null
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return ''
  }
}

function samePage(pageUrl: string, other: string): boolean {
  try {
    const a = new URL(pageUrl)
    const b = new URL(other)
    if (a.hostname.replace(/^www\./, '') !== b.hostname.replace(/^www\./, '')) return false
    const aPath = a.pathname.replace(/\/+$/, '')
    const bPath = b.pathname.replace(/\/+$/, '')
    return bPath === aPath || bPath.startsWith(`${aPath}/`)
  } catch {
    return false
  }
}

function isPageChromeUrl(pageUrl: string, raw: string): boolean {
  const hostname = hostOf(raw)
  if (!hostname) return true
  if (hostname === 't.co' || hostname === 'assets.tumblr.com' || hostname === 'static.tumblr.com') {
    return true
  }
  if (hostname === 'media.tumblr.com' || hostname.endsWith('.media.tumblr.com')) return true
  if (/avatar_|\/like\/|\/reblog\/|\/login/i.test(raw)) return true
  if (samePage(pageUrl, raw)) return true
  if (hostOf(pageUrl) && hostname === hostOf(pageUrl) && !oldeTumblrPostId(raw)) {
    // Blog chrome on the same host (home, archive) — not a cited link.
    return true
  }
  return false
}

function coercePageUrl(raw: string): string | null {
  const trimmed = decodeEntities(raw.trim())
  if (!trimmed) return null
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.startsWith('//')
      ? `https:${trimmed}`
      : null
  if (!withScheme) return null
  try {
    const parsed = new URL(withScheme)
    parsed.hash = ''
    if (parsed.protocol === 'http:') parsed.protocol = 'https:'
    return parsed.toString()
  } catch {
    return null
  }
}

function pushUnique(out: string[], url: string, pageUrl: string, asImage: boolean) {
  const next = asImage ? canonicalizeOldeImageUrl(url) : url
  if (!next) return
  if (!asImage && isPageChromeUrl(pageUrl, next)) return
  if (asImage && !isOldeImageUrl(next)) return
  const key = asImage ? oldeImageDedupeKey(next) : next
  if (out.some(have => (asImage ? oldeImageDedupeKey(have) : have) === key)) return
  out.push(next)
}

function hrefsFromHtml(html: string, pageUrl: string): string[] {
  const out: string[] = []
  const tag = /<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi
  let match: RegExpExecArray | null
  while ((match = tag.exec(html))) {
    const url = coercePageUrl(match[1])
    if (url) pushUnique(out, url, pageUrl, false)
  }
  return out
}

function jsonLdNodes(html: string): JsonRecord[] {
  const out: JsonRecord[] = []
  const tag = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  let match: RegExpExecArray | null
  while ((match = tag.exec(html))) {
    try {
      const data = JSON.parse(match[1]) as unknown
      const rows = Array.isArray(data) ? data : [data]
      for (const row of rows) {
        if (!isRecord(row)) continue
        if (Array.isArray(row['@graph'])) {
          for (const node of row['@graph']) {
            if (isRecord(node)) out.push(node)
          }
        } else {
          out.push(row)
        }
      }
    } catch {
      /* ignore broken ld+json */
    }
  }
  return out
}

function jsonLdTypes(node: JsonRecord): string[] {
  const type = node['@type']
  if (typeof type === 'string') return [type]
  if (Array.isArray(type)) return type.filter((item): item is string => typeof item === 'string')
  return []
}

function isPostingType(types: string[]): boolean {
  return types.some(type => /^(SocialMediaPosting|BlogPosting)$/i.test(type))
}

function jsonLdImages(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(jsonLdImages)
  if (!isRecord(value)) return []
  if (Array.isArray(value['@list'])) return jsonLdImages(value['@list'])
  if (typeof value.url === 'string') return [value.url]
  return []
}

function photoUrlFromTumblrPhoto(row: unknown): string | null {
  if (!isRecord(row)) return null
  const big =
    (typeof row['photo-url-1280'] === 'string' && row['photo-url-1280'])
    || (typeof row['photo-url-500'] === 'string' && row['photo-url-500'])
    || (typeof row['photo-url-400'] === 'string' && row['photo-url-400'])
  return big ? canonicalizeOldeImageUrl(big) : null
}

export function oldePageFromTumblrApi(data: unknown, pageUrl: string): OldePageExtract | null {
  if (!isRecord(data)) return null
  const posts = Array.isArray(data.posts) ? data.posts : []
  const post = posts.find(isRecord)
  if (!post) return null
  const images: string[] = []
  const photos = Array.isArray(post.photos) ? post.photos : []
  for (const photo of photos) {
    const url = photoUrlFromTumblrPhoto(photo)
    if (url) pushUnique(images, url, pageUrl, true)
  }
  if (!images.length) {
    const lead = photoUrlFromTumblrPhoto(post)
    if (lead) pushUnique(images, lead, pageUrl, true)
  }
  const captionHtml =
    (typeof post['photo-caption'] === 'string' && post['photo-caption'])
    || (typeof post['regular-body'] === 'string' && post['regular-body'])
    || (typeof post['quote-text'] === 'string' && post['quote-text'])
    || ''
  const urls = hrefsFromHtml(captionHtml, pageUrl)
  const text = splitOldePageCaption(htmlToOldePageText(captionHtml)).slice(0, PAGE_TEXT_MAX)
  if (!images.length && !text && !urls.length) return null
  return { text, images: images.slice(0, PAGE_IMAGE_MAX), urls }
}

export function oldePageFromHtml(html: string, pageUrl: string): OldePageExtract | null {
  const images: string[] = []
  const urls: string[] = []
  let text = ''

  for (const node of jsonLdNodes(html)) {
    if (!isPostingType(jsonLdTypes(node))) continue
    for (const image of jsonLdImages(node.image)) {
      const url = coercePageUrl(image)
      if (url) pushUnique(images, url, pageUrl, true)
    }
    if (typeof node.articleBody === 'string' && node.articleBody.trim()) {
      text = splitOldePageCaption(htmlToOldePageText(node.articleBody)).slice(0, PAGE_TEXT_MAX)
    }
  }

  const content =
    html.match(/<section class="content">([\s\S]*?)<\/section>/i)?.[1]
    || html.match(/<div class="body-text">([\s\S]*?)<\/div>/i)?.[1]
    || html.match(/<(?:article|div)[^>]*class="[^"]*\bpost\b[^"]*"[^>]*>([\s\S]*?)<\/(?:article|div)>/i)?.[1]
    || ''
  if (content) {
    for (const url of hrefsFromHtml(content, pageUrl)) pushUnique(urls, url, pageUrl, false)
    if (!text) {
      text = splitOldePageCaption(htmlToOldePageText(content)).slice(0, PAGE_TEXT_MAX)
    }
  }

  const photo = /data-1280=["'](https?:\/\/[^"']+)["']/gi
  let match: RegExpExecArray | null
  while ((match = photo.exec(html))) {
    const url = coercePageUrl(match[1])
    if (url) pushUnique(images, url, pageUrl, true)
  }

  if (!images.length && !text && !urls.length) return null
  return { text, images: images.slice(0, PAGE_IMAGE_MAX), urls }
}

function shouldFetchOldePage(url: string): boolean {
  if (isOldeImageUrl(url) || isOldeTweetUrl(url) || isOldeChatUrl(url)) return false
  if (oldeTumblrBlog(url)) return false
  if (isOldeMusicUrl(url) || isOldeVideoUrl(url) || isOldePdfUrl(url)) return false
  if (isOldeAmazonUrl(url) || isOldeInstagramUrl(url)) return false
  return /^https?:\/\//i.test(url)
}

function parseTumblrApiRead(body: string): unknown {
  const trimmed = body.replace(/^\s*var\s+tumblr_api_read\s*=\s*/i, '').replace(/;\s*$/, '')
  return JSON.parse(trimmed)
}

async function fetchTumblrApi(url: string): Promise<OldePageExtract | null> {
  const id = oldeTumblrPostId(url)
  const origin = tumblrApiOrigin(url)
  if (!id || !origin) return null
  try {
    const response = await fetch(`${origin}/api/read/json?id=${id}&num=1`, {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'text/javascript, application/json' },
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return null
    const body = await response.text()
    return oldePageFromTumblrApi(parseTumblrApiRead(body), url)
  } catch {
    return null
  }
}

async function fetchPageHtml(url: string): Promise<OldePageExtract | null> {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html' },
      signal: AbortSignal.timeout(8000),
      redirect: 'follow',
    })
    if (!response.ok) return null
    const html = await response.text()
    return oldePageFromHtml(html.slice(0, 250_000), url)
  } catch {
    return null
  }
}

/**
 * Pictures, caption, and cited links from a blog/Tumblr post.
 * One hop — extras are resolved separately and do not extract again.
 */
export async function fetchOldePage(url: string): Promise<OldePageExtract | null> {
  if (!shouldFetchOldePage(url)) return null
  const fromApi = await fetchTumblrApi(url)
  if (fromApi && (fromApi.images.length > 1 || fromApi.text || fromApi.urls.length)) {
    return fromApi
  }
  const fromHtml = await fetchPageHtml(url)
  if (!fromHtml) return fromApi
  if (!fromApi) return fromHtml
  return {
    text: fromApi.text || fromHtml.text,
    images: fromApi.images.length ? fromApi.images : fromHtml.images,
    urls: fromApi.urls.length ? fromApi.urls : fromHtml.urls,
  }
}
