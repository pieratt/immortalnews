import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { recordSandActivity } from '@/lib/sandActivity'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'

export const dynamic = 'force-dynamic'

type ReactionBody = {
  target?: 'artifact' | 'url' | 'message'
  artifactId?: string
  url?: string
  messageId?: string
  kind?: 'like' | 'save'
  on?: boolean
}

/**
 * Toggle a heart (Like) or star (Collect/save) on a sand chat/object
 * (Artifact), on an individual link (URL), or on a single chat message
 * (ArtifactMessage). Returns fresh counts so the client can settle its
 * optimistic state.
 */
export async function POST(request: NextRequest) {
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)
  const user = access.user

  let body: ReactionBody
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }
  const { target, kind, on } = body
  if ((kind !== 'like' && kind !== 'save') || typeof on !== 'boolean') {
    return NextResponse.json({ error: 'Invalid reaction' }, { status: 400 })
  }

  if (target === 'artifact') {
    const artifactId = typeof body.artifactId === 'string' ? body.artifactId : ''
    const artifact = artifactId
      ? await prisma.artifact.findUnique({
          where: { id: artifactId },
          select: {
            id: true,
            title: true,
            slug: true,
            userProfileId: true,
            userProfile: { select: { slug: true, username: true } },
          },
        })
      : null
    if (!artifact) {
      return NextResponse.json({ error: 'Artifact not found' }, { status: 404 })
    }

    if (kind === 'like') {
      if (on) {
        await prisma.like.upsert({
          where: { userId_artifactId: { userId: user.id, artifactId } },
          update: {},
          create: { userId: user.id, artifactId },
        })
        await recordSandActivity({
          actorUserId: user.id,
          type: 'liked',
          targetProfileId: artifact.userProfileId,
          targetArtifactId: artifactId,
          metadata: {
            artifactTitle: artifact.title,
            artifactSlug: artifact.slug,
            ownerSlug: artifact.userProfile.slug,
            actorUsername: user.profile?.username,
          },
        })
      } else {
        await prisma.like.deleteMany({ where: { userId: user.id, artifactId } })
      }
    } else if (on) {
      await prisma.collect.upsert({
        where: { userId_artifactId: { userId: user.id, artifactId } },
        update: {},
        create: { userId: user.id, artifactId, userProfileId: user.profile?.id ?? null },
      })
      await recordSandActivity({
        actorUserId: user.id,
        type: 'saved',
        targetProfileId: artifact.userProfileId,
        targetArtifactId: artifactId,
        metadata: {
          artifactTitle: artifact.title,
          artifactSlug: artifact.slug,
          ownerSlug: artifact.userProfile.slug,
          actorUsername: user.profile?.username,
        },
      })
    } else {
      await prisma.collect.deleteMany({ where: { userId: user.id, artifactId } })
    }

    const [likes, saves, likedByMe, savedByMe] = await Promise.all([
      prisma.like.count({ where: { artifactId } }),
      prisma.collect.count({ where: { artifactId } }),
      prisma.like.count({ where: { artifactId, userId: user.id } }),
      prisma.collect.count({ where: { artifactId, userId: user.id } }),
    ])
    return NextResponse.json({
      likes,
      saves,
      likedByMe: likedByMe > 0,
      savedByMe: savedByMe > 0,
    })
  }

  if (target === 'message') {
    const messageId = typeof body.messageId === 'string' ? body.messageId : ''
    const message = messageId
      ? await prisma.artifactMessage.findUnique({
          where: { id: messageId },
          select: {
            id: true,
            content: true,
            authorProfileId: true,
            speakerProfileId: true,
            conversation: {
              select: {
                artifact: {
                  select: {
                    id: true,
                    title: true,
                    slug: true,
                    userProfileId: true,
                    userProfile: { select: { slug: true } },
                  },
                },
              },
            },
          },
        })
      : null
    if (!message) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 })
    }
    const artifact = message.conversation.artifact

    if (kind === 'like') {
      if (on) {
        await prisma.like.upsert({
          where: { userId_messageId: { userId: user.id, messageId } },
          update: {},
          create: { userId: user.id, messageId },
        })
        await recordSandActivity({
          actorUserId: user.id,
          type: 'liked',
          targetProfileId: message.speakerProfileId || message.authorProfileId || artifact.userProfileId,
          targetArtifactId: artifact.id,
          targetMessageId: messageId,
          metadata: {
            excerpt: message.content.slice(0, 160),
            artifactTitle: artifact.title,
            artifactSlug: artifact.slug,
            ownerSlug: artifact.userProfile.slug,
            actorUsername: user.profile?.username,
          },
        })
      } else {
        await prisma.like.deleteMany({ where: { userId: user.id, messageId } })
      }
    } else if (on) {
      await prisma.collect.upsert({
        where: { userId_messageId: { userId: user.id, messageId } },
        update: {},
        create: { userId: user.id, messageId, userProfileId: user.profile?.id ?? null },
      })
      await recordSandActivity({
        actorUserId: user.id,
        type: 'saved',
        targetProfileId: message.speakerProfileId || message.authorProfileId || artifact.userProfileId,
        targetArtifactId: artifact.id,
        targetMessageId: messageId,
        metadata: {
          excerpt: message.content.slice(0, 160),
          artifactTitle: artifact.title,
          artifactSlug: artifact.slug,
          ownerSlug: artifact.userProfile.slug,
          actorUsername: user.profile?.username,
        },
      })
    } else {
      await prisma.collect.deleteMany({ where: { userId: user.id, messageId } })
    }

    const [likes, saves, likedByMe, savedByMe] = await Promise.all([
      prisma.like.count({ where: { messageId } }),
      prisma.collect.count({ where: { messageId } }),
      prisma.like.count({ where: { messageId, userId: user.id } }),
      prisma.collect.count({ where: { messageId, userId: user.id } }),
    ])
    return NextResponse.json({
      likes,
      saves,
      likedByMe: likedByMe > 0,
      savedByMe: savedByMe > 0,
    })
  }

  if (target === 'url') {
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : ''
    if (!/^https?:\/\//i.test(rawUrl) || rawUrl.length > 2000) {
      return NextResponse.json({ error: 'Invalid link' }, { status: 400 })
    }
    let domain: string | null = null
    try {
      domain = new URL(rawUrl).hostname.replace(/^www\./, '')
    } catch {
      return NextResponse.json({ error: 'Invalid link' }, { status: 400 })
    }

    // Lazily materialize the URL row on first reaction.
    const urlRow = await prisma.uRL.upsert({
      where: { url: rawUrl },
      update: {},
      create: { url: rawUrl, domain, source: 'user' },
      select: { id: true },
    })
    const urlId = urlRow.id

    if (kind === 'like') {
      if (on) {
        await prisma.like.upsert({
          where: { userId_urlId: { userId: user.id, urlId } },
          update: {},
          create: { userId: user.id, urlId },
        })
      } else {
        await prisma.like.deleteMany({ where: { userId: user.id, urlId } })
      }
    } else if (on) {
      await prisma.collect.upsert({
        where: { userId_urlId: { userId: user.id, urlId } },
        update: {},
        create: { userId: user.id, urlId, userProfileId: user.profile?.id ?? null },
      })
    } else {
      await prisma.collect.deleteMany({ where: { userId: user.id, urlId } })
    }

    const [likes, saves, likedByMe, savedByMe] = await Promise.all([
      prisma.like.count({ where: { urlId } }),
      prisma.collect.count({ where: { urlId } }),
      prisma.like.count({ where: { urlId, userId: user.id } }),
      prisma.collect.count({ where: { urlId, userId: user.id } }),
    ])
    return NextResponse.json({
      likes,
      saves,
      likedByMe: likedByMe > 0,
      savedByMe: savedByMe > 0,
    })
  }

  return NextResponse.json({ error: 'Invalid target' }, { status: 400 })
}
