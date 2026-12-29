import 'server-only'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { unstable_cache } from 'next/cache'
import { getYouTubeVideoId } from '@/lib/utils'
import {
  forumAddress,
  forumTweetId,
  pageCard,
  tweetFromFx,
  tweetFromSyndication,
  type ForumEmbedData,
  type ForumTweet,
} from '@/lib/forumEmbeds'

/**
 * Turns a link from a post into what is drawn under it. Free sources only:
 * X's own embed endpoint (FxTwitter when that is thin), YouTube's oEmbed,
 * and the page's own head. Nothing here costs per call.
 */

const AGENT = 'Mozilla/5.0 (compatible; ForumLinkCard/1.0)'

async function fetchJson(url: string, timeout = 7000): Promise<unknown | null> {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(timeout),
    })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  }
}

/** The token X's own embed widget derives from the status id. */
function syndicationToken(id: string) {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '')
}

async function lookUpTweet(url: string, id: string): Promise<ForumTweet | null> {
  const own = tweetFromSyndication(
    await fetchJson(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${syndicationToken(id)}`),
  )
  // X cuts a long post short here. FxTwitter carries the whole of it.
  if (own && !own.more) return own
  const handle = url.match(/(?:twitter|x)\.com\/([^/?#]+)\/status/i)?.[1] || 'i'
  const other = tweetFromFx(await fetchJson(`https://api.fxtwitter.com/${encodeURIComponent(handle)}/status/${id}`))
  if (!own) return other
  if (!other?.text) return own
  return { ...own, text: other.text, more: false }
}

/** Addresses that are this machine or a private network: a link must never lead the server there. */
export function isPrivateAddress(address: string): boolean {
  const kind = isIP(address)
  if (kind === 4) {
    const [a, b] = address.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && (b === 168 || b === 0))
      || (a === 198 && (b === 18 || b === 19))
  }
  if (kind === 6) {
    const lower = address.toLowerCase()
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)?.[1]
    if (mapped) return isPrivateAddress(mapped)
    return lower === '::' || lower === '::1' || /^f[cd]/.test(lower) || /^fe[89ab]/.test(lower) || lower.startsWith('ff')
      || lower.startsWith('::ffff:') || lower.startsWith('64:ff9b:')
  }
  return true
}

async function isPublicPage(raw: string): Promise<boolean> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return false
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  if (url.username || url.password) return false
  if (url.port && url.port !== '80' && url.port !== '443') return false
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (isIP(host)) return !isPrivateAddress(host)
  if (!host.includes('.') || /\.(local|localhost|internal|lan|home|corp)$/i.test(host)) return false
  try {
    const addresses = await lookup(host, { all: true })
    return addresses.length > 0 && addresses.every(found => !isPrivateAddress(found.address))
  } catch {
    return false
  }
}

const PAGE_BYTES = 400_000

/** The head of a public page, following a few redirects and checking each stop on the way. */
export async function readPage(start: string): Promise<{ html: string; url: string } | null> {
  let url = start
  const signal = AbortSignal.timeout(7000)
  try {
    for (let hop = 0; hop < 5; hop += 1) {
      if (!(await isPublicPage(url))) return null
      const response = await fetch(url, {
        headers: { 'User-Agent': AGENT, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en' },
        redirect: 'manual',
        signal,
      })
      if (response.status >= 300 && response.status < 400) {
        const next = response.headers.get('location')
        await response.body?.cancel().catch(() => {})
        if (!next) return null
        url = new URL(next, url).href
        continue
      }
      if (!response.ok || !/html/i.test(response.headers.get('content-type') || '') || !response.body) {
        await response.body?.cancel().catch(() => {})
        return null
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let html = ''
      let read = 0
      while (read < PAGE_BYTES) {
        const { done, value } = await reader.read()
        if (done) break
        read += value.byteLength
        html += decoder.decode(value, { stream: true })
        // Everything a card needs is in the head.
        if (/<\/head>/i.test(html)) break
      }
      await reader.cancel().catch(() => {})
      return { html, url }
    }
  } catch {
    return null
  }
  return null
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

async function lookUp(url: string): Promise<ForumEmbedData> {
  const tweetId = forumTweetId(url)
  if (tweetId) {
    const tweet = await lookUpTweet(url, tweetId)
    return tweet ? { kind: 'tweet', url, tweet } : { kind: 'none', url }
  }
  if (getYouTubeVideoId(url)) {
    const facts = (await fetchJson(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`,
    )) as { title?: unknown; author_name?: unknown } | null
    return {
      kind: 'video',
      url,
      title: typeof facts?.title === 'string' ? facts.title : null,
      by: typeof facts?.author_name === 'string' ? facts.author_name : null,
    }
  }
  const page = await readPage(url)
  const card = page ? pageCard(page.html, page.url) : null
  if (!card) return { kind: 'none', url }
  return { kind: 'card', url, host: hostOf(page?.url || url) || hostOf(url), ...card }
}

const HOUR = 60 * 60

/** Every look, found or not, is kept for an hour: a dead link is not asked after on every reading. */
const lookedUp = unstable_cache(lookUp, ['forum-embed-look', 'v1'], { revalidate: HOUR })

class Nothing extends Error {}

/** What was found is kept for a week. Nothing found is not kept here, so it is looked for again in an hour. */
const found = unstable_cache(
  async (url: string) => {
    const data = await lookedUp(url)
    if (data.kind === 'none') throw new Nothing()
    return data
  },
  ['forum-embed-found', 'v1'],
  { revalidate: HOUR * 24 * 7 },
)

export async function forumEmbed(raw: string): Promise<ForumEmbedData> {
  const url = forumAddress(raw)
  if (!url || url.length > 2000) return { kind: 'none', url: raw }
  try {
    return await found(url)
  } catch {
    return { kind: 'none', url }
  }
}
