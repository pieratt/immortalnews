import 'server-only'
import { prisma } from '@/lib/prisma'
import { FORUM_KIND } from '@/lib/forumVeil'
import {
  forumAnnounceUntil,
  NO_FORUM_POINTS,
  tallyForumPoints,
  type ForumAnnounceSpan,
  type ForumPointTally,
} from '@/lib/forumPoints'

export class PointRefused extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

/** The +1s on these posts, as this reader sees them. One query for a whole thread. */
export async function forumPointsFor(postIds: number[], viewerId: string | null) {
  if (!postIds.length) return {}
  const rows = await prisma.forumPoint.findMany({
    where: { postId: { in: postIds } },
    select: { postId: true, userId: true },
  })
  return tallyForumPoints(rows, viewerId)
}

/** Every point this member's posts have been given. */
export function forumPointsOf(userId: string): Promise<number> {
  return prisma.forumPoint.count({ where: { authorId: userId } })
}

/** Give the post a +1, or take it back if this member already had. Never to one's own post. */
export async function toggleForumPoint(postId: number, userId: string): Promise<ForumPointTally> {
  const post = await prisma.post.findFirst({
    where: { id: postId, kind: FORUM_KIND },
    select: { id: true, userId: true },
  })
  if (!post) throw new PointRefused('That post is gone.', 404)
  if (post.userId === userId) throw new PointRefused('A point is for someone else’s post.', 400)

  const mine = await prisma.forumPoint.findUnique({
    where: { postId_userId: { postId, userId } },
    select: { id: true },
  })
  if (mine) {
    await prisma.forumPoint.delete({ where: { id: mine.id } }).catch(() => undefined)
  } else {
    // Two presses at once land as one: the second finds the first already there.
    await prisma.forumPoint.create({ data: { postId, userId, authorId: post.userId } }).catch(error => {
      if ((error as { code?: string })?.code !== 'P2002') throw error
    })
  }
  return (await forumPointsFor([postId], userId))[postId] || NO_FORUM_POINTS
}

/** Which of these threads are announcements right now, and until when. */
export async function forumAnnouncementsFor(postIds: number[], now = new Date()): Promise<Record<number, string>> {
  if (!postIds.length) return {}
  const rows = await prisma.forumAnnouncement.findMany({
    where: { postId: { in: postIds }, until: { gt: now } },
    select: { postId: true, until: true },
  })
  return Object.fromEntries(rows.map(row => [row.postId, row.until.toISOString()]))
}

/** Flag the member's own thread as an announcement for this long, or take the flag off. */
export async function setForumAnnouncement(
  postId: number,
  userId: string,
  span: ForumAnnounceSpan | null,
): Promise<string | null> {
  const thread = await prisma.post.findFirst({
    where: { id: postId, kind: FORUM_KIND, parentPostId: null },
    select: { userId: true },
  })
  if (!thread) throw new PointRefused('No such thread.', 404)
  if (thread.userId !== userId) throw new PointRefused('Only its author can do that.', 403)
  if (!span) {
    await prisma.forumAnnouncement.deleteMany({ where: { postId } })
    return null
  }
  const until = forumAnnounceUntil(span)
  await prisma.forumAnnouncement.upsert({
    where: { postId },
    create: { postId, until },
    update: { until },
  })
  return until.toISOString()
}
