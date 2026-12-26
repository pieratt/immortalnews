import 'server-only'
import { potluckCleanText } from '@/lib/potluckShared'

/**
 * The part of Potluck that talks to X: find the post that carries a
 * potluck's address, and fetch the answers under it. Uses the app's bearer
 * token (`TWITTER_BEARER_TOKEN`), which reads public posts only.
 *
 * X bills each post and each person it returns, so every call here asks
 * for no more than it needs, and later looks ask only for what is new.
 * A thread is fetched without its people: who wrote each answer is
 * learned free from X's embed endpoint (the one embedded posts are drawn
 * from), and bought from the API only for whoever that cannot name.
 */

const X_API = 'https://api.x.com/2'

/** Recent search goes back seven days. Older threads need the full archive. */
const RECENT_WINDOW_MS = 6.5 * 24 * 60 * 60 * 1000

const TWEET_FIELDS = 'tweet.fields=created_at,author_id,conversation_id,referenced_tweets,attachments,entities,note_tweet'
const MEDIA_FIELDS = 'media.fields=url,preview_image_url,type,alt_text'
const USER_FIELDS = 'user.fields=name,username,profile_image_url'

/** A post with its author: for the one post a potluck hangs from. */
const POST_FIELDS = [TWEET_FIELDS, 'expansions=author_id,attachments.media_keys', USER_FIELDS, MEDIA_FIELDS].join('&')
/** Posts without their authors, who cost twice what a post does. */
const THREAD_FIELDS = [TWEET_FIELDS, 'expansions=attachments.media_keys', MEDIA_FIELDS].join('&')

/** Who wrote a post. */
export type XAuthor = { handle: string; name: string; avatar: string | null }

export type XPost = {
  id: string
  conversationId: string | null
  authorId: string | null
  handle: string
  name: string
  avatar: string | null
  text: string
  media: { url: string; alt: string }[]
  replyToId: string | null
  postedAt: Date
}

/** Why X turned a call down, in the few kinds the potluck acts on. */
export class XApiError extends Error {
  constructor(
    readonly kind: 'credits' | 'auth' | 'rate' | 'missing-token' | 'other',
    readonly status: number,
    detail: string,
  ) {
    super(`X API ${status || ''} ${kind}: ${detail}`.trim())
    this.name = 'XApiError'
  }
}

type XUrlEntity = { url?: string; expanded_url?: string; media_key?: string }
type XRawPost = {
  id: string
  text?: string
  created_at?: string
  author_id?: string
  conversation_id?: string
  referenced_tweets?: { type?: string; id?: string }[]
  attachments?: { media_keys?: string[] }
  entities?: { urls?: XUrlEntity[] }
  note_tweet?: { text?: string; entities?: { urls?: XUrlEntity[] } }
}
type XRawUser = { id: string; name?: string; username?: string; profile_image_url?: string }
type XRawMedia = { media_key: string; type?: string; url?: string; preview_image_url?: string; alt_text?: string }
export type XResponse = {
  data?: XRawPost | XRawPost[]
  includes?: { users?: XRawUser[]; media?: XRawMedia[] }
  meta?: { next_token?: string; newest_id?: string; result_count?: number }
}

/**
 * X writes every link as a short t.co address. Put the real address
 * back, and drop the ones that only stand for an attached picture.
 */
function withRealLinks(text: string, urls: XUrlEntity[] | undefined) {
  let out = text
  for (const entity of urls ?? []) {
    if (!entity.url) continue
    const real = entity.media_key || /\/(photo|video)\/\d+$/.test(entity.expanded_url || '')
      ? ''
      : entity.expanded_url || entity.url
    out = out.split(entity.url).join(real)
  }
  // A picture's link that came with no entity to say so.
  return out.replace(/\s*https:\/\/t\.co\/[A-Za-z0-9]+\s*$/, '').replace(/[ \t]+\n/g, '\n').trim()
}

/** X hands out a 48px portrait. The same picture comes larger under another name. */
function largerAvatar(url: string | undefined) {
  return url ? url.replace(/_normal(\.[a-z]+)$/i, '_bigger$1') : null
}

