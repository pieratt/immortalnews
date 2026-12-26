/**
 * Wvrld — server-side helpers for the quotes app.
 * Client-safe constants/paths live in `oldeTechShared.ts` and are re-exported
 * here so server callers keep a single import.
 *
 * Attribution is deliberately canonical: authors are found-or-created by a
 * normalized slug so "Annie Dillard" typed by two different members lands on
 * the same QuoteAuthor row, and every quote from her accumulates in one place.
 * Works are scoped per author the same way.
 */

import { createHash } from 'crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { iframelyMedia, iframelyThumbnailUrl, resolveZineLink } from '@/lib/embeds'
import { cloudinaryUploadBytes } from '@/lib/cloudinaryUpload'
import {
  applyOldeInstagramStill,
  extractOldeUrls,
  isOldeImageUrl,
  oldeInstagramStill,
  parseOldeLinks,
  isOldeInstagramHotlink,
  isOldeInstagramWidgetStill,
  isOldeMusicUrl,
  isOldeSpotifyUrl,
  isOldeVideoUrl,
  oldeSpotifyDisplayTitle,
  oldeInstagramHandle,
  oldeInstagramMediaUrl,
  oldeInstagramPermalink,
  oldeInstagramShortcode,
  oldeInstagramProfilePicFromHtml,
  oldeInstagramSlideAt,
  oldeInstagramSlidesFromHtml,
  oldeInstagramUsername,
  oldeTweetId,
  canonicalizeOldeImageUrl,
  oldeImageDedupeKey,
  oldeTumblrBlog,
  oldeXProfileHandle,
  OLDE_TUMBLR_COLLECTION,
  type OldeTumblr,
  type OldeXProfile,
  oldeTweetOutboundUrls,
  oldeTweetOutboundUrlsFromHtml,
  oldeTweetNativeVideoUrl,
  oldeTweetPhotoUrls,
  oldeTweetVideoPosterUrls,
  applyOldeTweetPoster,
  type OldeLink,
  type OldeTweet,
} from '@/lib/oldeLinks'
import { vvorldwideStationFromUrl } from '@/lib/vvorldwide'
import { fetchOldeTweetPhotos, fetchOldeTweetPoster } from '@/lib/oldeTweetMedia'
import { fetchOldeChat } from '@/lib/oldeChatShare'
import { fetchOldePage } from '@/lib/oldePageExtract'
import { cookies } from 'next/headers'
import {
  ATTRIBUTION_MAX,
  isOldeUploadUrl,
  OLDE_UPLOAD_FOLDER,
  OLDE_INDEX_COOKIE,
  OLDE_VIEW_COOKIE,
  QUOTE_WORK_KINDS,
  oldePrimaryCreator,
  oldeResolveIndex,
  oldeResolveView,
  oldeSlugify,
  parseOldeYear,
  type OldePageView,
} from '@/lib/oldeTechShared'

export * from '@/lib/oldeTechShared'
export * from '@/lib/oldeLinks'

export async function oldePageView(query?: string): Promise<OldePageView> {
  return oldeResolveView(query, (await cookies()).get(OLDE_VIEW_COOKIE)?.value)
}

export async function oldeIndexOpen(forced: boolean): Promise<boolean> {
  return oldeResolveIndex(forced, (await cookies()).get(OLDE_INDEX_COOKIE)?.value)
}

function cleanLine(input: unknown, max: number) {
  if (typeof input !== 'string') return ''
  return input.replace(/\s+/g, ' ').trim().slice(0, max)
}

export type ResolvedAttribution = {
  authorId: number | null
  workId: number | null
}

/**
 * Find-or-create the QuoteAuthor / QuoteWork rows for a submission.
 * Empty author means an unattributed quote; a work requires an author.
 */
