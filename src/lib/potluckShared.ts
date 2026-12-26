/**
 * Potluck: a page that gathers the replies to one post on X into a
 * list. This file holds what the server and the browser both need: the
 * shapes, the addresses, and the sorting of posts into a list. Nothing
 * here touches the database or the network.
 */

import { CANONICAL_SITE_HOST } from '@/lib/siteHosts'

/** What a potluck reads the answers for. */
export type PotluckKind = 'books' | 'oatmeal'

export const POTLUCK_KINDS: PotluckKind[] = ['books', 'oatmeal']

/** The words a kind of potluck is spoken of in, from the banner to the last card. */
export type PotluckKindInfo = {
  /** What the banner is called. */
  label: string
  /** What clicking the banner does. */
  start: string
  /** The heading of a potluck's page. */
  title: string
  /** One thing brought, and many. */
  one: string
  many: string
  /** The pile the maker moves things to once done with them, and the buttons that move them. */
  done: string
  doIt: string
  undo: string
  /** The post the maker is offered to start from. The link goes after it. */
  ask: string
  /** The last card, an invitation to answer. */
  invite: string
  /** Where the pictures come from, said at the foot of the page. */
  pictures: string
}

export const POTLUCK_KIND: Record<PotluckKind, PotluckKindInfo> = {
  books: {
    label: 'Favorite Books',
    start: 'Start a reading list',
    title: 'Reading list',
    one: 'book',
    many: 'books',
    done: 'Read',
    doIt: 'Read it',
    undo: 'Back to the list',
    ask: 'What’s the best book you’ve ever read? Reply with yours and I’ll gather them all here:',
    invite: 'What’s your favorite?',
    pictures: 'Covers from Open Library',
  },
  oatmeal: {
    label: 'Oatmeal Recipes',
    start: 'Start an oatmeal potluck',
    title: 'Oatmeal recipes',
    one: 'recipe',
    many: 'recipes',
    done: 'Made',
    doIt: 'Made it',
    undo: 'Back to the list',
    ask: 'How do you make your oatmeal? Reply with your recipe and I’ll gather them all here:',
    invite: 'How do you make yours?',
    pictures: 'Pictures from the posts',
  },
}

export function isPotluckKind(value: unknown): value is PotluckKind {
  return typeof value === 'string' && (POTLUCK_KINDS as string[]).includes(value)
}

/** A kind read back from the database, where it is a plain string. */
export function potluckKindOf(value: string): PotluckKind {
  return isPotluckKind(value) ? value : 'books'
}

/** One thing found in a post, as it is stored on the post. */
export type PotluckItem = {
  /** The same for the same book wherever it turns up, so two answers naming it land on one card. */
  key: string
  title: string
  /** Under the title: a book's author, a recipe's main ingredients. */
  creator: string
  cover: string | null
  link: string | null
  /** The words in the post that point at it, to be marked in the text. Empty when none do. */
  quote: string
}

/** A post as the list needs it. */
export type PotluckPostRow = {
  postId: string
  authorId: string | null
  handle: string
  name: string
  avatar: string | null
  text: string
  postedAt: Date | string
  items: PotluckItem[] | null
}

export type PotluckReply = {
  postId: string
  url: string
  handle: string
  name: string
  avatar: string | null
  text: string
  quote: string
  /** Said by the person who started the potluck. */
  own: boolean
  postedAt: string
}

export type PotluckCard = {
  key: string
  title: string
  creator: string
  cover: string | null
  link: string | null
  read: boolean
  replies: PotluckReply[]
}

export type PotluckRoot = {
  postId: string
  url: string
  handle: string
  name: string
  avatar: string | null
  text: string
}

export type PotluckView = {
  slug: string
  kind: PotluckKind
  /** The post carrying this potluck's address, once it has been found. */
  root: PotluckRoot | null
  cards: PotluckCard[]
  /** Posts fetched and not yet read. */
  unread: number
  /** How the last look at X went: `ok`, `credits`, `error`, or null before the first. */
  syncState: string | null
  /** The viewer started this potluck. */
  owner: boolean
  /** The member who started it, where they have a page here. */
  maker: { handle: string; name: string } | null
}

export function potluckPath(slug: string) {
  return `/potluck/${slug}`
}

/** The address as it is searched for on X: no scheme, always the live host. */
export function potluckAddress(slug: string) {
  return `${CANONICAL_SITE_HOST}${potluckPath(slug)}`
}

/**
 * The link a maker posts. Always the live site, whichever host the
 * potluck was started from, so the search on X finds it.
 */
export function potluckUrl(slug: string) {
  return `https://${potluckAddress(slug)}`
}

/**
 * The link to hand someone from a page at `here`: the live site's,
 * except on a machine being worked on, where the live site may not
 * have the potluck's page yet.
 */
export function potluckShareUrl(slug: string, here: { origin: string; hostname: string }) {
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(here.hostname) || here.hostname.endsWith('.localhost')
  return local ? `${here.origin}${potluckPath(slug)}` : potluckUrl(slug)
}

