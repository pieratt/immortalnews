import { forumTopic } from '@/lib/forumVeil'

export type BoardAuthor = {
  username: string
  slug: string
  avatarUrl: string | null
  title: string | null
  role?: string
}

export type BoardPost = {
  id: number
  comment: string | null
  createdAt: string
  updatedAt: string
  parentPostId: number | null
  rootPostId: number | null
  replyCount: number
  topic?: string | null
  userProfile: BoardAuthor
  url: {
    url: string
    title?: string | null
    description?: string | null
    domain?: string | null
    image1?: string | null
    id?: number
  } | null
  lastReply?: {
    id: number
    createdAt: string
    userProfile: BoardAuthor
  } | null
  participants?: BoardAuthor[]
  participantCount?: number
  /** The pictures posted in the thread, newest first. */
  images?: string[]
  /** The thread is an announcement until then. */
  announcedUntil?: string | null
  parent?: {
    id: number
    comment: string | null
  } | null
}

export type BoardDiscussion = {
  id: number
  hrefId: number
  title: string
  excerpt: string | null
  domain: string | null
  author: BoardAuthor
  createdAt: string
  lastAt: string
  lastAuthor: BoardAuthor
  replies: number
  topic: string
  participants: BoardAuthor[]
  participantCount: number
  parent: { id: number; title: string } | null
  /** The pictures posted in the thread, newest first. Empty where the list does not show them. */
  images: string[]
  /** An announcement until then; null for an ordinary thread. */
  announcedUntil: string | null
}

const PICTURE = /!\[[^\]]*\]\(\s*([^)\s]+)\s*\)/g
const PICTURE_FILE = /\.(?:png|jpe?g|gif|webp|avif)(?:$|[?#])/i

/**
 * The pictures in one post, in the order written: the ones in its text, then
 * one attached beside it. A picture under a spoiler is not among them.
 */
export function forumPostImages(comment: string | null | undefined, attached?: string | null): string[] {
  const open = hideForumSpoilers(stripForumQuote(comment).text)
  const found: string[] = []
  for (const match of open.matchAll(PICTURE)) {
    if (/^https:\/\//i.test(match[1]) && !found.includes(match[1])) found.push(match[1])
  }
  if (attached && /^https:\/\//i.test(attached) && PICTURE_FILE.test(attached) && !found.includes(attached)) {
    found.push(attached)
  }
  return found
}

export const FORUM_ROW_IMAGES = 12

/** A thread's pictures for the front page, newest first, from its posts given newest first. */
export function forumThreadImages(
  posts: { comment: string | null; url?: { url: string } | null }[],
  limit = FORUM_ROW_IMAGES,
): string[] {
  const found: string[] = []
  for (const post of posts) {
    for (const image of forumPostImages(post.comment, post.url?.url).reverse()) {
      if (!found.includes(image)) found.push(image)
      if (found.length >= limit) return found
    }
  }
  return found
}

/** A small copy of a picture, whole. Cloudinary shrinks one to fit; any other picture is used as it is. */
export function forumThumb(url: string, size = 120): string {
  // c_limit only makes it smaller, to fit inside size × size. Never cut to a square.
  const cut = `c_limit,w_${size},h_${size},q_auto,f_auto`
  return url.replace(
    /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?!c_(?:fill|limit))/,
    `$1${cut}/`,
  )
}

const TITLE_LIMIT = 140
/** The longest title a thread shows in full. The title field stops here. */
export const FORUM_TITLE_LIMIT = TITLE_LIMIT
const EXCERPT_LIMIT = 180

function oneLine(value: string | null | undefined) {
  const text = value?.replace(/\s+/g, ' ').trim()
  return text && text !== '/' ? text : ''
}

function clip(text: string, limit: number) {
  if (text.length <= limit) return text
  return `${text.slice(0, limit).trim()}…`
}

/** Picture markdown is the image, not a title or a leftover `![image]()`. */
function isImageMarkdown(line: string) {
  return /^!\[[^\]]*\]\([^)]*\)$/.test(line)
}

/**
 * Words or a picture the author hid: ||like this||. The marks hug what they
 * hide, so "a || b" written out in a post is not one. It may run over lines.
 */