/** The posts in one answer from X, with each one's author and pictures joined on. */
export function xPostsFromResponse(body: XResponse): XPost[] {
  const raw = Array.isArray(body.data) ? body.data : body.data ? [body.data] : []
  const users = new Map((body.includes?.users ?? []).map(user => [user.id, user]))
  const media = new Map((body.includes?.media ?? []).map(one => [one.media_key, one]))
  return raw.map(post => {
    const user = post.author_id ? users.get(post.author_id) : undefined
    // A long post's `text` stops short. The whole of it is in `note_tweet`.
    const long = post.note_tweet?.text
    const text = withRealLinks(long || post.text || '', long ? post.note_tweet?.entities?.urls : post.entities?.urls)
    const pictures = (post.attachments?.media_keys ?? [])
      .map(key => media.get(key))
      .map(one => ({ url: one?.url || one?.preview_image_url || '', alt: one?.alt_text || '' }))
      .filter(one => one.url)
    return {
      id: post.id,
      conversationId: post.conversation_id ?? null,
      authorId: post.author_id ?? null,
      // Left empty when the answer did not name its people; `xFillAuthors` names them.
      handle: user?.username || '',
      name: user?.name || user?.username || '',
      avatar: largerAvatar(user?.profile_image_url),
      text: potluckCleanText(text),
      media: pictures,
      replyToId: post.referenced_tweets?.find(ref => ref.type === 'replied_to')?.id ?? null,
      postedAt: post.created_at ? new Date(post.created_at) : new Date(),
    }
  })
}

/** A post whose author could not be named still gets a link that works: x.com/i/status/{id}. */
function withSomeAuthor(post: XPost): XPost {
  return post.handle ? post : { ...post, handle: 'i', name: post.name || 'Someone' }
}

