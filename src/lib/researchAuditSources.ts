import 'server-only'
import { extractGallerySocialHints } from '@/lib/galleryImages'

/**
 * Pre-audit primary sources for Primer builds. The model’s web_search tool
 * alone rarely finds durable X status URLs (scrapers dominate SERPs; we ban
 * them). Seed real tweets + Substack posts into the request so the audit
 * table and body citations have something verifiable to pull from.
 */

export type ResearchAuditSource = {
  id: string
  /** Human label for the audit row / citation. */
  title: string
  url: string
  /** ISO or display date when known. */
  date?: string
  /** Quote-ready excerpt (tweet text, post title + dek, etc.). */
  excerpt: string
  kind: 'tweet' | 'substack' | 'profile' | 'other'
  host: string
}

const UA = 'Wvrld/1.0 (sand primer audit seed; contact: sand)'
const X_API = 'https://api.twitter.com/2'

function twitterBearer(): string | null {
  // Keep portal copy as-is. X bearer tokens often contain literal %2F / %3D;
  // decoding them causes 401 Unauthorized.
  const raw = process.env.TWITTER_BEARER_TOKEN?.trim()
  return raw || null
}

async function fetchJson<T>(url: string, timeoutMs = 8_000): Promise<T | null> {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) return null
    return await response.json() as T
  } catch {
    return null
  }
}