export const FORUM_SPOILER = '\\|\\|(?=\\S)([\\s\\S]+?)(?<=\\S)\\|\\|'

/** For a list row, a title or a quote: what was hidden stays hidden there too. */
export function hideForumSpoilers(text: string) {
  return text.replace(new RegExp(FORUM_SPOILER, 'g'), '[spoiler]')
}

/**
 * A reply that quotes another post stores that id on the first line,
 * followed on the same line by the words it quotes, when only some were highlighted.
 */
export function stripForumQuote(comment: string | null | undefined): { quoteId: number | null; text: string; words: string | null } {
  const raw = comment?.trim() && comment.trim() !== '/' ? comment.trim() : ''
  const match = raw.match(/^«(\d+)»([^\n]*)\n?/)
  if (!match) return { quoteId: null, text: raw, words: null }
  return { quoteId: Number(match[1]), text: raw.slice(match[0].length).trim(), words: match[2].trim() || null }
}

/** The first line of a reply that quotes a post: its id, and the words quoted if not the whole post. */
export function forumQuoteMark(id: number, words?: string | null) {
  return words ? `«${id}» ${words}` : `«${id}»`
}

export const FORUM_QUOTE_WORDS_MAX = 400

/**
 * The words a member highlighted in a post to answer, if they really are in it.
 * The page shows a post formatted (links, bold, line breaks) while it is stored as typed,
 * so only the letters and numbers are compared. Nothing else can be put in someone's mouth.
 */
export function forumQuoteWords(words: unknown, quoted: string): string | null {
  if (typeof words !== 'string') return null
  const said = words.replace(/\s+/g, ' ').trim()
  const fold = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
  const want = fold(said)
  // A link shows only its words, and a picture shows none.
  const whole = fold(quoted.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'))
  // Highlighting all of it is just a reply.
  if (!want || !whole.includes(want) || want === whole) return null
  return Array.from(said).slice(0, FORUM_QUOTE_WORDS_MAX).join('').trim()
}

/** A title as typed into its own field: one line, tidy, no longer than a thread shows. */
export function forumTitleLine(raw: string) {
  return oneLine(raw).slice(0, TITLE_LIMIT).trim()
}

/**
 * A thread is stored as its title on the first line and the post under it.
 * Take the two apart for editing: only when the first line really is the title
 * the thread shows (a thread named after its link has no title line to lift).
 */
export function splitForumTitle(text: string, title: string): { title: string; body: string } {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const first = oneLine(lines[0])
  // A title with something hidden in it is shown with that covered: it is still the title.
  if (!first || (first !== title.trim() && hideForumSpoilers(first) !== title.trim())) return { title: '', body: text }
  return { title: first, body: lines.slice(1).join('\n').replace(/^\n+/, '') }
}

export function discussionCopy(post: Pick<BoardPost, 'comment' | 'url'>): {
  title: string
  excerpt: string | null
} {
  const comment = hideForumSpoilers(stripForumQuote(post.comment).text)
  const urlTitle = oneLine(post.url?.title)
  const urlDescription = oneLine(post.url?.description)
  const lines = comment.split('\n').map(line => oneLine(line)).filter(line => line && !isImageMarkdown(line))
  const [firstLine, ...rest] = lines
  const title = clip(firstLine || urlTitle || oneLine(post.url?.domain) || 'Post', TITLE_LIMIT)
  const leftover = rest.join(' ')
  const excerptSource = leftover || (title !== urlTitle ? urlTitle : '') || urlDescription
  const excerpt = excerptSource && excerptSource !== title ? clip(excerptSource, EXCERPT_LIMIT) : null
  return { title, excerpt }
}

export function forumDomain(domain: string | null | undefined) {
  return domain?.replace(/^www\./, '') || null
}

export function forumTime(iso: string, now = new Date()) {
  const date = new Date(iso)
  const delta = now.getTime() - date.getTime()
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  if (delta < minute) return 'just now'
  if (delta < hour) {
    const n = Math.max(1, Math.round(delta / minute))
    return `${n} minute${n === 1 ? '' : 's'} ago`
  }
  if (delta < day) {
    const n = Math.max(1, Math.round(delta / hour))
    return `${n} hour${n === 1 ? '' : 's'} ago`
  }
  if (delta < 7 * day) {
    const n = Math.max(1, Math.round(delta / day))
    return `${n} day${n === 1 ? '' : 's'} ago`
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  })
}

