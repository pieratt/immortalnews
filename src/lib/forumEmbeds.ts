/**
 * What a link in a post becomes: a tweet drawn in the club's own hand, a video,
 * or a card for the page behind it. Everything here is plain reading of text
 * and of what other sites answer with. Nothing here fetches.
 */

import { hideForumSpoilers } from './forumRows'

export type ForumTweetPhoto = { src: string; width: number; height: number }

export type ForumTweetVideo = {
  poster: string | null
  /** An mp4 the browser can play. Null when X gave none: the poster then leads to the tweet. */
  src: string | null
  width: number
  height: number
  gif: boolean
}

export type ForumTweetQuote = { url: string; name: string; handle: string; text: string }

export type ForumTweet = {
  id: string
  url: string
  name: string
  handle: string
  avatar: string | null
  text: string
  /** When it was posted, as an ISO date. Null when the source did not say. */
  at: string | null
  photos: ForumTweetPhoto[]
  video: ForumTweetVideo | null
  quote: ForumTweetQuote | null
  /** The text was cut short by the source: the rest is on X. */
  more: boolean
}

export type ForumEmbedData =
  | { kind: 'tweet'; url: string; tweet: ForumTweet }
  | { kind: 'video'; url: string; title: string | null; by: string | null }
  | { kind: 'card'; url: string; host: string; title: string; description: string | null; image: string | null }
  | { kind: 'none'; url: string }

export const FORUM_EMBEDS_A_POST = 4

