import 'server-only'
import OpenAI from 'openai'
import { unstable_cache } from 'next/cache'
import {
  isOldeImageUrl,
  isOldeInstagramUrl,
  isOldeSpotifyUrl,
  isOldeTweetUrl,
  oldeFaviconSrc,
  oldeInstagramHandle,
  oldeQuotePictures,
  oldeSpotifyOembedUrl,
  parseOldeLinks,
  type OldePageDesk,
} from '@/lib/oldeLinks'
import { spotifyAppToken } from '@/lib/sandDeck'
import { oldeTopFivePick } from '@/lib/oldeTopFive'
import type { QuoteWithRefs } from '@/app/wvrld/QuoteCard'

/**
 * Hard ceiling on a paper headline. A column's text measure holds about
 * 31 characters at 21px SemiBold, so 56 is two lines after word-wrap and never a third.
 */
export const OLDE_PAPER_TITLE_MAX = 56
/** The source in the meta line: a domain, or a domain and an account. */
export const OLDE_PAPER_SOURCE_MAX = 26
/** Headlines written from a picture are kept to one and a half lines. */
const PICTURE_TITLE_MAX = 44

export type OldePaperItem = {
  /** The displayed post: likes act on this id. */
  id: number
  href: string
  external: boolean
  /** Clipped to OLDE_PAPER_TITLE_MAX. */
  title: string
  /** The whole title, for the tooltip when it was clipped. */
  full: string
  source: string
  favicon: string
  /** A real picture for the feature slot; never a favicon or mark. */
  image: string | null
  /** Swapped in when `image` loads as a placeholder or fails. */
  fallback: string | null
  /** Covers and sleeves are shown whole; everything else fills the frame. */
  fit: 'cover' | 'contain'
  when: string
  datetime: string
  likes: number
  liked: boolean
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
}

function decodeEntities(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const value = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isFinite(value) ? String.fromCodePoint(value) : whole
    }
    return ENTITIES[code.toLowerCase()] ?? whole
  })
}

