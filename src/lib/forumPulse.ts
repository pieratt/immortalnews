import { prisma } from '@/lib/prisma'
import { FORUM_KIND } from '@/lib/forumVeil'

/**
 * The forum's small signs of life, all kept in tables that were already there:
 * who opened which thread and when (an Activity row), and when each member
 * was last around (lastActiveAt on their profile).
 */
export const FORUM_VIEW = 'forum_view'

/** Opening the same thread again inside this window refreshes the visit instead of counting a new one. */
const SAME_VISIT_MS = 30 * 60_000
/** A member's last-active time is rewritten at most this often. */
const PRESENCE_EVERY_MS = 2 * 60_000

export type ForumPulse = {
  /** Thread id to how many times it has been opened. */
  views: Record<string, number>
  /** Thread id to when this member last opened it. */
  seen: Record<string, string>
  /** Members most recently around, newest first. */
  active: { username: string; slug: string; at: string }[]
  /** Hearts and replies on this member's posts that they have not been back to see. */
  notes: ForumNote[]
  /** Every +1 this member's posts have been given. */
  points?: number
}

export type ForumNote = {
  kind: 'like' | 'reply'
  /** Who did it. */
  username: string
  slug: string
  /** The thread it happened in, and the post to land on there. */
  threadId: number
  postId: number
  at: string
}

/** Hearts and replies older than this are history, not news. */
const NOTES_WINDOW_MS = 14 * 24 * 60 * 60_000
const NOTES_SHOWN = 8

/**
 * News is whatever happened in a thread after the member last opened it.
 * Opening the thread is what clears it: there is no separate inbox to empty.
 */
export function unseenForumNotes(notes: ForumNote[], seen: Record<string, string>): ForumNote[] {
  return notes
    .filter(note => {
      const last = seen[String(note.threadId)]
      return !last || new Date(last).getTime() < new Date(note.at).getTime()
    })
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, NOTES_SHOWN)
}

type ViewTally = { targetPostId: number | null; actorUserId: string; _count: { _all: number }; _max: { createdAt: Date | null } }

/** Fold the per-member, per-thread visit tallies into view counts and this member's last visits. */
export function tallyForumViews(rows: ViewTally[], userId: string): Pick<ForumPulse, 'views' | 'seen'> {
  const views: Record<string, number> = {}
  const seen: Record<string, string> = {}
  for (const row of rows) {
    if (row.targetPostId == null) continue
    const key = String(row.targetPostId)
    views[key] = (views[key] || 0) + row._count._all
    if (row.actorUserId === userId && row._max.createdAt) seen[key] = row._max.createdAt.toISOString()
  }
  return { views, seen }
}

/** Note that this member is around. One small write, and only when the last note has gone stale. */
export async function touchForumPresence(userId: string, now = new Date()) {
  await prisma.userProfile.updateMany({
    where: {
      userId,
      OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: new Date(now.getTime() - PRESENCE_EVERY_MS) } }],
    },
    data: { lastActiveAt: now },
  })
}

/** This member opened a thread. */
export async function recordForumView(userId: string, postId: number, now = new Date()) {
  const recent = await prisma.activity.findFirst({
    where: {
      type: FORUM_VIEW,
      actorUserId: userId,
      targetPostId: postId,
      createdAt: { gt: new Date(now.getTime() - SAME_VISIT_MS) },
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  })
  if (recent) {
    await prisma.activity.update({ where: { id: recent.id }, data: { createdAt: now } })
    return
  }
  await prisma.activity.create({
    data: { type: FORUM_VIEW, actorUserId: userId, targetPostId: postId, createdAt: now },
  })
}

/** News is a nicety. If it cannot be read, the board still gets its views, marks and roll call. */
function quietly(error: unknown): never[] {
  console.error('forum notes could not be read', error)
  return []
}

export async function readForumPulse(userId: string, now = new Date()): Promise<ForumPulse> {
  const recent = new Date(now.getTime() - NOTES_WINDOW_MS)
  const [tallies, active, replies, likes, points] = await Promise.all([
    prisma.activity.groupBy({
      by: ['targetPostId', 'actorUserId'],
      where: { type: FORUM_VIEW, targetPostId: { not: null } },
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    prisma.userProfile.findMany({
      where: { lastActiveAt: { not: null } },
      orderBy: { lastActiveAt: 'desc' },
      take: 8,
      select: { username: true, slug: true, lastActiveAt: true },
    }),
    // Someone else answering one of this member's posts: in their thread, or quoting them.
    prisma.post.findMany({
      where: { kind: FORUM_KIND, parent: { userId }, userId: { not: userId }, createdAt: { gt: recent } },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: {
        id: true,
        parentPostId: true,
        rootPostId: true,
        createdAt: true,
        userProfile: { select: { username: true, slug: true } },
      },
    }).catch(quietly),
    // Someone else's heart on one of this member's posts.
    prisma.like.findMany({
      where: { post: { userId, kind: FORUM_KIND }, userId: { not: userId }, createdAt: { gt: recent } },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: {
        createdAt: true,
        post: { select: { id: true, parentPostId: true, rootPostId: true } },
        user: { select: { profile: { select: { username: true, slug: true } } } },
      },
    }).catch(quietly),
    // Zero until the points table exists.
    prisma.forumPoint.count({ where: { authorId: userId } }).catch(() => 0),
  ])
  const tally = tallyForumViews(tallies, userId)
  const notes: ForumNote[] = []
  for (const reply of replies) {
    const threadId = reply.rootPostId ?? reply.parentPostId
    if (threadId == null) continue
    notes.push({
      kind: 'reply',
      username: reply.userProfile.username,
      slug: reply.userProfile.slug,
      threadId,
      postId: reply.id,
      at: reply.createdAt.toISOString(),
    })
  }
  for (const like of likes) {
    if (!like.post || !like.user.profile) continue
    notes.push({
      kind: 'like',
      username: like.user.profile.username,
      slug: like.user.profile.slug,
      threadId: like.post.rootPostId ?? like.post.parentPostId ?? like.post.id,
      postId: like.post.id,
      at: like.createdAt.toISOString(),
    })
  }
  return {
    ...tally,
    points,
    notes: unseenForumNotes(notes, tally.seen),
    active: active.flatMap(profile => profile.lastActiveAt
      ? [{ username: profile.username, slug: profile.slug, at: profile.lastActiveAt.toISOString() }]
      : []),
  }
}