export async function resolveAttribution(input: {
  authorName?: unknown
  workTitle?: unknown
  workKind?: unknown
  workYear?: unknown
}): Promise<ResolvedAttribution> {
  // One source page per PRIMARY creator — translators, editors, and
  // co-listed commentators never mint their own QuoteAuthor.
  const authorName = oldePrimaryCreator(cleanLine(input.authorName, ATTRIBUTION_MAX))
  if (!authorName) return { authorId: null, workId: null }

  const authorSlug = oldeSlugify(authorName)
  if (!authorSlug) return { authorId: null, workId: null }

  const author = await prisma.quoteAuthor.upsert({
    where: { slug: authorSlug },
    update: {},
    create: { name: authorName, slug: authorSlug },
  })

  const workTitle = cleanLine(input.workTitle, ATTRIBUTION_MAX)
  if (!workTitle) return { authorId: author.id, workId: null }

  const workSlug = oldeSlugify(workTitle)
  if (!workSlug) return { authorId: author.id, workId: null }

  const rawKind = cleanLine(input.workKind, 24).toLowerCase()
  const kind = (QUOTE_WORK_KINDS as readonly string[]).includes(rawKind) ? rawKind : null
  const year = parseOldeYear(input.workYear)

  const work = await prisma.quoteWork.upsert({
    where: { authorId_slug: { authorId: author.id, slug: workSlug } },
    // Backfill kind/year when a later poster knows more than the first one did.
    update: {
      ...(kind ? { kind } : {}),
      ...(year ? { year } : {}),
    },
    create: { authorId: author.id, title: workTitle, slug: workSlug, kind, year },
  })

  return { authorId: author.id, workId: work.id }
}

/** Which of these quotes has the viewer already commended? */
export async function viewerLikedQuoteIds(
  userId: string | null | undefined,
  quoteIds: number[],
): Promise<Set<number>> {
  if (!userId || !quoteIds.length) return new Set()
  const rows = await prisma.quoteLike.findMany({
    where: { userId, quoteId: { in: quoteIds } },
    select: { quoteId: true },
  })
  return new Set(rows.map(row => row.quoteId))
}

/** Which of these quotes has the viewer already reposted? */
export async function viewerRepostedQuoteIds(
  userId: string | null | undefined,
  quoteIds: number[],
): Promise<Set<number>> {
  if (!userId || !quoteIds.length) return new Set()
  const rows = await prisma.quote.findMany({
    where: { userId, repostOfId: { in: quoteIds } },
    select: { repostOfId: true },
  })
  return new Set(rows.map(row => row.repostOfId!))
}

/**
 * Pull an image URL's bytes onto our Cloudinary (hotlinks rot; uploads are
 * ours). Returns null when the URL isn't actually an image or won't fetch —
 * used for link previews, tweet avatars, and pasted image-URL posts alike.
 */
export async function mirrorOldeImage(url: string): Promise<string | null> {
  try {
    const hotlink = isOldeInstagramHotlink(url)
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Wvrld/1.0 (link preview)',
        ...(hotlink ? { Referer: 'https://www.instagram.com/' } : {}),
      },
      signal: AbortSignal.timeout(15_000),
    })
    const mime = response.headers.get('content-type') || ''
    if (!response.ok || !mime.startsWith('image/')) return null
    const bytes = Buffer.from(await response.arrayBuffer())
    const hash = createHash('sha256').update(bytes).digest('hex')
    const uploaded = await cloudinaryUploadBytes(bytes, mime, hash, OLDE_UPLOAD_FOLDER)
    return uploaded.secureUrl
  } catch {
    return null
  }
}

/* ─── Tweet extracts ── the body of the tweet and who said it, pulled at
   post time so the card can print the words instead of a blank link row.
   X's syndication CDN needs no key; oEmbed is the fallback (no avatar). ── */

/** The token X's own embed widget derives from the status id. */
function tweetSyndicationToken(id: string): string {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '')
}

/** Trailing t.co media/self links are widget artifacts, not tweet words. */
function cleanTweetText(text: string): string {
  return text
    .replace(/(?:\s*https:\/\/t\.co\/\w+)+\s*$/i, '')
    .replace(/\r\n/g, '\n')
    .trim()
}

function decodeTweetEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

type OldeTweetPack = {
  tweet: OldeTweet
  extraUrls: string[]
  photoUrls: string[]
}