const IMAGE_MARKDOWN = /!\[[^\]]*\]\([^)]*\)/g
const ADDRESS = /https?:\/\/[^\s<>"']+/gi

/** An address as it was meant, without the full stop or bracket that happened to follow it. */
function trimAddress(raw: string) {
  let url = raw.replace(/[.,;:!?'"*_~]+$/, '')
  // A closing bracket belongs to the address only when it closes one inside it.
  while (/[)\]]$/.test(url)) {
    const open = url.endsWith(')') ? '(' : '['
    const close = url.slice(-1)
    if (url.split(open).length > url.split(close).length - 1) break
    url = url.slice(0, -1).replace(/[.,;:!?'"*_~]+$/, '')
  }
  return url
}

export function forumAddress(raw: string): string | null {
  try {
    const url = new URL(raw)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (!url.hostname.includes('.')) return null
    return url.href
  } catch {
    return null
  }
}

/**
 * The links in a post that get something drawn under it, in the order written.
 * A link under a spoiler stays under it, and a picture is already a picture.
 */
export function forumEmbedUrls(text: string | null | undefined, limit = FORUM_EMBEDS_A_POST): string[] {
  const open = hideForumSpoilers(text || '').replace(IMAGE_MARKDOWN, ' ')
  const found: string[] = []
  for (const match of open.matchAll(ADDRESS)) {
    const url = forumAddress(trimAddress(match[0]))
    if (url && !found.includes(url)) found.push(url)
    if (found.length >= limit) break
  }
  return found
}

/** The address, when what was pasted is one address and nothing else. */
export function forumLinkOnly(pasted: string | null | undefined): string | null {
  const text = (pasted || '').trim()
  if (!text || /\s/.test(text) || !/^https?:\/\//i.test(text)) return null
  return forumAddress(text)
}

export function forumTweetId(url: string): string | null {
  return url.match(/^https?:\/\/(?:www\.|mobile\.)?(?:twitter|x)\.com\/[^/?#]+\/status(?:es)?\/(\d+)/i)?.[1] || null
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function decodeEntities(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? whole
    const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
    try {
      return point > 0 ? String.fromCodePoint(point) : whole
    } catch {
      return whole
    }
  })
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')
const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0)
const record = (value: unknown) => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {})
const list = (value: unknown) => (Array.isArray(value) ? value.map(record) : [])
const secure = (value: unknown) => (/^https:\/\//i.test(text(value)) ? text(value) : null)

/** X counts a tweet's characters by code point, and says where its links are that way. */
function syndicationText(tweet: Record<string, unknown>) {
  const points = Array.from(text(tweet.text))
  const range = Array.isArray(tweet.display_text_range) ? tweet.display_text_range : []
  const start = Math.max(0, Math.min(number(range[0]), points.length))
  let end = range.length > 1 ? Math.max(start, Math.min(number(range[1]), points.length)) : points.length
  const entities = record(tweet.entities)
  // X sometimes counts an emoji twice and lets the range run into the address of the picture: stop before it.
  const firstMedia = list(entities.media)[0]
  const mediaFrom = firstMedia && Array.isArray(firstMedia.indices) ? number(firstMedia.indices[0]) : -1
  if (mediaFrom >= start && mediaFrom < end) end = mediaFrom
  const swaps = [
    ...list(entities.urls).map(link => ({ indices: link.indices, put: text(link.expanded_url) || text(link.url) })),
    // The address of its own picture is the picture: it is not read out.
    ...list(entities.media).map(link => ({ indices: link.indices, put: '' })),
  ]
    .map(swap => ({
      from: Array.isArray(swap.indices) ? number(swap.indices[0]) : -1,
      to: Array.isArray(swap.indices) ? number(swap.indices[1]) : -1,
      put: swap.put,
    }))
    .filter(swap => swap.from >= start && swap.to <= end && swap.to > swap.from)
    .sort((a, b) => a.from - b.from)
  let out = ''
  let at = start
  for (const swap of swaps) {
    if (swap.from < at) continue
    out += points.slice(at, swap.from).join('') + swap.put
    at = swap.to
  }
  out += points.slice(at, end).join('')
  return decodeEntities(out).trim()
}

function syndicationAuthor(tweet: Record<string, unknown>) {
  const user = record(tweet.user)
  return {
    name: text(user.name) || text(user.screen_name),
    handle: text(user.screen_name),
    avatar: secure(text(user.profile_image_url_https).replace(/_normal(\.\w+)$/, '_bigger$1')),
  }
}

/** The best mp4 that is not enormous: a post is read, not screened. */
function pickVideo(variants: Record<string, unknown>[]) {
  const playable = variants
    .filter(variant => /mp4/i.test(text(variant.content_type) || text(variant.type)) && secure(variant.url || variant.src))
    .map(variant => ({ src: secure(variant.url || variant.src) as string, rate: number(variant.bitrate) }))
    .sort((a, b) => a.rate - b.rate)
  if (!playable.length) return null
  const modest = playable.filter(variant => variant.rate <= 2_200_000)
  return (modest.length ? modest[modest.length - 1] : playable[0]).src
}

/** A tweet as X's own embed endpoint describes it. Null when that is not a tweet that can be shown. */
export function tweetFromSyndication(data: unknown): ForumTweet | null {
  const tweet = record(data)
  const id = text(tweet.id_str)
  const author = syndicationAuthor(tweet)
  if (!id || !author.handle || (tweet.__typename && tweet.__typename !== 'Tweet')) return null

  const media = list(tweet.mediaDetails)
  const photos = media
    .filter(item => item.type === 'photo' && secure(item.media_url_https))
    .map(item => ({
      src: secure(item.media_url_https) as string,
      width: number(record(item.original_info).width),
      height: number(record(item.original_info).height),
    }))
  const moving = media.find(item => item.type === 'video' || item.type === 'animated_gif')
  const video = moving
    ? {
        poster: secure(moving.media_url_https),
        src: pickVideo(list(record(moving.video_info).variants)),
        width: number(record(moving.original_info).width),
        height: number(record(moving.original_info).height),
        gif: moving.type === 'animated_gif',
      }
    : null

  const quoted = record(tweet.quoted_tweet)
  const quotedAuthor = syndicationAuthor(quoted)
  const quote = text(quoted.id_str) && quotedAuthor.handle
    ? {
        url: `https://x.com/${quotedAuthor.handle}/status/${text(quoted.id_str)}`,
        name: quotedAuthor.name,
        handle: quotedAuthor.handle,
        text: syndicationText(quoted),
      }
    : null

  const at = text(tweet.created_at)
  return {
    id,
    url: `https://x.com/${author.handle}/status/${id}`,
    ...author,
    text: syndicationText(tweet),
    at: at && !Number.isNaN(Date.parse(at)) ? new Date(at).toISOString() : null,
    photos,
    video,
    quote,
    more: Boolean(tweet.note_tweet),
  }
}

/** The same tweet as FxTwitter describes it: used when X's endpoint has nothing, or cut the text short. */
export function tweetFromFx(data: unknown): ForumTweet | null {
  const tweet = record(record(data).tweet)
  const author = record(tweet.author)
  const id = text(tweet.id)
  const handle = text(author.screen_name)
  if (!id || !handle) return null

  const media = record(tweet.media)
  const moving = list(media.videos)[0]
  const quoted = record(tweet.quote)
  const quotedAuthor = record(quoted.author)
  const stamp = number(tweet.created_timestamp)
  return {
    id,
    url: `https://x.com/${handle}/status/${id}`,
    name: text(author.name) || handle,
    handle,
    avatar: secure(author.avatar_url),
    text: text(tweet.text).trim(),
    at: stamp ? new Date(stamp * 1000).toISOString() : null,
    photos: list(media.photos)
      .filter(photo => secure(photo.url))
      .map(photo => ({
        src: (secure(photo.url) as string).replace(/\?name=orig$/, ''),
        width: number(photo.width),
        height: number(photo.height),
      })),
    video: moving
      ? {
          poster: secure(moving.thumbnail_url),
          src: /\.mp4(\?|$)/i.test(text(moving.url)) ? secure(moving.url) : null,
          width: number(moving.width),
          height: number(moving.height),
          gif: moving.type === 'gif',
        }
      : null,
    quote: text(quoted.id) && text(quotedAuthor.screen_name)
      ? {
          url: `https://x.com/${text(quotedAuthor.screen_name)}/status/${text(quoted.id)}`,
          name: text(quotedAuthor.name) || text(quotedAuthor.screen_name),
          handle: text(quotedAuthor.screen_name),
          text: text(quoted.text).trim(),
        }
      : null,
    more: false,
  }
}

const CHALLENGE = /vercel security checkpoint|just a moment\.\.\.|attention required|cf-browser-verification|enable javascript and cookies|access denied|are you a robot/i

function attribute(tag: string, name: string) {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
  return match ? decodeEntities(match[1] ?? match[2] ?? match[3] ?? '').trim() : ''
}

const tidy = (value: string, limit: number) => {
  const flat = value.replace(/\s+/g, ' ').trim()
  return flat.length > limit ? `${flat.slice(0, limit - 1).trim()}…` : flat
}

/**
 * What a page says about itself in its head: a title, a line or two, a picture.
 * Null when it says nothing worth a card, or when what answered was a wall for robots.
 */
export function pageCard(html: string, pageUrl: string): { title: string; description: string | null; image: string | null } | null {
  const head = html.slice(0, 300_000)
  if (CHALLENGE.test(head.slice(0, 4000))) return null
  const metas = new Map<string, string>()
  for (const tag of head.match(/<meta\b[^>]*>/gi) || []) {
    const key = (attribute(tag, 'property') || attribute(tag, 'name')).toLowerCase()
    const content = attribute(tag, 'content')
    if (key && content && !metas.has(key)) metas.set(key, content)
  }
  const titleTag = decodeEntities(head.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || '')
  const title = tidy(metas.get('og:title') || metas.get('twitter:title') || titleTag, 160)
  if (!title) return null
  const description = tidy(
    metas.get('og:description') || metas.get('twitter:description') || metas.get('description') || '',
    280,
  )
  let image: string | null = null
  const rawImage = metas.get('og:image:secure_url') || metas.get('og:image') || metas.get('twitter:image') || ''
  if (rawImage) {
    try {
      const resolved = new URL(rawImage, pageUrl)
      if (resolved.protocol === 'https:') image = resolved.href
    } catch {
      image = null
    }
  }
  return { title, description: description || null, image }
}

export const FORUM_EMBED_TITLE_LIMIT = 90

/** A name for a thread started from this link: what the page is called, or who said what. */
export function forumEmbedTitle(data: ForumEmbedData | null | undefined): string {
  if (!data || data.kind === 'none') return ''
  let title = ''
  if (data.kind === 'tweet') {
    const said = data.tweet.text.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim()
    title = said ? `@${data.tweet.handle}: ${said}` : `A post by @${data.tweet.handle}`
  } else {
    title = (data.title || '').replace(/\s+/g, ' ').trim()
  }
  if (title.length <= FORUM_EMBED_TITLE_LIMIT) return title
  const cut = title.slice(0, FORUM_EMBED_TITLE_LIMIT - 1)
  // Stop at the end of a word when one is near.
  const space = cut.lastIndexOf(' ')
  return `${(space > FORUM_EMBED_TITLE_LIMIT * 0.6 ? cut.slice(0, space) : cut).trim()}…`
}
