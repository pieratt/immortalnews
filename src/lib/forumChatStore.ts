import 'server-only'
import { prisma } from '@/lib/prisma'
import {
  FORUM_CHAT_BACKLOG,
  FORUM_CHAT_BURST,
  FORUM_CHAT_BURST_MS,
  forumChatGlance,
  forumChatQuote,
  type ForumChatLine,
} from '@/lib/forumChat'
import { FORUM_REACTIONS_A_POST, tallyForumReactions, type ForumReaction } from '@/lib/forumReactions'

type Row = { id: number; userId: string; text: string; createdAt: Date; editedAt: Date | null }

type Answered = Pick<Row, 'id' | 'userId' | 'text'> & { quote?: string | null }

/** The line each of these answers, by the id of the one answering. */
async function answeredBy(rows: Row[]): Promise<Map<number, Answered>> {
  const replies = await prisma.forumChatReply.findMany({ where: { messageId: { in: rows.map(row => row.id) } } })
  const lines = new Map<number, Answered>(rows.map(row => [row.id, row]))
  // Most answers are to something still in the room. Only older lines have to be fetched.
  const older = Array.from(new Set(replies.map(reply => reply.toId))).filter(id => !lines.has(id))
  if (older.length) {
    const found = await prisma.forumChatMessage.findMany({
      where: { id: { in: older } },
      select: { id: true, userId: true, text: true },
    })
    for (const line of found) lines.set(line.id, line)
  }
  const answered = new Map<number, Answered>()
  for (const reply of replies) {
    const to = lines.get(reply.toId)
    if (to) answered.set(reply.messageId, { ...to, quote: reply.quote })
  }
  return answered
}

/** The lines as this reader gets them: who said each, and the emoji on it. */
async function named(rows: Row[], viewerId: string): Promise<ForumChatLine[]> {
  if (!rows.length) return []
  // Emoji are a nicety. If they cannot be read, the room still talks.
  const pressed = await prisma.forumChatReaction.findMany({
    where: { messageId: { in: rows.map(row => row.id) } },
    orderBy: { id: 'asc' },
    select: { messageId: true, userId: true, emoji: true },
  }).catch(error => {
    console.error('chat reactions could not be read', error)
    return []
  })
  // So are the lines being answered: without them a reply reads as any other line.
  const answered = await answeredBy(rows).catch(error => {
    console.error('chat replies could not be read', error)
    return new Map<number, Answered>()
  })
  const profiles = await prisma.userProfile.findMany({
    where: { userId: { in: Array.from(new Set([...rows, ...pressed, ...answered.values()].map(row => row.userId))) } },
    select: { userId: true, username: true, slug: true },
  })
  const who = new Map(profiles.map(profile => [profile.userId, profile]))
  const reactions = tallyForumReactions(
    pressed.map(row => ({ postId: row.messageId, userId: row.userId, emoji: row.emoji })),
    viewerId,
    id => who.get(id)?.username,
  )
  const replyTo = (id: number) => {
    const to = answered.get(id)
    return to ? { replyTo: { id: to.id, username: who.get(to.userId)?.username || 'someone', text: forumChatGlance(to.quote || to.text) } } : {}
  }
  return rows.map(row => ({
    id: row.id,
    text: row.text,
    at: row.createdAt.toISOString(),
    ...(row.editedAt ? { edited: true } : {}),
    ...(reactions[row.id]?.length ? { reactions: reactions[row.id] } : {}),
    ...replyTo(row.id),
    username: who.get(row.userId)?.username || 'someone',
    slug: who.get(row.userId)?.slug || '',
  }))
}

/** The last stretch of the room as it stands now, oldest first. */
export async function readForumChat(viewerId: string): Promise<ForumChatLine[]> {
  const rows = await prisma.forumChatMessage.findMany({ orderBy: { id: 'desc' }, take: FORUM_CHAT_BACKLOG })
  return named(rows.reverse(), viewerId)
}

