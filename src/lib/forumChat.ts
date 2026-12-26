import type { ForumReaction } from '@/lib/forumReactions'
import { isImageUrl } from '@/lib/utils'

/** The forum's chatroom: one room, short lines, members only. */

export const FORUM_CHAT_MAX = 500
/** How many lines a member gets when they open the room. */
export const FORUM_CHAT_BACKLOG = 80
/** One member cannot say more than this many lines inside the window below. */
export const FORUM_CHAT_BURST = 6
export const FORUM_CHAT_BURST_MS = 10_000

/** The line another one answers, cut down to a glance. */
export type ForumChatReplyTo = { id: number; username: string; text: string }

export type ForumChatLine = {
  id: number
  text: string
  at: string
  username: string
  slug: string
  /** Its author changed what it says after saying it. */
  edited?: boolean
  /** The emoji members have put on it, as this reader sees them. Left out when there are none. */
  reactions?: ForumReaction[]
  /** The line this one answers. Left out when there is none, or it has since been deleted. */
  replyTo?: ForumChatReplyTo
  /** A line this member has sent that the server has not answered for yet. */
  pending?: boolean
}

/** What a member typed, made fit to keep: trimmed, no runs of blank lines, never longer than the limit. Null when nothing is left. */
export function forumChatText(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const text = input
    .replace(/\r\n?/g, '\n')
    // Control characters other than a line break have no business in a line of chat.
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!text) return null
  return Array.from(text).slice(0, FORUM_CHAT_MAX).join('').trim() || null
}

/**
 * What the room looks like after the server has been asked: exactly the lines
 * it sent, so an edit shows and a deleted line is simply not there, with this
 * member's sent-but-unanswered lines after them.
 */
export function refreshForumChat(have: ForumChatLine[], got: ForumChatLine[]): ForumChatLine[] {
  return [...[...got].sort((a, b) => a.id - b.id), ...have.filter(line => line.pending)]
}

/** Fold lines the server has just confirmed into the ones on screen: no line twice, oldest first, sent-but-unanswered lines last. */
export function mergeForumChat(have: ForumChatLine[], got: ForumChatLine[]): ForumChatLine[] {
  const byId = new Map<number, ForumChatLine>()
  for (const line of have) if (!line.pending) byId.set(line.id, line)
  for (const line of got) byId.set(line.id, line)
  const settled = Array.from(byId.values()).sort((a, b) => a.id - b.id)
  return [...settled, ...have.filter(line => line.pending)]
}

/** The newest line the server has confirmed, or 0. */
export function lastForumChatId(lines: ForumChatLine[]): number {
  let last = 0
  for (const line of lines) if (!line.pending && line.id > last) last = line.id
  return last
}

/** How often a shut or long-quiet room is checked for news. Every ask wakes the database, so not often. */
export const FORUM_CHAT_IDLE_MS = 10 * 60_000

/**
 * How long an open room waits before asking for new lines again.
 * Quick while it is talking, slower as it goes quiet.
 */
export function forumChatWait(quietMs: number): number {
  if (quietMs < 2 * 60_000) return 4_000
  if (quietMs < 10 * 60_000) return 15_000
  return FORUM_CHAT_IDLE_MS
}

export type ForumChatPart = { text: string; href?: string }

/** Split a line into plain text and the links in it. */
export function forumChatParts(text: string): ForumChatPart[] {
  const parts: ForumChatPart[] = []
  const link = /https?:\/\/[^\s<>"']+/g
  let from = 0
  for (const match of text.matchAll(link)) {
    // A full stop or bracket after a link belongs to the sentence, not the address.
    const href = match[0].replace(/[.,!?;:)\]]+$/, '')
    const at = match.index ?? 0
    if (at > from) parts.push({ text: text.slice(from, at) })
    parts.push({ text: href, href })
    from = at + href.length
  }
  if (from < text.length) parts.push({ text: text.slice(from) })
  return parts
}

export const FORUM_CHAT_GLANCE = 120

/** A line as it reads above its answer: one row, short, a picture named rather than spelled out. */
export function forumChatGlance(text: string): string {
  const said = forumChatParts(text)
    .map(part => (part.href ? (isImageUrl(part.href) ? '[image]' : part.href.replace(/^https?:\/\/(www\.)?/, '')) : part.text))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  const letters = Array.from(said)
  return letters.length > FORUM_CHAT_GLANCE ? `${letters.slice(0, FORUM_CHAT_GLANCE - 1).join('').trimEnd()}…` : said
}

export const FORUM_CHAT_QUOTE_MAX = 400

/**
 * The words a member highlighted to answer, if they really are part of the line.
 * Spacing is evened out; anything that is not in the line is dropped, so a quote can't be made up.
 */
export function forumChatQuote(quote: unknown, text: string): string | null {
  if (typeof quote !== 'string') return null
  const even = (words: string) => words.replace(/\s+/g, ' ').trim()
  const said = even(quote)
  if (!said || !even(text).includes(said)) return null
  // A highlight of the whole line is just a reply.
  if (said === even(text)) return null
  return Array.from(said).slice(0, FORUM_CHAT_QUOTE_MAX).join('')
}
