/**
 * Reactions: any emoji under a post, with how many pressed it and who.
 * One of each per member per post. Plain rules only: nothing here reads the database.
 */

/** The row offered first. Anything else is typed from the member's own emoji keyboard. */
export const FORUM_REACTIONS = ['💣', '🤔', '❤️', '🙏'] as const

/** How many different emoji one post may carry, so they never become a wall. */
export const FORUM_REACTIONS_A_POST = 12

const EMOJI = /^(?:\p{Regional_Indicator}{2}|[0-9#*]️?⃣|\p{Extended_Pictographic})/u
const VARIATION = '️'

function graphemes(text: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), part => part.segment)
  }
  return Array.from(text)
}

/** The same emoji is always stored the same way: a bare heart and a red heart are one. */
function settle(emoji: string) {
  const points = Array.from(emoji)
  if (points.length === 1 && !/\p{Emoji_Presentation}/u.test(emoji)) return `${emoji}${VARIATION}`
  return emoji
}

/** The emoji, when this is exactly one emoji and nothing else. */
export function forumEmoji(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (!text || text.length > 40) return null
  const parts = graphemes(text)
  if (parts.length !== 1 || !EMOJI.test(parts[0])) return null
  return settle(parts[0])
}

/** The first emoji in what was typed into the box, whatever else came with it. */
export function firstForumEmoji(typed: string): string | null {
  for (const part of graphemes(typed)) {
    const emoji = forumEmoji(part)
    if (emoji) return emoji
  }
  return null
}

export type ForumReaction = {
  emoji: string
  count: number
  /** The reader pressed this one. */
  mine: boolean
  /** Who pressed it, first to last. */
  names: string[]
}

export type ForumReactionRow = { postId: number; userId: string; emoji: string }

/** Rows, oldest first, into what is drawn under each post: emoji in the order they first appeared. */
export function tallyForumReactions(
  rows: ForumReactionRow[],
  viewerId: string | null,
  nameOf: (userId: string) => string | null | undefined,
): Record<number, ForumReaction[]> {
  const byPost: Record<number, ForumReaction[]> = {}
  for (const row of rows) {
    const list = (byPost[row.postId] ||= [])
    let entry = list.find(item => item.emoji === row.emoji)
    if (!entry) {
      entry = { emoji: row.emoji, count: 0, mine: false, names: [] }
      list.push(entry)
    }
    entry.count += 1
    if (viewerId && row.userId === viewerId) entry.mine = true
    const name = nameOf(row.userId)
    if (name) entry.names.push(name)
  }
  return byPost
}

/** Who pressed it, said in a line: "pieratt, eric and 3 others". */
export function forumReactionNames(reaction: ForumReaction): string {
  const shown = reaction.names.slice(0, 8)
  const rest = reaction.count - shown.length
  if (!shown.length) return `${reaction.count}`
  if (rest > 0) return `${shown.join(', ')} and ${rest} ${rest === 1 ? 'other' : 'others'}`
  return shown.join(', ')
}
