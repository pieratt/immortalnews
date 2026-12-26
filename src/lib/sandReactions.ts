import 'server-only'
import { prisma } from '@/lib/prisma'

export type ReactionCounts = {
  likes: number
  saves: number
  likedByMe: boolean
  savedByMe: boolean
}

export const EMPTY_REACTIONS: ReactionCounts = {
  likes: 0,
  saves: 0,
  likedByMe: false,
  savedByMe: false,
}

/** Batched like/save counts for a set of artifacts, with the viewer's own state. */
export async function artifactReactionCounts(
  artifactIds: string[],
  viewerUserId?: string | null,
): Promise<Map<string, ReactionCounts>> {
  const counts = new Map<string, ReactionCounts>()
  if (!artifactIds.length) return counts
  for (const id of artifactIds) counts.set(id, { ...EMPTY_REACTIONS })

  const [likeGroups, saveGroups, myLikes, mySaves] = await Promise.all([
    prisma.like.groupBy({
      by: ['artifactId'],
      where: { artifactId: { in: artifactIds } },
      _count: { _all: true },
    }),
    prisma.collect.groupBy({
      by: ['artifactId'],
      where: { artifactId: { in: artifactIds } },
      _count: { _all: true },
    }),
    viewerUserId
      ? prisma.like.findMany({
          where: { userId: viewerUserId, artifactId: { in: artifactIds } },
          select: { artifactId: true },
        })
      : [],
    viewerUserId
      ? prisma.collect.findMany({
          where: { userId: viewerUserId, artifactId: { in: artifactIds } },
          select: { artifactId: true },
        })
      : [],
  ])

  for (const group of likeGroups) {
    if (group.artifactId) counts.get(group.artifactId)!.likes = group._count._all
  }
  for (const group of saveGroups) {
    if (group.artifactId) counts.get(group.artifactId)!.saves = group._count._all
  }
  for (const row of myLikes) {
    if (row.artifactId) counts.get(row.artifactId)!.likedByMe = true
  }
  for (const row of mySaves) {
    if (row.artifactId) counts.get(row.artifactId)!.savedByMe = true
  }
  return counts
}

/** Batched like/save counts for individual chat messages, keyed by message id. */
export async function messageReactionCounts(
  messageIds: string[],
  viewerUserId?: string | null,
): Promise<Map<string, ReactionCounts>> {
  const counts = new Map<string, ReactionCounts>()
  if (!messageIds.length) return counts
  for (const id of messageIds) counts.set(id, { ...EMPTY_REACTIONS })

  const [likeGroups, saveGroups, myLikes, mySaves] = await Promise.all([
    prisma.like.groupBy({
      by: ['messageId'],
      where: { messageId: { in: messageIds } },
      _count: { _all: true },
    }),
    prisma.collect.groupBy({
      by: ['messageId'],
      where: { messageId: { in: messageIds } },
      _count: { _all: true },
    }),
    viewerUserId
      ? prisma.like.findMany({
          where: { userId: viewerUserId, messageId: { in: messageIds } },
          select: { messageId: true },
        })
      : [],
    viewerUserId
      ? prisma.collect.findMany({
          where: { userId: viewerUserId, messageId: { in: messageIds } },
          select: { messageId: true },
        })
      : [],
  ])

  for (const group of likeGroups) {
    if (group.messageId) counts.get(group.messageId)!.likes = group._count._all
  }
  for (const group of saveGroups) {
    if (group.messageId) counts.get(group.messageId)!.saves = group._count._all
  }
  for (const row of myLikes) {
    if (row.messageId) counts.get(row.messageId)!.likedByMe = true
  }
  for (const row of mySaves) {
    if (row.messageId) counts.get(row.messageId)!.savedByMe = true
  }
  return counts
}

/**
 * Batched like/save counts for a set of link URLs, keyed by the URL string.
 * Links that nobody has reacted to yet may have no URL row at all — they come
 * back as zeros and the row is created lazily on the first reaction.
 */
export async function urlReactionCounts(
  urls: string[],
  viewerUserId?: string | null,
): Promise<Map<string, ReactionCounts>> {
  const counts = new Map<string, ReactionCounts>()
  if (!urls.length) return counts
  for (const url of urls) counts.set(url, { ...EMPTY_REACTIONS })

  const rows = await prisma.uRL.findMany({
    where: { url: { in: urls } },
    select: { id: true, url: true },
  })
  if (!rows.length) return counts
  const byId = new Map(rows.map(row => [row.id, row.url]))
  const urlIds = rows.map(row => row.id)

  const [likeGroups, saveGroups, myLikes, mySaves] = await Promise.all([
    prisma.like.groupBy({
      by: ['urlId'],
      where: { urlId: { in: urlIds } },
      _count: { _all: true },
    }),
    prisma.collect.groupBy({
      by: ['urlId'],
      where: { urlId: { in: urlIds } },
      _count: { _all: true },
    }),
    viewerUserId
      ? prisma.like.findMany({
          where: { userId: viewerUserId, urlId: { in: urlIds } },
          select: { urlId: true },
        })
      : [],
    viewerUserId
      ? prisma.collect.findMany({
          where: { userId: viewerUserId, urlId: { in: urlIds } },
          select: { urlId: true },
        })
      : [],
  ])

  for (const group of likeGroups) {
    const url = group.urlId ? byId.get(group.urlId) : undefined
    if (url) counts.get(url)!.likes = group._count._all
  }
  for (const group of saveGroups) {
    const url = group.urlId ? byId.get(group.urlId) : undefined
    if (url) counts.get(url)!.saves = group._count._all
  }
  for (const row of myLikes) {
    const url = row.urlId ? byId.get(row.urlId) : undefined
    if (url) counts.get(url)!.likedByMe = true
  }
  for (const row of mySaves) {
    const url = row.urlId ? byId.get(row.urlId) : undefined
    if (url) counts.get(url)!.savedByMe = true
  }
  return counts
}