async function xGet(path: string): Promise<XResponse> {
  // Used as copied from the portal: these tokens hold literal %2F and %3D, and decoding them breaks them.
  const bearer = process.env.TWITTER_BEARER_TOKEN?.trim()
  if (!bearer) throw new XApiError('missing-token', 0, 'TWITTER_BEARER_TOKEN is not set')
  let response: Response
  try {
    response = await fetch(`${X_API}${path}`, {
      headers: { Authorization: `Bearer ${bearer}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
      cache: 'no-store',
    })
  } catch (error) {
    throw new XApiError('other', 0, error instanceof Error ? error.message : 'request failed')
  }
  if (response.ok) return await response.json() as XResponse
  const detail = (await response.text().catch(() => '')).slice(0, 300)
  const kind = response.status === 402
    ? 'credits'
    : response.status === 401 || response.status === 403
      ? 'auth'
      : response.status === 429
        ? 'rate'
        : 'other'
  throw new XApiError(kind, response.status, detail)
}

/** One post by its id. Null when X has none by that id that the public can see. */
export async function xFetchPost(id: string): Promise<XPost | null> {
  const body = await xGet(`/tweets/${encodeURIComponent(id)}?${POST_FIELDS}`)
  const post = xPostsFromResponse(body)[0]
  return post ? withSomeAuthor(post) : null
}

/**
 * The post that carries an address, by searching the last week for it.
 * If the address has been posted more than once, the first post that
 * began a thread of its own wins: that is the one people answer.
 */
export async function xFindPostWithAddress(address: string): Promise<XPost | null> {
  const query = `url:"${address}" -is:retweet`
  const body = await xGet(`/tweets/search/recent?query=${encodeURIComponent(query)}&max_results=10&${POST_FIELDS}`)
  const posts = xPostsFromResponse(body).map(withSomeAuthor).sort((a, b) => a.postedAt.getTime() - b.postedAt.getTime())
  return posts.find(post => post.conversationId === post.id && !post.replyToId) ?? posts[0] ?? null
}

/**
 * The answers in a thread, oldest first, and the id of the newest one
 * X knows of. `sinceId` asks only for what came after an earlier look.
 * `limit` caps how many are fetched, and so what the look can cost.
 * The posts come without their authors' names: see `xFillAuthors`.
 */
export async function xFetchThread(
  rootId: string,
  options: { rootPostedAt: Date; sinceId?: string | null; limit: number },
): Promise<{ posts: XPost[]; newestId: string | null }> {
  const old = Date.now() - options.rootPostedAt.getTime() > RECENT_WINDOW_MS
  const params = new URLSearchParams({ query: `conversation_id:${rootId}`, max_results: '100' })
  if (options.sinceId) params.set('since_id', options.sinceId)
  // The archive looks back thirty days unless it is told where to start.
  else if (old) params.set('start_time', options.rootPostedAt.toISOString().replace(/\.\d+Z$/, 'Z'))
  const base = `/tweets/search/${old ? 'all' : 'recent'}?${params}&${THREAD_FIELDS}`

  const posts: XPost[] = []
  let newestId: string | null = null
  let next: string | undefined
  do {
    const body = await xGet(next ? `${base}&next_token=${encodeURIComponent(next)}` : base)
    // Pages come newest first, so the first page names the newest post.
    newestId ??= body.meta?.newest_id ?? null
    posts.push(...xPostsFromResponse(body))
    next = body.meta?.next_token
  } while (next && posts.length < options.limit)

  posts.sort((a, b) => a.postedAt.getTime() - b.postedAt.getTime())
  return { posts: posts.filter(post => post.id !== rootId).slice(0, options.limit), newestId }
}

type Embed = {
  id_str?: string
  text?: string
  created_at?: string
  display_text_range?: [number, number]
  in_reply_to_status_id_str?: string
  user?: { id_str?: string; name?: string; screen_name?: string; profile_image_url_https?: string }
  mediaDetails?: { media_url_https?: string; type?: string; ext_alt_text?: string }[]
  entities?: { urls?: { url?: string; expanded_url?: string }[] }
}

/** The token X's own embed widget derives from the post id. */
function embedToken(id: string) {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '')
}

/**
 * One post as X's embed endpoint gives it, free and without a token.
 * It cuts long posts short. Null when it will not give the post.
 */
export async function xEmbedPost(id: string): Promise<XPost | null> {
  const response = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${embedToken(id)}`, {
    headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  }).catch(() => null)
  if (!response?.ok) return null
  const data = await response.json().catch(() => null) as Embed | null
  if (!data?.user?.screen_name) return null
  const [from, to] = data.display_text_range ?? [0, (data.text ?? '').length]
  // The range counts characters, not UTF-16 units, so cut by code point.
  let text = [...(data.text ?? '')].slice(from, to).join('')
  for (const link of data.entities?.urls ?? []) {
    if (link.url && link.expanded_url) text = text.split(link.url).join(link.expanded_url)
  }
  return {
    id,
    conversationId: null,
    authorId: data.user.id_str ?? null,
    handle: data.user.screen_name,
    name: data.user.name || data.user.screen_name,
    avatar: largerAvatar(data.user.profile_image_url_https),
    text: potluckCleanText(text),
    media: (data.mediaDetails ?? [])
      .filter(one => one.type === 'photo' && one.media_url_https)
      .map(one => ({ url: one.media_url_https!, alt: one.ext_alt_text || '' })),
    replyToId: data.in_reply_to_status_id_str ?? null,
    postedAt: data.created_at ? new Date(data.created_at) : new Date(),
  }
}

/** People by id from the API, a hundred at a time. Billed per person. */
async function xLookUpUsers(ids: string[]): Promise<Map<string, XAuthor>> {
  const found = new Map<string, XAuthor>()
  for (let at = 0; at < ids.length; at += 100) {
    const chunk = ids.slice(at, at + 100)
    const body = await xGet(`/users?ids=${chunk.join(',')}&${USER_FIELDS}`) as { data?: XRawUser[] }
    for (const user of body.data ?? []) {
      if (user.username) found.set(user.id, { handle: user.username, name: user.name || user.username, avatar: largerAvatar(user.profile_image_url) })
    }
  }
  return found
}

/**
 * Name the authors of posts fetched without them. Whoever `known`
 * already names costs nothing; the rest are read off one post each from
 * the embed endpoint, a few at a time; only those it will not name are
 * looked up, and paid for. Changes the posts in place.
 */
export async function xFillAuthors(posts: XPost[], known: Map<string, XAuthor>) {
  const authors = new Map(known)
  const missing = new Map<string, string>()
  for (const post of posts) {
    if (post.handle || !post.authorId || authors.has(post.authorId) || missing.has(post.authorId)) continue
    missing.set(post.authorId, post.id)
  }

  const queue = [...missing]
  const work = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [authorId, postId] = next
      const embedded = await xEmbedPost(postId)
      if (embedded?.authorId === authorId) {
        authors.set(authorId, { handle: embedded.handle, name: embedded.name, avatar: embedded.avatar })
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, work))

  const unnamed = [...missing.keys()].filter(id => !authors.has(id))
  if (unnamed.length) {
    try {
      for (const [id, author] of await xLookUpUsers(unnamed)) authors.set(id, author)
    } catch (error) {
      // Better a post with no name on it than no post.
      console.warn('Potluck: could not look up authors', unnamed.length, error instanceof Error ? error.message : error)
    }
  }

  for (const post of posts) {
    const author = post.handle || !post.authorId ? null : authors.get(post.authorId)
    if (author) Object.assign(post, author)
    if (!post.handle) Object.assign(post, withSomeAuthor(post))
  }
  return { free: missing.size - unnamed.length, paid: unnamed.filter(id => authors.has(id)).length, known: known.size }
}
