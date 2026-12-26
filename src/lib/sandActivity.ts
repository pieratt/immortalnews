import 'server-only'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

export type SandActivityType = 'posted' | 'replied' | 'ai_replied' | 'liked' | 'saved'

type RecordArgs = {
  actorUserId: string
  type: SandActivityType
  targetProfileId?: number | null
  targetArtifactId?: string | null
  targetMessageId?: string | null
  metadata?: Prisma.InputJsonValue | null
}

/** Fire-and-forget activity row. Failures must never break the main request. */
export async function recordSandActivity(args: RecordArgs) {
  try {
    await prisma.activity.create({
      data: {
        actorUserId: args.actorUserId,
        type: args.type,
        targetProfileId: args.targetProfileId ?? null,
        targetArtifactId: args.targetArtifactId ?? null,
        targetMessageId: args.targetMessageId ?? null,
        ...(args.metadata != null ? { metadata: args.metadata } : {}),
      },
    })
  } catch (error) {
    console.error('recordSandActivity failed', { type: args.type, error })
  }
}

type PostedArtifact = {
  id: string
  title: string
  slug: string
  type: string
  userId: string
  userProfileId: number
  userProfile: { username: string; slug: string }
}

/** Log a chat/object creation. Call after the artifact is published. */
export async function recordArtifactPosted(artifact: PostedArtifact, opts?: {
  excerpt?: string | null
  createdAt?: Date
}) {
  await recordSandActivity({
    actorUserId: artifact.userId,
    type: 'posted',
    targetProfileId: artifact.userProfileId,
    targetArtifactId: artifact.id,
    metadata: {
      excerpt: (opts?.excerpt || artifact.title || '').slice(0, 160),
      actorUsername: artifact.userProfile.username,
      artifactTitle: artifact.title,
      artifactSlug: artifact.slug,
      artifactType: artifact.type,
      ownerSlug: artifact.userProfile.slug,
    },
  })
  // Prisma create() can't set createdAt via Activity defaults for backfill;
  // callers that need a historical timestamp should use backfillSandActivityFromArtifacts.
  void opts?.createdAt
}

/**
 * One-shot / repair: ensure every public published Thing has a `posted` row.
 * Safe to re-run — skips artifacts that already have a posted event.
 */