/** Typesetting: real quotes, dashes, and ellipses; no stray links or spaces. */
export function oldePaperSet(raw: string): string {
  let text = decodeEntities(raw)
    .replace(/\b(?:https?:\/\/|pic\.twitter\.com\/|t\.co\/)\S+/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/,(?=\S)/g, ', ')
    .replace(/\.{3}/g, '…')
    .replace(/\s+[-–—]\s+/g, ' – ')
    .trim()
    .replace(/[\s:–-]+$/, '')
  text = text
    .replace(/(^|[\s([{–])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s([{–])'/g, '$1‘')
    .replace(/'/g, '’')
  // A title set entirely in capitals reads as shouting in a column of
  // sentence-case lines.
  if (/[A-Z]{3}/.test(text) && !/[a-z]/.test(text)) {
    text = text.toLowerCase().replace(/(^|[\s–(“‘])(\p{L})/gu, (_, lead: string, letter: string) => lead + letter.toUpperCase())
  }
  return text
}

/** Cut on a word boundary and close with an ellipsis. Never mid-word. */
export function oldePaperClip(text: string, max: number): string {
  const chars = [...text]
  if (chars.length <= max) return text
  const cut = chars.slice(0, max - 1).join('')
  const space = cut.lastIndexOf(' ')
  const kept = space > max * 0.6 ? cut.slice(0, space) : cut
  return `${kept.replace(/[\s,;:–—-]+$/, '')}…`
}

function hostOf(href: string): string {
  try {
    return new URL(href).hostname.replace(/^(www|open|m|mobile)\./, '')
  } catch {
    return 'wvrld.com'
  }
}

function sourceFor(kind: OldePageDesk, href: string, account: string): string {
  const host = hostOf(href)
  const label = account && (kind === 'tweets' || kind === 'instagram' || kind === 'xusers') ? `${host}/${account}` : host
  return oldePaperClip(label, OLDE_PAPER_SOURCE_MAX)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** `Oct 27`, or `Oct 27 2025` once it is from another year. UTC so server and client agree. */
export function oldePaperWhen(date: Date, now = new Date()): string {
  const day = `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`
  return date.getUTCFullYear() === now.getUTCFullYear() ? day : `${day} ${date.getUTCFullYear()}`
}

/* ---------- titles from elsewhere ---------- */

type SpotifyRef = { type: 'track' | 'album' | 'playlist' | 'artist' | 'episode' | 'show'; id: string }

function spotifyRef(url: string): SpotifyRef | null {
  const match = url.match(/spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]+)/)
  return match ? { type: match[1] as SpotifyRef['type'], id: match[2] } : null
}

type SpotifyApiItem = {
  name?: string
  artists?: { name?: string }[]
  owner?: { display_name?: string }
  publisher?: string
}

async function lookUpSpotify(url: string): Promise<string> {
  const ref = spotifyRef(url)
  const token = ref ? await spotifyAppToken() : null
  if (ref && token) {
    const response = await fetch(`https://api.spotify.com/v1/${ref.type}s/${ref.id}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    })
    if (response.ok) {
      const item = await response.json() as SpotifyApiItem
      const by = (item.artists || []).map(row => row.name).filter(Boolean).slice(0, 2).join(', ')
        || item.publisher
        || ''
      if (item.name) {
        if (ref.type === 'playlist') return `${item.name}, a playlist`
        return by ? `${item.name} by ${by}` : item.name
      }
    }
  }
  const endpoint = oldeSpotifyOembedUrl(url)
  if (endpoint) {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(6000) })
    if (response.ok) {
      const data = await response.json() as { title?: string }
      if (data.title) return data.title
    }
  }
  throw new Error('spotify title unresolved')
}

const spotifyTitle = unstable_cache(lookUpSpotify, ['olde-paper-spotify', 'v1'], {
  revalidate: 60 * 60 * 24 * 30,
  tags: ['olde-paper-titles'],
})

async function lookUpSpotifyArt(url: string): Promise<string> {
  const endpoint = oldeSpotifyOembedUrl(url)
  if (endpoint) {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(6000) })
    if (response.ok) {
      const data = await response.json() as { thumbnail_url?: string }
      if (data.thumbnail_url) return data.thumbnail_url
    }
  }
  throw new Error('spotify art unresolved')
}

const spotifyArt = unstable_cache(lookUpSpotifyArt, ['olde-paper-spotify-art', 'v1'], {
  revalidate: 60 * 60 * 24 * 30,
  tags: ['olde-paper-titles'],
})

const PICTURE_PROMPT = `You write headlines for the index of a picture newspaper.
Given one picture, write a single headline naming what it shows, as specifically as the picture allows: the subject, and the medium or era when they are evident (e.g. "Hand-thrown ceramic jug on a linen cloth", "1970s Italian poster for a jazz festival").
Rules: 3 to 9 words. At most ${PICTURE_TITLE_MAX} characters. Sentence case. No quotation marks, no ending period, no "Image of", "Photo of", or "A picture of". Do not guess names of people or brands you cannot read in the picture.
Reply with only the headline.`

async function writePictureTitle(imageUrl: string, context: string): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('OPENAI_API_KEY not configured')
  const client = new OpenAI({ apiKey, timeout: 15_000, maxRetries: 1 })
  const response = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    temperature: 0.2,
    max_tokens: 40,
    messages: [
      { role: 'system', content: PICTURE_PROMPT },
      {
        role: 'user',
        content: [
          ...(context ? [{ type: 'text' as const, text: `Posted by ${context}.` }] : []),
          { type: 'image_url' as const, image_url: { url: imageUrl, detail: 'low' as const } },
        ],
      },
    ],
  })
  const title = oldePaperSet((response.choices[0]?.message?.content || '').replace(/^["“]|["”.]$/g, ''))
  if (!title) throw new Error('picture title empty')
  return oldePaperClip(title, PICTURE_TITLE_MAX)
}

/** One headline per post and picture, written once and kept. */
const pictureTitle = unstable_cache(writePictureTitle, ['olde-paper-picture', 'v1'], {
  revalidate: false,
  tags: ['olde-paper-titles'],
})

/** Failures fall back to the plain title and are not cached, so they retry next load. */
async function attempt(work: () => Promise<string>): Promise<string> {
  try {
    return await work()
  } catch (error) {
    console.warn('[olde-paper] title lookup failed', error instanceof Error ? error.message : error)
    return ''
  }
}

/* ---------- one line of the paper ---------- */

/** A byline only when the whole of it fits; a clipped name reads worse than none. */
function byline(title: string, tail: string): string {
  return [...title].length + [...tail].length <= OLDE_PAPER_TITLE_MAX ? `${title}${tail}` : title
}

/** Titles that name only the account, the service, or a link. */
function weak(title: string, account: string): boolean {
  const flat = title.replace(/^@/, '').trim().toLowerCase()
  if (!flat) return true
  if (account && flat === account.toLowerCase()) return true
  return /^(spotify|instagram|x|twitter|check out this chat|untitled)$/.test(flat)
}

export async function oldePaperItem(
  kind: OldePageDesk,
  quote: QuoteWithRefs,
  liked: ReadonlySet<number>,
): Promise<OldePaperItem | null> {
  const pick = oldeTopFivePick(kind, quote)
  if (!pick) return null
  const display = quote.repostOf ?? quote
  const links = parseOldeLinks(display.links)

  let account = ''
  let picture: string | null = null
  if (kind === 'instagram') {
    const link = links.find(row => isOldeInstagramUrl(row.url))
    account = links.find(row => row.instagram?.handle)?.instagram?.handle?.trim()
      || (link ? oldeInstagramHandle(link.url) : '')
    picture = oldeQuotePictures(display)[0] ?? null
  } else if (kind === 'tweets') {
    const tweet = links.find(row => isOldeTweetUrl(row.url) && row.tweet)?.tweet
    account = tweet?.handle?.trim() || ''
    picture = tweet?.photos?.find(url => isOldeImageUrl(url)) ?? null
  } else if (kind === 'images' || kind === 'gif') {
    picture = oldeQuotePictures(display)[0] ?? null
  }

  let title = oldePaperSet(pick.title)
  // Spotify's unfurl sometimes names the kind of thing, not who made it.
  const creator = /^(playlist|album|single|ep|song|podcast|episode)$/i.test(pick.creator.trim())
    ? ''
    : oldePaperSet(pick.creator)
  let image = pick.mark ? null : pick.image
  if (kind === 'music') {
    const spotify = links.find(row => isOldeSpotifyUrl(row.url))?.url ?? pick.href
    if (!image) image = (await attempt(() => spotifyArt(spotify))) || null
    if (weak(title, '') || !creator) {
      const found = await attempt(() => spotifyTitle(spotify))
      if (found) title = oldePaperSet(found)
    } else {
      title = byline(title, ` by ${creator}`)
    }
  } else if (kind === 'amazon' && creator && title) {
    title = byline(title, ` by ${creator}`)
  } else if (kind === 'radio' && creator && title) {
    // "VV 1566 · SomaFM · San Francisco, USA" → "SomaFM, San Francisco"
    const where = creator.split(' · ').filter(part => !/^VV\s*\d+$/i.test(part)).map(part => part.replace(/,\s*[A-Z]{2,3}$/, ''))
    if (where.length) title = byline(title, ` – ${where.join(', ')}`)
  } else if (kind === 'xusers') {
    account = creator.replace(/^@/, '')
  }

  if (weak(title, account) && picture) {
    const written = await attempt(() => pictureTitle(picture!, account ? `@${account}` : ''))
    if (written) title = written
  }
  if (weak(title, account)) {
    if (account) title = `A post from @${account}`
    else if (!title) return null
  }

  const external = /^https?:/i.test(pick.href)
  const date = new Date(display.createdAt)
  return {
    id: display.id,
    href: pick.href,
    external,
    title: oldePaperClip(title, OLDE_PAPER_TITLE_MAX),
    full: title,
    source: sourceFor(kind, external ? pick.href : 'https://wvrld.com', account),
    favicon: oldeFaviconSrc(external ? pick.href : 'https://wvrld.com', 32),
    image,
    fallback: pick.fallback ?? null,
    fit: kind === 'amazon' || kind === 'music' ? 'contain' : 'cover',
    when: oldePaperWhen(date),
    datetime: date.toISOString(),
    likes: display._count?.quoteLikes ?? 0,
    liked: liked.has(display.id),
  }
}
