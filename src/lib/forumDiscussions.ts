import { prisma } from '@/lib/prisma'
import type { PostData } from '@/app/api/posts/route'
import { FORUM_KIND } from '@/lib/forumVeil'
import { forumThreadImages } from '@/lib/forumRows'

const profileSelect = {
  id: true,
  username: true,
  slug: true,
  title: true,
  avatarUrl: true,
  color1: true,
  color2: true,
  user: { select: { role: true } },
} as const

const urlSelect = {
  id: true,
  url: true,
  domain: true,
  title: true,
  description: true,
  image1: true,
  metadataStatus: true,
  saves: true,
  clicks: true,
} as const

type ProfileRow = {
  id: number
  username: string
  slug: string
  title: string | null
  avatarUrl: string | null
  color1: string
  color2: string
  user?: { role: string } | null
}

function shapeProfile(profile: ProfileRow): PostData['userProfile'] {
  return {
    id: profile.id,
    username: profile.username,
    slug: profile.slug,
    title: profile.title,
    avatarUrl: profile.avatarUrl,
    color1: profile.color1,
    color2: profile.color2,
    role: profile.user?.role || 'member',
  }
}

/** Recent root discussions, with reply totals and the latest comment. */
export async function listForumDiscussions(): Promise<PostData[]> {
  const roots = await prisma.post.findMany({
    where: { kind: FORUM_KIND, parentPostId: null },
    orderBy: { updatedAt: 'desc' },
    take: 40,
    include: {
      userProfile: { select: profileSelect },
      url: { select: urlSelect },
      _count: { select: { replies: true, likes: true } },
    },
  })

  const ids = roots.map(root => root.id)
  if (!ids.length) return []

  const [byRoot, byParent, latest, announced] = await Promise.all([
    prisma.post.groupBy({
      by: ['rootPostId'],
      where: { kind: FORUM_KIND, rootPostId: { in: ids } },
      _count: { _all: true },
    }),
    prisma.post.groupBy({
      by: ['parentPostId'],
      where: { kind: FORUM_KIND, parentPostId: { in: ids }, rootPostId: null },
      _count: { _all: true },
    }),
    prisma.post.findMany({
      where: {
        kind: FORUM_KIND,
        OR: [
          { rootPostId: { in: ids } },
          { parentPostId: { in: ids }, rootPostId: null },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 400,
      include: { userProfile: { select: profileSelect }, url: { select: { url: true } } },
    }),
    // The board still lists its threads when this cannot be read.
    prisma.forumAnnouncement.findMany({
      where: { postId: { in: ids }, until: { gt: new Date() } },
      select: { postId: true, until: true },
    }).catch(() => []),
  ])
  const announcedUntil = new Map(announced.map(row => [row.postId, row.until.toISOString()]))

  const replyCounts = new Map<number, number>()
  for (const row of byRoot) {
    if (row.rootPostId == null) continue
    replyCounts.set(row.rootPostId, (replyCounts.get(row.rootPostId) || 0) + row._count._all)
  }
  for (const row of byParent) {
    if (row.parentPostId == null) continue
    replyCounts.set(row.parentPostId, (replyCounts.get(row.parentPostId) || 0) + row._count._all)
  }

  const lastReply = new Map<number, (typeof latest)[number]>()
  // Each thread's replies, newest first, for the pictures in them.
  const repliesOf = new Map<number, (typeof latest)[number][]>()
  const activity = new Map<number, { at: number; profile: ProfileRow }[]>()
  for (const reply of latest) {
    const threadId = reply.rootPostId ?? reply.parentPostId
    if (threadId == null) continue
    if (!lastReply.has(threadId)) lastReply.set(threadId, reply)
    repliesOf.set(threadId, [...(repliesOf.get(threadId) || []), reply])
    const list = activity.get(threadId) || []
    list.push({ at: reply.createdAt.getTime(), profile: reply.userProfile })
    activity.set(threadId, list)
  }

  return roots.map(post => {
    const latestReply = lastReply.get(post.id)
    const hits = [
      ...(activity.get(post.id) || []),
      { at: post.createdAt.getTime(), profile: post.userProfile },
    ].sort((a, b) => b.at - a.at)
    const seen = new Set<number>()
    const participants: PostData['userProfile'][] = []
    for (const hit of hits) {
      if (seen.has(hit.profile.id)) continue
      seen.add(hit.profile.id)
      participants.push(shapeProfile(hit.profile))
    }
    return {
      id: post.id,
      comment: post.comment,
      urlFirst: post.urlFirst,
      kind: post.kind,
      topic: post.topic,
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt.toISOString(),
      parentPostId: post.parentPostId,
      rootPostId: post.rootPostId,
      userProfile: shapeProfile(post.userProfile),
      url: post.url,
      replyCount: replyCounts.get(post.id) ?? post._count.replies,
      likeCount: post._count.likes,
      lastReply: latestReply
        ? {
            id: latestReply.id,
            createdAt: latestReply.createdAt.toISOString(),
            userProfile: shapeProfile(latestReply.userProfile),
          }
        : null,
      participants,
      participantCount: participants.length,
      images: forumThreadImages([...(repliesOf.get(post.id) || []), post]),
      announcedUntil: announcedUntil.get(post.id) || null,
    }
  })
}
