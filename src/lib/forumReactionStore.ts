import 'server-only'
import { prisma } from '@/lib/prisma'
import { FORUM_KIND } from '@/lib/forumVeil'
import { FORUM_REACTIONS_A_POST, tallyForumReactions, type ForumReaction } from '@/lib/forumReactions'

/** The reactions under these posts, as this reader sees them. One query for a whole thread. */
export async function forumReactionsFor(postIds: number[], viewerId: string | null) {
  if (!postIds.length) return {}
  const rows = await prisma.forumReaction.findMany({
    where: { postId: { in: postIds } },
    orderBy: { id: 'asc' },
    select: { postId: true, userId: true, emoji: true },
  })
  if (!rows.length) return {}
  const profiles = await prisma.userProfile.findMany({
    where: { userId: { in: Array.from(new Set(rows.map(row => row.userId))) } },
    select: { userId: true, username: true },
  })
  const names = new Map(profiles.map(profile => [profile.userId, profile.username]))
  return tallyForumReactions(rows, viewerId, id => names.get(id))
}

export class ReactionRefused extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

/** Put this emoji under the post, or take it back if this member already had. */
export async function toggleForumReaction(postId: number, userId: string, emoji: string): Promise<ForumReaction[]> {
  const post = await prisma.post.findFirst({ where: { id: postId, kind: FORUM_KIND }, select: { id: true } })
  if (!post) throw new ReactionRefused('That post is gone.', 404)

  const mine = await prisma.forumReaction.findUnique({
    where: { postId_userId_emoji: { postId, userId, emoji } },
    select: { id: true },
  })
  if (mine) {
    await prisma.forumReaction.delete({ where: { id: mine.id } }).catch(() => undefined)
  } else {
    const used = await prisma.forumReaction.findMany({ where: { postId }, distinct: ['emoji'], select: { emoji: true } })
    if (used.length >= FORUM_REACTIONS_A_POST && !used.some(row => row.emoji === emoji)) {
      throw new ReactionRefused('This post has all the emoji it can hold. Press one that is already there.', 409)
    }
    // Two presses at once land as one: the second finds the first already there.
    await prisma.forumReaction.create({ data: { postId, userId, emoji } }).catch(() => undefined)
  }
  return (await forumReactionsFor([postId], userId))[postId] || []
}