async function syndicationTweet(
  id: string,
): Promise<OldeTweetPack | null> {
  try {
    const response = await fetch(
      `https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${tweetSyndicationToken(id)}`,
      {
        headers: { 'User-Agent': 'Wvrld/1.0 (tweet extract)' },
        signal: AbortSignal.timeout(8000),
      },
    )
    if (!response.ok) return null
    const data = (await response.json()) as {
      text?: string
      user?: { name?: string; screen_name?: string; profile_image_url_https?: string }
    }
    const text = cleanTweetText(data.text ?? '')
    const handle = data.user?.screen_name?.trim() ?? ''
    if (!text || !handle) return null
    // The API hands back the 48px `_normal` cut; ask for the 400px one.
    const avatar = data.user?.profile_image_url_https?.replace(/_normal(\.\w+)$/, '_400x400$1') ?? null
    const video = oldeTweetNativeVideoUrl(data)
    const photoUrls = oldeTweetPhotoUrls(data)
    const poster = oldeTweetVideoPosterUrls(data)[0] || null
    return {
      tweet: {
        text,
        handle,
        name: data.user?.name?.trim() || handle,
        avatar,
        ...(video ? { video } : {}),
        ...(poster ? { poster } : {}),
        ...(photoUrls.length ? { photos: photoUrls } : {}),
      },
      extraUrls: oldeTweetOutboundUrls(data),
      photoUrls,
    }
  } catch {
    return null
  }
}