export async function backfillSandActivityFromArtifacts() {
  const artifacts = await prisma.artifact.findMany({
    where: {
      visibility: 'public',
      publishedRevisionId: { not: null },
    },
    select: {
      id: true,
      title: true,
      slug: true,
      type: true,
      userId: true,
      userProfileId: true,
      createdAt: true,
      userProfile: { select: { username: true, slug: true } },
      conversation: {
        select: {
          messages: {
            where: { role: 'user' },
            orderBy: { createdAt: 'asc' },
            take: 1,
            select: { content: true, provider: true },
          },
        },
      },
    },
  })

  const already = new Set(
    (
      await prisma.activity.findMany({
        where: {
          type: 'posted',
          targetArtifactId: { in: artifacts.map(item => item.id) },
        },
        select: { targetArtifactId: true },
      })
    )
      .map(row => row.targetArtifactId)
      .filter((id): id is string => Boolean(id)),
  )

  let created = 0
  for (const artifact of artifacts) {
    if (already.has(artifact.id)) continue
    const firstUser = artifact.conversation?.messages[0]
    const excerpt = (firstUser?.content || artifact.title || '').replace(/\s+/g, ' ').trim().slice(0, 160)
    await prisma.activity.create({
      data: {
        actorUserId: artifact.userId,
        type: 'posted',
        targetProfileId: artifact.userProfileId,
        targetArtifactId: artifact.id,
        createdAt: artifact.createdAt,
        metadata: {
          excerpt,
          actorUsername: artifact.userProfile.username,
          artifactTitle: artifact.title,
          artifactSlug: artifact.slug,
          artifactType: artifact.type,
          ownerSlug: artifact.userProfile.slug,
          backfilled: true,
        },
      },
    })
    created += 1
  }

  // Human chat replies that aren't the opening create signal.
  const chatMessages = await prisma.artifactMessage.findMany({
    where: {
      provider: { in: ['public-chat-user', 'public-chat-ai'] },
      conversation: {
        artifact: {
          visibility: 'public',
          publishedRevisionId: { not: null },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      role: true,
      content: true,
      provider: true,
      createdAt: true,
      authorUserId: true,
      authorProfileId: true,
      speakerProfileId: true,
      authorProfile: { select: { username: true } },
      speakerProfile: { select: { username: true } },
      conversation: {
        select: {
          artifact: {
            select: {
              id: true,
              title: true,
              slug: true,
              userId: true,
              userProfileId: true,
              userProfile: { select: { username: true, slug: true } },
            },
          },
        },
      },
    },
  })

  const existingMessageIds = new Set(
    (
      await prisma.activity.findMany({
        where: {
          targetMessageId: { in: chatMessages.map(message => message.id) },
        },
        select: { targetMessageId: true },
      })
    )
      .map(row => row.targetMessageId)
      .filter((id): id is string => Boolean(id)),
  )

  // Skip the first human message per artifact — the `posted` row covers it.
  const firstHumanByArtifact = new Set<string>()
  let replies = 0
  for (const message of chatMessages) {
    if (existingMessageIds.has(message.id)) continue
    const artifact = message.conversation.artifact
    if (message.provider === 'public-chat-user') {
      if (!firstHumanByArtifact.has(artifact.id)) {
        firstHumanByArtifact.add(artifact.id)
        continue
      }
      const actorUserId = message.authorUserId || artifact.userId
      await prisma.activity.create({
        data: {
          actorUserId,
          type: 'replied',
          targetProfileId: artifact.userProfileId,
          targetArtifactId: artifact.id,
          targetMessageId: message.id,
          createdAt: message.createdAt,
          metadata: {
            excerpt: message.content.replace(/\s+/g, ' ').trim().slice(0, 160),
            actorUsername: message.authorProfile?.username || artifact.userProfile.username,
            artifactTitle: artifact.title,
            artifactSlug: artifact.slug,
            ownerSlug: artifact.userProfile.slug,
            backfilled: true,
          },
        },
      })
      replies += 1
      continue
    }
    if (message.provider === 'public-chat-ai') {
      const actorUserId = message.authorUserId || artifact.userId
      await prisma.activity.create({
        data: {
          actorUserId,
          type: 'ai_replied',
          targetProfileId: message.speakerProfileId || artifact.userProfileId,
          targetArtifactId: artifact.id,
          targetMessageId: message.id,
          createdAt: message.createdAt,
          metadata: {
            excerpt: message.content.replace(/\s+/g, ' ').trim().slice(0, 160),
            speakerUsername: message.speakerProfile?.username || artifact.userProfile.username,
            actorUsername: message.authorProfile?.username || artifact.userProfile.username,
            artifactTitle: artifact.title,
            artifactSlug: artifact.slug,
            ownerSlug: artifact.userProfile.slug,
            backfilled: true,
          },
        },
      })
      replies += 1
    }
  }

  return { posted: created, chatEvents: replies }
}

const PROFILE_SELECT = {
  id: true,
  username: true,
  slug: true,
  avatarUrl: true,
} as const

const ARTIFACT_SELECT = {
  id: true,
  title: true,
  slug: true,
  type: true,
  userProfileId: true,
  userProfile: { select: { username: true, slug: true } },
} as const

export async function loadSandActivityFeed(opts?: {
  /** When set, only events by or about this profile. */
  aboutProfileId?: number
  take?: number
}) {
  const take = opts?.take ?? 80
  const about = opts?.aboutProfileId

  const rows = await prisma.activity.findMany({
    where: {
      type: { in: ['posted', 'replied', 'ai_replied', 'liked', 'saved'] },
      AND: [
        {
          OR: [
            { targetArtifactId: { not: null } },
            { targetMessageId: { not: null } },
          ],
        },
        ...(about
          ? [{
              OR: [
                { targetProfileId: about },
                { targetArtifact: { userProfileId: about } },
                { actor: { profile: { id: about } } },
                { targetMessage: { speakerProfileId: about } },
                { targetMessage: { authorProfileId: about } },
              ],
            }]
          : []),
      ],
    },
    orderBy: { createdAt: 'desc' },
    take,
    include: {
      actor: {
        select: {
          id: true,
          profile: { select: PROFILE_SELECT },
        },
      },
      targetProfile: { select: PROFILE_SELECT },
      targetArtifact: { select: ARTIFACT_SELECT },
      targetMessage: {
        select: {
          id: true,
          role: true,
          content: true,
          provider: true,
          speakerProfile: { select: PROFILE_SELECT },
          authorProfile: { select: PROFILE_SELECT },
          conversation: {
            select: {
              artifact: { select: ARTIFACT_SELECT },
            },
          },
        },
      },
    },
  })

  return rows
}

export type SandActivityRow = Awaited<ReturnType<typeof loadSandActivityFeed>>[number]