async function fetchXJson<T>(path: string, timeoutMs = 15_000): Promise<T | null> {
  const bearer = twitterBearer()
  if (!bearer) return null
  try {
    const response = await fetch(`${X_API}${path}`, {
      headers: {
        Authorization: `Bearer ${bearer}`,
        'User-Agent': UA,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) return null
    return await response.json() as T
  } catch {
    return null
  }
}

async function serperSearch(query: string, num = 20): Promise<Array<{
  title?: string
  link?: string
  snippet?: string
  date?: string
}>> {
  const key = process.env.SERPER_API_KEY
  if (!key) return []
  try {
    const response = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: { 'X-API-KEY': key, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({ q: query, num: Math.min(num, 30) }),
    })
    if (!response.ok) return []
    const body = await response.json() as {
      organic?: Array<{ title?: string; link?: string; snippet?: string; date?: string }>
    }
    return body.organic || []
  } catch {
    return []
  }
}

function statusUrl(handle: string, id: string) {
  return `https://x.com/${handle}/status/${id}`
}

function parseStatusId(url: string): { handle: string; id: string } | null {
  const match = url.match(/(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/status\/(\d+)/i)
  if (!match) return null
  return { handle: match[1], id: match[2] }
}

async function expandTweet(
  handle: string,
  id: string,
  fallbackExcerpt?: string,
): Promise<ResearchAuditSource | null> {
  const syn = await fetchJson<{
    text?: string
    created_at?: string
    user?: { screen_name?: string; name?: string }
  }>(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=x`, 8_000)

  // Fallback: FxTwitter often still has text when syndication is thin.
  // Protected accounts return PRIVATE_TWEET — then we keep the status URL
  // with the Google/Serper snippet as a best-effort excerpt.
  const fx = syn?.text
    ? null
    : await fetchJson<{
        tweet?: { text?: string; created_at?: string; author?: { screen_name?: string; name?: string } }
        code?: number
        message?: string
      }>(`https://api.fxtwitter.com/${encodeURIComponent(handle)}/status/${id}`, 8_000)

  const text = (syn?.text || fx?.tweet?.text || fallbackExcerpt || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text || text.length < 8) return null
  const screen = syn?.user?.screen_name || fx?.tweet?.author?.screen_name || handle
  const created = syn?.created_at || fx?.tweet?.created_at
  let date: string | undefined
  if (created) {
    const parsed = new Date(created)
    if (!Number.isNaN(parsed.getTime())) {
      date = parsed.toISOString().slice(0, 10)
    }
  }
  return {
    id: `tweet-${id}`,
    title: `@${screen}`,
    url: statusUrl(screen, id),
    date,
    excerpt: text.slice(0, 480),
    kind: 'tweet',
    host: 'x.com',
  }
}

function profileSource(handle: string): ResearchAuditSource {
  return {
    id: `profile-${handle}`,
    title: `@${handle} on X`,
    url: `https://x.com/${handle}`,
    excerpt: `Primary X/Twitter profile for @${handle}. Profile pages are not quote sources — cite individual status URLs.`,
    kind: 'profile',
    host: 'x.com',
  }
}

/**
 * Official X API user timeline (Bearer). Returns full text + status URLs.
 * Protected accounts / missing access → empty (caller falls back to Serper).
 */
async function gatherTweetsViaXApi(handle: string, limit: number): Promise<ResearchAuditSource[]> {
  const clean = handle.replace(/^@/, '').trim()
  if (!twitterBearer() || !/^[A-Za-z0-9_]{1,15}$/.test(clean)) return []

  const user = await fetchXJson<{
    data?: { id?: string; username?: string; protected?: boolean }
    errors?: Array<{ detail?: string; title?: string }>
  }>(`/users/by/username/${encodeURIComponent(clean)}?user.fields=protected`)
  const userId = user?.data?.id
  if (!userId) return []

  const screen = user.data?.username || clean
  const sources: ResearchAuditSource[] = []
  let paginationToken: string | undefined

  // max_results is 5–100 per page. Skip RTs + replies so seeds are original voice.
  while (sources.length < limit) {
    const pageSize = Math.min(100, Math.max(5, limit - sources.length))
    const params = new URLSearchParams({
      max_results: String(pageSize),
      exclude: 'retweets,replies',
      'tweet.fields': 'created_at,text,lang',
    })
    if (paginationToken) params.set('pagination_token', paginationToken)

    const page = await fetchXJson<{
      data?: Array<{ id?: string; text?: string; created_at?: string }>
      meta?: { next_token?: string; result_count?: number }
      errors?: Array<{ detail?: string }>
    }>(`/users/${userId}/tweets?${params.toString()}`)

    const tweets = page?.data || []
    if (!tweets.length) break

    for (const tweet of tweets) {
      if (!tweet.id || !tweet.text) continue
      const text = tweet.text.replace(/\s+/g, ' ').trim()
      if (text.length < 8) continue
      let date: string | undefined
      if (tweet.created_at) {
        const parsed = new Date(tweet.created_at)
        if (!Number.isNaN(parsed.getTime())) date = parsed.toISOString().slice(0, 10)
      }
      sources.push({
        id: `tweet-${tweet.id}`,
        title: `@${screen}`,
        url: statusUrl(screen, tweet.id),
        date,
        excerpt: text.slice(0, 480),
        kind: 'tweet',
        host: 'x.com',
      })
      if (sources.length >= limit) break
    }

    paginationToken = page?.meta?.next_token
    if (!paginationToken) break
  }

  if (sources.length) sources.push(profileSource(screen))
  return sources
}

/** Collect status IDs for a handle via Google (Serper) — fallback when X API is thin. */
async function gatherTweetsViaSerper(handle: string, limit: number): Promise<ResearchAuditSource[]> {
  const clean = handle.replace(/^@/, '').trim()
  if (!/^[A-Za-z0-9_]{1,15}$/.test(clean)) return []

  const queries = [
    `site:x.com/${clean}/status`,
    `site:twitter.com/${clean}/status`,
    `"x.com/${clean}/status"`,
    `from:${clean}`,
  ]
  const organic = (
    await Promise.all(queries.map(query => serperSearch(query, 12)))
  ).flat()

  type Candidate = { id: string; snippet: string }
  const candidates: Candidate[] = []
  const seen = new Set<string>()
  for (const hit of organic) {
    const parsed = hit.link ? parseStatusId(hit.link) : null
    if (!parsed) continue
    if (parsed.handle.toLowerCase() !== clean.toLowerCase()) continue
    if (seen.has(parsed.id)) continue
    seen.add(parsed.id)
    const snippet = [hit.snippet, hit.title].filter(Boolean).join(' — ').replace(/\s+/g, ' ').trim()
    candidates.push({ id: parsed.id, snippet })
    if (candidates.length >= limit * 2) break
  }

  // Expand in small parallel chunks. Protected accounts often fail syndication —
  // we still keep the durable status URL + Serper snippet.
  const sources: ResearchAuditSource[] = []
  const CHUNK = 6
  for (let i = 0; i < candidates.length && sources.length < limit; i += CHUNK) {
    const batch = candidates.slice(i, i + CHUNK)
    const expanded = await Promise.all(
      batch.map(item => expandTweet(clean, item.id, item.snippet)),
    )
    for (const item of expanded) {
      if (!item) continue
      sources.push(item)
      if (sources.length >= limit) break
    }
  }

  if (sources.length) sources.push(profileSource(clean))
  return sources
}

async function gatherTweetCandidates(handle: string, limit: number): Promise<ResearchAuditSource[]> {
  const viaApi = await gatherTweetsViaXApi(handle, limit)
  if (viaApi.filter(s => s.kind === 'tweet').length >= Math.min(20, limit)) {
    return viaApi
  }
  const viaSerper = await gatherTweetsViaSerper(handle, limit)
  // Prefer API rows when present; fill gaps from Serper by URL.
  if (!viaApi.length) return viaSerper
  const seen = new Set(viaApi.map(s => s.url))
  const merged = [...viaApi]
  for (const item of viaSerper) {
    if (seen.has(item.url)) continue
    seen.add(item.url)
    if (item.kind === 'tweet' && merged.filter(s => s.kind === 'tweet').length >= limit) continue
    if (item.kind === 'profile' && merged.some(s => s.kind === 'profile')) continue
    merged.push(item)
  }
  return merged
}

async function gatherSubstackPosts(slug: string, limit: number): Promise<ResearchAuditSource[]> {
  const clean = slug.replace(/^@/, '').trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(clean)) return []
  const feedUrl = `https://${clean}.substack.com/feed`
  try {
    const response = await fetch(feedUrl, {
      headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml' },
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) return []
    const xml = await response.text()
    const sources: ResearchAuditSource[] = []
    const items = xml.split(/<item[\s>]/i).slice(1)
    for (const item of items) {
      if (sources.length >= limit) break
      const title = (item.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>/i)
        || item.match(/<title>([^<]+)<\/title>/i))?.[1]?.trim() || clean
      const link = (item.match(/<link>([^<]+)<\/link>/i)?.[1]
        || item.match(/<guid[^>]*>([^<]+)<\/guid>/i)?.[1]
        || '').trim()
      if (!link.startsWith('http')) continue
      const dek = (item.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/i)
        || item.match(/<description>([^<]+)<\/description>/i))?.[1]
        ?.replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 280) || ''
      const pubDate = item.match(/<pubDate>([^<]+)<\/pubDate>/i)?.[1]
      let date: string | undefined
      if (pubDate) {
        const parsed = new Date(pubDate)
        if (!Number.isNaN(parsed.getTime())) date = parsed.toISOString().slice(0, 10)
      }
      sources.push({
        id: `substack-${sources.length + 1}`,
        title,
        url: link,
        date,
        excerpt: dek || title,
        kind: 'substack',
        host: `${clean}.substack.com`,
      })
    }
    if (sources.length) {
      sources.push({
        id: `substack-home-${clean}`,
        title: `${clean} on Substack`,
        url: `https://${clean}.substack.com`,
        excerpt: `Primary Substack publication for ${clean}.`,
        kind: 'profile',
        host: `${clean}.substack.com`,
      })
    }
    return sources
  } catch {
    return []
  }
}