/** How long ago, in a word: now, 20m, 5h, 3d, 10w. */
export function forumAgo(iso: string, now = new Date()) {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutes < 5) return 'now'
  if (minutes < 60) return `${minutes}m`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h`
  if (minutes < 60 * 24 * 14) return `${Math.floor(minutes / (60 * 24))}d`
  return `${Math.floor(minutes / (60 * 24 * 7))}w`
}

/**
 * A member's presence in a word: "online" while they are around, then how long
 * since, and a dash for someone not seen since presence began being recorded.
 */
export function forumLastSeen(iso: string | null | undefined, now: Date = new Date()) {
  if (!iso) return '—'
  const ago = forumAgo(iso, now)
  return ago === 'now' ? 'online' : `${ago} ago`
}

/**
 * A member's website as typed on their profile, made into a link that is safe
 * to follow and a short name to show for it. Nothing when there is none.
 */
export function forumSite(website: string | null | undefined) {
  const site = website?.trim() || ''
  if (!site || /\s/.test(site)) return null
  const href = /^https?:\/\//i.test(site) ? site : `https://${site}`
  const label = href.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '')
  return label ? { href, label } : null
}

/** Read marks began on this day. Threads that have been quiet since are not held against anyone. */
export const FORUM_UNREAD_SINCE = '2026-12-11T00:00:00Z'

/**
 * Has this thread moved since the member last opened it? Never opened counts
 * as unread, unless it went quiet before read marks existed. A thread whose
 * latest word is the member's own does not.
 */
export function forumUnread(
  row: { id: number; lastAt: string; lastAuthor: { username: string; slug?: string } },
  seen: Record<string, string>,
  me: { username: string; slug?: string } | null | undefined,
  since = FORUM_UNREAD_SINCE,
) {
  if (me && (row.lastAuthor.slug && me.slug ? row.lastAuthor.slug === me.slug : row.lastAuthor.username === me.username)) {
    return false
  }
  const last = seen[String(row.id)]
  const moved = new Date(row.lastAt).getTime()
  if (!last) return moved >= new Date(since).getTime()
  return new Date(last).getTime() < moved
}

export function discussionRows(posts: BoardPost[]): BoardDiscussion[] {
  return [...posts]
    .filter(post => post.parentPostId == null)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .map(post => {
      const copy = discussionCopy(post)
      const last = post.lastReply
      const participants = post.participants?.length
        ? post.participants
        : [post.userProfile]
      return {
        id: post.id,
        hrefId: post.id,
        title: copy.title,
        excerpt: copy.excerpt,
        domain: forumDomain(post.url?.domain),
        author: post.userProfile,
        createdAt: post.createdAt,
        lastAt: last?.createdAt || post.updatedAt,
        lastAuthor: last?.userProfile || post.userProfile,
        replies: post.replyCount,
        topic: forumTopic(post.topic),
        participants,
        participantCount: post.participantCount ?? participants.length,
        parent: null,
        images: post.images || [],
        announcedUntil: post.announcedUntil || null,
      }
    })
}

/** A member's own posts, each linking at the thread they belong to. */
export function activityRows(posts: BoardPost[]): BoardDiscussion[] {
  return [...posts]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map(post => {
      const copy = discussionCopy(post)
      const hrefId = post.parentPostId == null
        ? post.id
        : (post.rootPostId ?? post.parentPostId ?? post.id)
      const parent = post.parent
        ? { id: post.parent.id, title: discussionCopy({ comment: post.parent.comment, url: null }).title }
        : null
      return {
        id: post.id,
        hrefId,
        title: post.parentPostId == null ? copy.title : (copy.title === 'Post' ? 'Reply' : copy.title),
        excerpt: copy.excerpt,
        domain: forumDomain(post.url?.domain),
        author: post.userProfile,
        createdAt: post.createdAt,
        lastAt: post.createdAt,
        lastAuthor: post.userProfile,
        replies: post.parentPostId == null ? post.replyCount : 0,
        topic: forumTopic(post.topic),
        participants: [post.userProfile],
        participantCount: 1,
        parent,
        images: [],
        announcedUntil: null,
      }
    })
}