/** How many lines other members have said after this one. */
export async function countForumChat(afterId: number, userId: string): Promise<number> {
  return prisma.forumChatMessage.count({ where: { id: { gt: afterId }, userId: { not: userId } } })
}

export class ChatRefused extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

/** Say a line, on its own or as an answer to another, maybe to a few words of it. */
export async function sayInForumChat(
  userId: string,
  text: string,
  toId: number | null = null,
  quoted: unknown = null,
  now = new Date(),
): Promise<ForumChatLine> {
  const lately = await prisma.forumChatMessage.count({
    where: { userId, createdAt: { gt: new Date(now.getTime() - FORUM_CHAT_BURST_MS) } },
  })
  if (lately >= FORUM_CHAT_BURST) throw new ChatRefused('Slow down a little.', 429)
  if (!toId) {
    const row = await prisma.forumChatMessage.create({ data: { userId, text } })
    return (await named([row], userId))[0]
  }
  const to = await prisma.forumChatMessage.findUnique({ where: { id: toId }, select: { id: true, text: true } })
  if (!to) throw new ChatRefused('The line you are replying to is gone.', 404)
  const quote = forumChatQuote(quoted, to.text)
  // Both or neither: an answer never lands without what it answers.
  const row = await prisma.$transaction(async tx => {
    const said = await tx.forumChatMessage.create({ data: { userId, text } })
    await tx.forumChatReply.create({ data: { messageId: said.id, toId, ...(quote ? { quote } : {}) } })
    return said
  })
  return (await named([row], userId))[0]
}

/** A member changes what one of their own lines says. The line is marked as edited. */
export async function editForumChat(id: number, userId: string, text: string, now = new Date()): Promise<ForumChatLine> {
  const changed = await prisma.forumChatMessage.updateMany({ where: { id, userId }, data: { text, editedAt: now } })
  if (!changed.count) throw new ChatRefused('That line is gone.', 404)
  const row = await prisma.forumChatMessage.findUnique({ where: { id } })
  if (!row) throw new ChatRefused('That line is gone.', 404)
  return (await named([row], userId))[0]
}

/** A member takes back one of their own lines. The row is removed outright: nothing is left to say it was there. */
export async function deleteForumChat(id: number, userId: string): Promise<void> {
  const gone = await prisma.forumChatMessage.deleteMany({ where: { id, userId } })
  if (!gone.count) return
  await prisma.forumChatReaction.deleteMany({ where: { messageId: id } }).catch(() => undefined)
  await prisma.forumChatReply.deleteMany({ where: { OR: [{ messageId: id }, { toId: id }] } }).catch(() => undefined)
}

/** Put this emoji on the line, or take it back if this member already had. Answers with the line's emoji now. */
export async function toggleForumChatReaction(messageId: number, userId: string, emoji: string): Promise<ForumReaction[]> {
  const row = await prisma.forumChatMessage.findUnique({ where: { id: messageId } })
  if (!row) throw new ChatRefused('That line is gone.', 404)
  const mine = await prisma.forumChatReaction.findUnique({
    where: { messageId_userId_emoji: { messageId, userId, emoji } },
    select: { id: true },
  })
  if (mine) {
    await prisma.forumChatReaction.delete({ where: { id: mine.id } }).catch(() => undefined)
  } else {
    const used = await prisma.forumChatReaction.findMany({ where: { messageId }, distinct: ['emoji'], select: { emoji: true } })
    if (used.length >= FORUM_REACTIONS_A_POST && !used.some(item => item.emoji === emoji)) {
      throw new ChatRefused('This line has all the emoji it can hold. Press one that is already there.', 409)
    }
    // Two presses at once land as one: the second finds the first already there.
    await prisma.forumChatReaction.create({ data: { messageId, userId, emoji } }).catch(() => undefined)
  }
  return (await named([row], userId))[0].reactions || []
}