/**
 * Detect social homes from maker intent and gather primary sources the model
 * can cite. Prefers official X API when TWITTER_BEARER_TOKEN is set; falls
 * back to Serper. Safe no-op when neither is available or no handle is found.
 */
export async function gatherResearchAuditSeeds(
  makerIntent: string,
  opts: { tweetLimit?: number; substackLimit?: number } = {},
): Promise<ResearchAuditSource[]> {
  const tweetLimit = opts.tweetLimit ?? 120
  const substackLimit = opts.substackLimit ?? 12
  const hints = extractGallerySocialHints(makerIntent)
  const jobs: Array<Promise<ResearchAuditSource[]>> = []
  if (hints.twitterHandle) {
    jobs.push(gatherTweetCandidates(hints.twitterHandle, tweetLimit))
  }
  if (hints.substackPublication) {
    jobs.push(gatherSubstackPosts(hints.substackPublication, substackLimit))
  }
  // If maker said "twitter user X" but extract missed a bare handle-ish name,
  // try a last-pass: "twitter user eigenrobot" already covered by extract.
  if (!jobs.length) return []
  const batches = await Promise.all(jobs)
  const seen = new Set<string>()
  const out: ResearchAuditSource[] = []
  for (const batch of batches) {
    for (const item of batch) {
      if (seen.has(item.url)) continue
      seen.add(item.url)
      out.push(item)
    }
  }
  return out
}

/** Format seeds for the generation user request. */
export function formatResearchAuditSeedContext(sources: ResearchAuditSource[]): string {
  if (!sources.length) return ''
  const tweets = sources.filter(source => source.kind === 'tweet')
  const posts = sources.filter(source => source.kind === 'substack')
  const homes = sources.filter(source => source.kind === 'profile')
  const lines: string[] = [
    '',
    'AUDIT SEED SOURCES — pre-fetched primary material. Prefer these over scrapers.',
    'Every body quote/link that uses one of these MUST appear in the Audit table with an S-id.',
    'HARD BAN — never cite, link, or list these hosts (even if web search returns them):',
    'twstalker.com, instalker.org, nitter.*, xcancel.com, sotwe.com, fxtwitter.com, vxtwitter.com, ssstwitter.com, or any other X/Twitter mirror/scraper.',
    'Tweet citations MUST be https://x.com/{handle}/status/{id} only. Profile pages are not quote sources.',
    'If a tweet is not in VERIFIED TWEETS below and you cannot confirm a real x.com status URL, omit the tweet — do not substitute a scraper.',
    'Excerpts may be full tweet text or a search-index snippet (common for protected accounts) — quote carefully and prefer the shortest faithful span.',
    'Spend remaining web search on interviews, essays, Substack, and major reporting — not on rediscovering tweets.',
    '',
  ]
  if (tweets.length) {
    lines.push(`VERIFIED TWEETS (${tweets.length}):`)
    tweets.forEach((source, index) => {
      const who = source.title.startsWith('@') ? source.title : `@${source.title}`
      lines.push(
        `- T${index + 1} · ${source.date || 'date unknown'} · ${source.url}`,
        `  ${who}: ${source.excerpt}`,
      )
    })
    lines.push('')
  }
  if (posts.length) {
    lines.push(`SUBSTACK POSTS (${posts.length}):`)
    posts.forEach((source, index) => {
      lines.push(
        `- P${index + 1} · ${source.date || 'date unknown'} · ${source.url}`,
        `  ${source.title}: ${source.excerpt}`,
      )
    })
    lines.push('')
  }
  if (homes.length) {
    lines.push('PRIMARY HOMES:')
    for (const source of homes) {
      lines.push(`- ${source.title}: ${source.url}`)
    }
    lines.push('')
  }
  return lines.join('\n')
}