export function xPostUrl(handle: string, postId: string) {
  return `https://x.com/${handle}/status/${postId}`
}

/** Opens X's composer as an answer to a post. */
export function xReplyUrl(postId: string) {
  return `https://x.com/intent/post?in_reply_to=${postId}`
}

/** Opens X's composer with a link already in it, and words before it when given. */
export function xComposeUrl(url: string, text?: string) {
  const params = new URLSearchParams(text ? { text, url } : { url })
  return `https://x.com/intent/post?${params}`
}

/** The id out of a post's address on X, or null when it is not one. */
export function xPostIdFromUrl(url: string): string | null {
  const match = url.trim().match(/(?:x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/status(?:es)?\/(\d{5,25})/i)
  return match ? match[1] : null
}

function plain(text: string) {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    // "Razor's" and "Razors" are one word, not two.
    .replace(/['‘’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/**
 * A key for a book nobody could look up: its title and its author's
 * last name, plainly spelled. A leading "the" does not count.
 */
export function potluckItemKey(title: string, creator: string) {
  const name = plain(title).replace(/^(the|a|an) /, '')
  const last = plain(creator).split(' ').filter(Boolean).pop() || ''
  return `t:${name}${last ? `|${last}` : ''}`
}

/**
 * A recipe's key. Two people's oatmeal is never quite the same dish, so
 * each recipe keeps a card of its own, named for the post it came in.
 */
export function potluckRecipeKey(postId: string, at: number) {
  return `r:${postId}:${at}`
}

/**
 * A post's text as a person reads it: without the names it answers to
 * at the front, and with `&amp;` and its kin turned back into marks.
 */
export function potluckCleanText(text: string) {
  return text
    .replace(/^(?:\s*@[A-Za-z0-9_]{1,15})+\s*/, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim()
}

/**
 * A post's opening sentence, for the top of the page: the thing asked,
 * without everything said after it.
 */
export function potluckHeadline(text: string) {
  const first = text.trim().split('\n')[0].trim()
  const sentence = first.match(/^.{12,}?[.?!](?=\s|$)/)?.[0] ?? first
  const short = sentence.length > 140 ? `${sentence.slice(0, 137).trimEnd()}…` : sentence
  return short.charAt(0).toUpperCase() + short.slice(1)
}

/**
 * Where the quote sits in the text: the words before it, the quote as
 * the text has it, and the words after. Null when the text does not
 * hold it. Case and the curl of an apostrophe do not matter.
 */
export function potluckQuoteSplit(text: string, quote: string): [string, string, string] | null {
  const wanted = quote.trim()
  if (!wanted) return null
  const even = (value: string) => value.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  const at = even(text).indexOf(even(wanted))
  if (at < 0) return null
  return [text.slice(0, at), text.slice(at, at + wanted.length), text.slice(at + wanted.length)]
}

/**
 * Sort a potluck's posts into its list: one card a thing, under it
 * everyone who brought it. The things most people brought come first,
 * then the ones brought earliest.
 */
export function potluckCards(
  posts: PotluckPostRow[],
  readKeys: string[],
  rootAuthor: { authorId: string | null; handle: string } | null,
): PotluckCard[] {
  const read = new Set(readKeys)
  const cards = new Map<string, PotluckCard & { first: number }>()
  const byTime = [...posts].sort((a, b) => new Date(a.postedAt).getTime() - new Date(b.postedAt).getTime())
  for (const post of byTime) {
    for (const item of post.items ?? []) {
      if (!item?.key || !item.title) continue
      const posted = new Date(post.postedAt)
      let book = cards.get(item.key)
      if (!book) {
        book = {
          key: item.key,
          title: item.title,
          creator: item.creator,
          cover: item.cover,
          link: item.link,
          read: read.has(item.key),
          replies: [],
          first: posted.getTime(),
        }
        cards.set(item.key, book)
      }
      if (!book.cover && item.cover) book.cover = item.cover
      // One person saying it twice is one voice.
      if (book.replies.some(reply => reply.postId === post.postId)) continue
      const own = Boolean(rootAuthor) && (
        (rootAuthor!.authorId && post.authorId === rootAuthor!.authorId)
        || post.handle.toLowerCase() === rootAuthor!.handle.toLowerCase()
      )
      book.replies.push({
        postId: post.postId,
        url: xPostUrl(post.handle, post.postId),
        handle: post.handle,
        name: post.name,
        avatar: post.avatar,
        text: post.text,
        quote: item.quote,
        own: Boolean(own),
        postedAt: posted.toISOString(),
      })
    }
  }
  const voices = (card: PotluckCard) => new Set(card.replies.map(reply => reply.handle.toLowerCase())).size
  return [...cards.values()]
    .sort((a, b) => voices(b) - voices(a) || a.first - b.first)
    .map(({ first, ...card }) => (void first, card))
}