/** oEmbed fallback: text + names survive, but there is no avatar here. */
async function oembedTweet(url: string): Promise<OldeTweetPack | null> {
  try {
    const response = await fetch(
      `https://publish.twitter.com/oembed?url=${encodeURIComponent(url)}&omit_script=true&dnt=true`,
      { signal: AbortSignal.timeout(8000) },
    )
    if (!response.ok) return null
    const data = (await response.json()) as {
      author_name?: string
      author_url?: string
      html?: string
    }
    const handle = data.author_url?.match(/(?:twitter|x)\.com\/([^/?#]+)/i)?.[1] ?? ''
    const paragraph = data.html?.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? ''
    const text = cleanTweetText(
      decodeTweetEntities(paragraph.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')),
    )
    if (!text || !handle) return null
    return {
      tweet: { text, handle, name: data.author_name?.trim() || handle, avatar: null },
      extraUrls: oldeTweetOutboundUrlsFromHtml(data.html ?? ''),
      photoUrls: [],
    }
  } catch {
    return null
  }
}

function sharperXAvatar(url: string | null | undefined): string | null {
  const raw = url?.trim()
  if (!raw) return null
  return raw.replace('_normal.', '_400x400.')
}

/** Name, bio, and avatar for a bare x.com profile. */
async function fetchOldeXProfile(url: string): Promise<OldeXProfile | null> {
  const handle = oldeXProfileHandle(url)
  if (!handle) return null
  try {
    const response = await fetch(`https://api.fxtwitter.com/${encodeURIComponent(handle)}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0',
      },
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return { handle, name: handle, bio: null, avatar: null, location: null }
    const data = (await response.json()) as {
      user?: {
        screen_name?: string
        name?: string
        description?: string
        avatar_url?: string
        location?: string
      }
    }
    const user = data.user
    if (!user) return { handle, name: handle, bio: null, avatar: null, location: null }
    return {
      handle: user.screen_name?.trim() || handle,
      name: user.name?.trim() || handle,
      bio: user.description?.trim() || null,
      avatar: sharperXAvatar(user.avatar_url),
      location: user.location?.trim() || null,
    }
  } catch {
    return { handle, name: handle, bio: null, avatar: null, location: null }
  }
}

function tumblrText(value: string): string {
  return value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

function tumblrPicture(html: string): string | null {
  const srcset = html.match(/srcset=["']([^"']+)["']/i)?.[1]
  if (srcset) {
    const urls = srcset.split(',').map(part => part.trim().split(/\s+/)[0]).filter(url => /^https?:\/\//i.test(url))
    const pick = urls.find(url => /\/s640x/.test(url)) || urls.find(url => /\/s500x/.test(url)) || urls.at(-1)
    if (pick && !/avatar_/i.test(pick)) return pick
  }
  const src = html.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i)?.[1]
  return src && !/avatar_/i.test(src) ? src : null
}

function tumblrPostPictures(post: Record<string, unknown>): string[] {
  const urls: string[] = []
  const push = (raw: unknown) => {
    if (typeof raw !== 'string' || !/^https?:\/\//i.test(raw) || /avatar_/i.test(raw)) return
    urls.push(canonicalizeOldeImageUrl(raw))
  }
  const photos = post.photos
  if (Array.isArray(photos)) {
    for (const photo of photos) {
      if (!photo || typeof photo !== 'object') continue
      const rec = photo as Record<string, unknown>
      push(rec['photo-url-1280'] || rec['photo-url-500'] || rec['photo-url-400'])
    }
  }
  push(post['photo-url-1280'] || post['photo-url-500'] || post['photo-url-400'])
  const html = [
    typeof post['regular-body'] === 'string' ? post['regular-body'] : '',
    typeof post['photo-caption'] === 'string' ? post['photo-caption'] : '',
  ].join(' ')
  const fromHtml = tumblrPicture(html)
  if (fromHtml) push(fromHtml)
  return urls
}

/** Title and a stack of recent pictures for a Tumblr blog, not one post. */
export async function fetchOldeTumblrBlog(url: string): Promise<OldeTumblr | null> {
  const name = oldeTumblrBlog(url)
  if (!name) return null
  const bare = { name, title: name, description: null, avatar: null, images: [] as string[] }
  try {
    // 50 is the read API's ceiling. Text posts carry no picture, so the
    // page has to run past the collection size to fill it.
    const response = await fetch(`https://${name}.tumblr.com/api/read/json?num=50`, {
      headers: { Accept: 'text/javascript, application/json', 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) return { ...bare, avatar: `https://api.tumblr.com/v2/blog/${name}.tumblr.com/avatar/512` }
    const raw = (await response.text()).replace(/^\s*var\s+tumblr_api_read\s*=\s*/i, '').replace(/;\s*$/, '')
    const data = JSON.parse(raw) as {
      tumblelog?: { title?: string; description?: string }
      posts?: Array<Record<string, unknown>>
    }
    const log = data.tumblelog
    const images: string[] = []
    const seen = new Set<string>()
    for (const post of data.posts ?? []) {
      for (const picture of tumblrPostPictures(post)) {
        const key = oldeImageDedupeKey(picture)
        if (seen.has(key)) continue
        seen.add(key)
        images.push(picture)
        if (images.length >= OLDE_TUMBLR_COLLECTION) break
      }
      if (images.length >= OLDE_TUMBLR_COLLECTION) break
    }
    const description = typeof log?.description === 'string' ? tumblrText(log.description).slice(0, 280) : ''
    return {
      name,
      title: (typeof log?.title === 'string' && tumblrText(log.title)) || name,
      description: description || null,
      avatar: `https://api.tumblr.com/v2/blog/${name}.tumblr.com/avatar/512`,
      images,
    }
  } catch {
    return bare
  }
}

async function fetchOldeTweet(
  url: string,
): Promise<OldeTweetPack | null> {
  const id = oldeTweetId(url)
  if (!id) return null
  const syn = await syndicationTweet(id)
  if (syn) return syn
  const oem = await oembedTweet(url)
  if (!oem) return null
  const [photoUrls, poster] = await Promise.all([
    fetchOldeTweetPhotos(url),
    fetchOldeTweetPoster(url),
  ])
  return {
    ...oem,
    photoUrls,
    tweet: {
      ...oem.tweet,
      ...(poster ? { poster } : {}),
      ...(photoUrls.length ? { photos: photoUrls } : {}),
    },
  }
}

/** Native mp4 on a tweet permalink — used to backfill posts saved before extract. */
export async function fetchOldeTweetVideo(url: string): Promise<string | null> {
  const packed = await fetchOldeTweet(url)
  return packed?.tweet.video ?? null
}

const tweetPosterInflight = new Map<number, Promise<string | null>>()

/**
 * Durable Cloudinary still for a quote's native X clip. Old posts stored
 * the mp4 and threw the thumb away; this writes the poster back on.
 */
export async function ensureOldeTweetPoster(quoteId: number): Promise<string | null> {
  const pending = tweetPosterInflight.get(quoteId)
  if (pending) return pending
  const work = (async () => {
    const quote = await prisma.quote.findUnique({
      where: { id: quoteId },
      select: { links: true },
    })
    if (!quote) return null
    const links = parseOldeLinks(quote.links)
    const tweetLink = links.find(link => link.tweet?.video)
    if (!tweetLink?.tweet) return null
    if (tweetLink.tweet.photos?.length) return tweetLink.tweet.photos[0]
    if (tweetLink.tweet.poster) return tweetLink.tweet.poster
    const packed = await fetchOldeTweet(tweetLink.url)
    const raw = packed?.tweet.poster || packed?.tweet.photos?.[0] || tweetLink.image || null
    if (!raw) return null
    const still = (await mirrorOldeImage(raw)) || raw
    const next = applyOldeTweetPoster(links, tweetLink.url, still)
    await prisma.quote.update({
      where: { id: quoteId },
      data: { links: next },
    })
    return still
  })().finally(() => {
    tweetPosterInflight.delete(quoteId)
  })
  tweetPosterInflight.set(quoteId, work)
  return work
}

export { fetchOldeTweetPhotos }

export type OldeInstagramMedia = {
  permalink: string
  images: string[]
  handle: string
  name: string
  avatar: string
  title: string
  text: string
}

async function mirrorOldeImages(urls: string[]): Promise<string[]> {
  const out: string[] = []
  const seen = new Set<string>()
  for (const url of urls) {
    if (!url || seen.has(url)) continue
    seen.add(url)
    const mirrored = await mirrorOldeImage(url)
    if (mirrored) {
      if (seen.has(mirrored)) continue
      seen.add(mirrored)
      out.push(mirrored)
      continue
    }
    if (isOldeInstagramHotlink(url)) continue
    if (!isOldeImageUrl(url)) continue
    out.push(url)
  }
  return out
}

const INSTAGRAM_PAGE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  // Without these, Instagram serves a shell that has no carousel children.
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Upgrade-Insecure-Requests': '1',
}

/** Account photo baked into a post or profile page. */
async function fetchOldeInstagramProfilePicFromPage(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: INSTAGRAM_PAGE_HEADERS,
      signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) return null
    return oldeInstagramProfilePicFromHtml(await response.text())
  } catch {
    return null
  }
}

/** Account photo from the profile page when Iframely only returned favicons. */
async function fetchOldeInstagramProfilePic(handle: string): Promise<string | null> {
  const bare = handle.replace(/^@/, '').trim()
  if (!bare || bare.toLowerCase() === 'instagram') return null
  try {
    return fetchOldeInstagramProfilePicFromPage(
      `https://www.instagram.com/${encodeURIComponent(bare)}/`,
    )
  } catch {
    return null
  }
}

/** Carousel stills from the post page. `/media/?size=l` always returns slide 1. */
async function fetchOldeInstagramSlides(code: { type: 'p' | 'reel'; code: string }): Promise<string[]> {
  try {
    const response = await fetch(`https://www.instagram.com/${code.type}/${code.code}/`, {
      headers: INSTAGRAM_PAGE_HEADERS,
      signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) return []
    return oldeInstagramSlidesFromHtml(await response.text())
  } catch {
    return []
  }
}

/** Cover still (and extra Iframely stills) plus handle/avatar for a pasted IG permalink. */
export async function fetchOldeInstagramMedia(url: string): Promise<OldeInstagramMedia | null> {
  const code = oldeInstagramShortcode(url)
  if (!code) return null
  const permalink = oldeInstagramPermalink(url) || `https://www.instagram.com/${code.type}/${code.code}/`
  const wantsSlide = Boolean(code.index && code.index > 1)
  const fullStill = wantsSlide ? null : oldeInstagramMediaUrl(url)
  const [mirroredFull, media, slides] = await Promise.all([
    fullStill ? mirrorOldeImage(fullStill) : Promise.resolve(null),
    iframelyMedia(permalink),
    wantsSlide ? fetchOldeInstagramSlides(code) : Promise.resolve([] as string[]),
  ])
  const handle = oldeInstagramHandle(url)
    || (media?.authorUrl ? oldeInstagramHandle(media.authorUrl) : '')
    || oldeInstagramUsername(media?.username)
    || oldeInstagramUsername(media?.author)
  let avatar = media?.avatar || ''
  if (handle) {
    const profile = await iframelyMedia(`https://www.instagram.com/${encodeURIComponent(handle)}/`)
    avatar = profile?.avatar || profile?.images[0] || avatar
  }
  if (!avatar && handle) {
    avatar = (await fetchOldeInstagramProfilePic(handle)) || ''
  }
  if (!avatar) {
    avatar = (await fetchOldeInstagramProfilePicFromPage(permalink)) || ''
  }
  const stills = (media?.images ?? []).filter(href => href && !/t51\.2885-19\//i.test(href))
  const photos = stills.filter(href => !isOldeInstagramWidgetStill(href))
  const widgets = stills.filter(href => isOldeInstagramWidgetStill(href))
  const fallback = iframelyThumbnailUrl(permalink)
  const [mirroredPhotos, mirroredAvatar] = await Promise.all([
    wantsSlide ? Promise.resolve([] as string[]) : mirrorOldeImages(photos),
    avatar ? mirrorOldeImage(avatar) : Promise.resolve(null),
  ])
  let images: string[] = []
  if (wantsSlide) {
    // The cover is a different photograph. Don't file it when the paste named a later slide.
    const slide = oldeInstagramSlideAt(slides, code.index || 0)
    const mirrored = slide ? await mirrorOldeImage(slide) : null
    if (mirrored) images = [mirrored]
  } else {
    images = mirroredFull ? [mirroredFull] : mirroredPhotos.slice(0, 1)
    if (!images.length) {
      images = (await mirrorOldeImages([
        ...widgets,
        ...(fallback ? [fallback] : []),
      ])).slice(0, 1)
    }
  }
  if (!images.length && !handle) return null
  const title = media?.title || media?.author || handle
  const text = media?.description || ''
  return {
    permalink,
    images,
    handle,
    name: media?.author || handle,
    avatar: mirroredAvatar || (isOldeInstagramHotlink(avatar) ? '' : avatar),
    title,
    text,
  }
}

const instagramStillInflight = new Map<number, Promise<string | null>>()

/**
 * Durable Cloudinary still for a quote's Instagram permalink. Mosaic used
 * to hotlink `/media/?size=l`; Instagram's CDN now 403s in the browser.
 */
export async function ensureOldeInstagramStill(quoteId: number): Promise<string | null> {
  const pending = instagramStillInflight.get(quoteId)
  if (pending) return pending
  const work = (async () => {
    const quote = await prisma.quote.findUnique({
      where: { id: quoteId },
      select: { imageUrl: true, links: true },
    })
    if (!quote) return null
    const existing = oldeInstagramStill(quote)
    if (existing) return existing
    const ig = parseOldeLinks(quote.links).find(link => oldeInstagramShortcode(link.url))
    if (!ig) return null
    const media = await fetchOldeInstagramMedia(ig.url)
    const still = media?.images[0] || ''
    if (!still) return null
    const next = applyOldeInstagramStill(parseOldeLinks(quote.links), ig.url, still)
    await prisma.quote.update({
      where: { id: quoteId },
      data: {
        links: next as Prisma.InputJsonValue,
        ...(!quote.imageUrl || !isOldeUploadUrl(quote.imageUrl) ? { imageUrl: still } : {}),
      },
    })
    return still
  })()
  instagramStillInflight.set(quoteId, work)
  try {
    return await work
  } finally {
    instagramStillInflight.delete(quoteId)
  }
}

/* ─── Media metadata ── channel / artist / title via each platform's keyless
   oEmbed, so a media post can file under its source the way pictures file
   under their painter. ── */

function mediaOembedEndpoint(rawUrl: string): string | null {
  let host = ''
  try {
    host = new URL(rawUrl).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return null
  }
  const encoded = encodeURIComponent(rawUrl)
  if (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')) {
    return `https://www.youtube.com/oembed?url=${encoded}&format=json`
  }
  if (host === 'open.spotify.com') return `https://open.spotify.com/oembed?url=${encoded}`
  if (host === 'vimeo.com') return `https://vimeo.com/api/oembed.json?url=${encoded}`
  if (host === 'soundcloud.com') return `https://soundcloud.com/oembed?url=${encoded}&format=json`
  return null
}

async function mediaOembedMeta(
  rawUrl: string,
): Promise<{ title: string | null; creator: string | null; image: string | null } | null> {
  const endpoint = mediaOembedEndpoint(rawUrl)
  if (!endpoint) return null
  try {
    const response = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return null
    const data = (await response.json()) as {
      title?: string
      author_name?: string
      thumbnail_url?: string
    }
    const title = data.title?.trim() || null
    const creator = data.author_name?.trim() || null
    const image = data.thumbnail_url?.trim() || null
    return title || creator || image ? { title, creator, image } : null
  } catch {
    return null
  }
}

/**
 * Spotify's oEmbed carries no author — but its OG description leads with the
 * artist ("Toto · Song · 1982"), so the unfurl already fetched it.
 */
function creatorFromSpotifyDescription(description: string | null): string | null {
  if (!description || !description.includes(' · ')) return null
  const lead = description.split(' · ')[0].trim()
  return lead && lead.length <= 120 ? lead : null
}

/** Spotify's page title is often just "Spotify". The oEmbed name is the playlist, album, or track. */
function spotifyOrPageTitle(
  url: string,
  pageTitle: string | null | undefined,
  mediaTitle: string | null | undefined,
): string | null {
  if (isOldeSpotifyUrl(url)) {
    return oldeSpotifyDisplayTitle(pageTitle) || oldeSpotifyDisplayTitle(mediaTitle) || null
  }
  const page = pageTitle?.replace(/\s+/g, ' ').trim()
  return page || mediaTitle?.trim() || null
}

/**
 * Unfurl every URL in a note through Sand's Iframely → host API → OG scrape
 * pipeline, then mirror preview images onto Cloudinary so hover cards stay put.
 * Tweet links additionally get a content extract (body + author + avatar)
 * and any outside URLs the tweet carried (YouTube, Spotify, …) so a
 * mixed-media tweet files as tweet + player, not words alone.
 * Blog/Tumblr posts lift their photoset, caption, and cited links the same way.
 * AI-chat share links get the opening question and the start of the answer.
 */
export async function resolveOldeLinks(text: string): Promise<OldeLink[]> {
  const urls = extractOldeUrls(text)
  if (!urls.length) return []
  const seen = new Set(urls)
  const extras: string[] = []

  const resolveOne = async (url: string, collectExtras: boolean): Promise<OldeLink> => {
    const station = vvorldwideStationFromUrl(url)
    if (station) {
      let host = 'vvorldwide.com'
      try {
        host = new URL(url).hostname.replace(/^www\./, '')
      } catch { /* keep the dial host */ }
      return {
        url,
        host,
        kind: 'card',
        title: station.name,
        description: station.blurb || null,
        image: null,
        ...(station.by || station.place
          ? { creator: [station.by, station.place].filter(Boolean).join(' · ') }
          : {}),
      }
    }
    if (isOldeImageUrl(url)) {
      let host = ''
      try {
        host = new URL(url).hostname.replace(/^www\./, '')
      } catch { /* keep '' */ }
      return { url, host, kind: 'card', title: null, description: null, image: url }
    }
    const isMedia = isOldeMusicUrl(url) || isOldeVideoUrl(url)
    const xHandle = oldeXProfileHandle(url)
    const tumblrName = oldeTumblrBlog(url)
    const [asset, tweetPack, chat, media, page, instagram, xProfile, tumblr] = await Promise.all([
      resolveZineLink(url),
      xHandle ? null : fetchOldeTweet(url),
      fetchOldeChat(url),
      isMedia ? mediaOembedMeta(url) : null,
      xHandle || tumblrName ? null : fetchOldePage(url),
      oldeInstagramShortcode(url) ? fetchOldeInstagramMedia(url) : null,
      xHandle ? fetchOldeXProfile(url) : null,
      tumblrName ? fetchOldeTumblrBlog(url) : null,
    ])
    if (collectExtras) {
      const extraUrls = [
        ...(tweetPack?.extraUrls ?? []),
        ...(page?.images ?? []),
        ...(page?.urls ?? []),
      ]
      for (const extra of extraUrls) {
        if (seen.has(extra)) continue
        seen.add(extra)
        extras.push(extra)
      }
    }
    const creator = media?.creator ?? (isMedia ? creatorFromSpotifyDescription(asset.description) : null)
    const namedSlide = (oldeInstagramShortcode(url)?.index || 0) > 1
    // Iframely's thumbnail is always the cover. A named later slide must not fall back to it.
    const cover = namedSlide
      ? (instagram?.images[0] || null)
      : (instagram?.images[0] || asset.image || media?.image || tweetPack?.photoUrls[0] || tweetPack?.tweet.poster || null)
    return {
      ...asset,
      title: spotifyOrPageTitle(url, asset.title, media?.title) || chat?.title || instagram?.title || null,
      ...(namedSlide ? { image: cover } : cover ? { image: cover } : {}),
      ...(creator ? { creator } : {}),
      ...(tweetPack?.tweet ? { tweet: tweetPack.tweet } : {}),
      ...(instagram?.handle || instagram?.avatar
        ? {
            instagram: {
              handle: instagram.handle,
              name: instagram.name || instagram.handle,
              avatar: instagram.avatar || null,
            },
          }
        : {}),
      ...(chat ? { chat } : {}),
      ...(page?.text ? { page: { text: page.text } } : {}),
      ...(xProfile ? { xProfile, image: null, title: xProfile.name, description: xProfile.bio } : {}),
      ...(tumblr ? { tumblr, image: null, title: tumblr.title, description: tumblr.description } : {}),
    }
  }

  const assets = await Promise.all(urls.map(url => resolveOne(url, true)))
  const extraAssets = extras.length
    ? await Promise.all(extras.map(url => resolveOne(url, false)))
    : []
  return Promise.all(
    [...assets, ...extraAssets].map(async asset => {
      const photoUrls = asset.tweet?.photos ?? []
      const posterUrl = asset.tweet?.poster ?? null
      const tumblrImages = asset.tumblr?.images ?? []
      const [image, avatar, poster, xAvatar, tumblrAvatar, ...rest] = await Promise.all([
        asset.image
          ? (isOldeUploadUrl(asset.image) ? Promise.resolve(asset.image) : mirrorOldeImage(asset.image))
          : null,
        asset.tweet?.avatar ? mirrorOldeImage(asset.tweet.avatar) : null,
        posterUrl ? mirrorOldeImage(posterUrl) : Promise.resolve(null),
        asset.xProfile?.avatar ? mirrorOldeImage(asset.xProfile.avatar) : null,
        asset.tumblr?.avatar ? mirrorOldeImage(asset.tumblr.avatar) : null,
        ...photoUrls.map(url => mirrorOldeImage(url)),
        ...tumblrImages.map(url => mirrorOldeImage(url)),
      ])
      const photos = rest.slice(0, photoUrls.length)
      const tumblrMirrored = rest.slice(photoUrls.length)
      const mirroredPhotos = photos
        .map((mirrored, index) => mirrored || photoUrls[index])
        .filter((url): url is string => Boolean(url))
      return {
        ...asset,
        image: image ?? asset.image,
        ...(asset.tweet
          ? {
              tweet: {
                ...asset.tweet,
                avatar: avatar ?? asset.tweet.avatar,
                ...(poster || posterUrl ? { poster: poster || posterUrl } : {}),
                ...(mirroredPhotos.length ? { photos: mirroredPhotos } : {}),
              },
            }
          : {}),
        ...(asset.xProfile
          ? {
              xProfile: {
                ...asset.xProfile,
                avatar: xAvatar ?? asset.xProfile.avatar,
              },
            }
          : {}),
        ...(asset.tumblr
          ? {
              tumblr: {
                ...asset.tumblr,
                avatar: tumblrAvatar ?? asset.tumblr.avatar,
                images: tumblrMirrored.map((mirrored, index) => mirrored || tumblrImages[index]).filter((url): url is string => Boolean(url)),
              },
            }
          : {}),
      }
    }),
  )
}
