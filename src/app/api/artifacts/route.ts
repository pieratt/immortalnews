import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { ensureMemberProfile } from '@/lib/memberProfiles'
import { artifactSlug, STARTER_ARTIFACT_SOURCE } from '@/lib/artifacts'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'
import { isArtifactPostType, isLiveArtifactType, isRetiredArtifactType } from '@/lib/artifactTypes'
import { recordArtifactPosted } from '@/lib/sandActivity'

export async function GET() {
  const user = await getArtifactUser()
  if (!user) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  }

  const artifacts = await prisma.artifact.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    include: {
      currentRevision: { select: { id: true, revisionNumber: true } },
      publishedRevision: { select: { id: true, revisionNumber: true } },
      conversation: { select: { _count: { select: { messages: true } } } },
      userProfile: { select: { username: true, slug: true } },
    },
  })

  return NextResponse.json({
    artifacts: artifacts.map(item => ({
      ...item,
      messageCount: item.conversation?._count.messages || 0,
    })),
  })
}

export async function POST(request: NextRequest) {
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)
  const user = access.user

  const body = await request.json().catch(() => ({}))
  // Text/chat artifacts live on the public /sand surface (slug prefix `chat-`
  // routes them into the themed conversation view, not the object stage).
  let postType = isArtifactPostType(body.postType)
    ? body.postType
    : body.kind === 'chat'
      ? 'text'
      : 'postcard'
  // Legacy zine → Surf. Music / Analysis are no longer creatable.
  if (postType === 'zine') postType = 'page'
  if (isRetiredArtifactType(postType)) {
    return NextResponse.json(
      {
        error: `${postType === 'music' ? 'Music' : 'Analysis'} is retired — Postcard is the live type.`,
      },
      { status: 410 },
    )
  }
  if (!isLiveArtifactType(postType)) postType = 'postcard'
  const isChat = postType === 'text'
  const title = typeof body.title === 'string' && body.title.trim()
    ? body.title.trim().slice(0, 120)
    : (isChat ? 'New chat' : 'Untitled thing')
  const requestedSource = typeof body.source === 'string' ? body.source.trim() : ''
  const source = requestedSource || STARTER_ARTIFACT_SOURCE
  const requestedProfileId = Number.isInteger(body.actingAsProfileId)
    ? Number(body.actingAsProfileId)
    : null
  let profile: { id: number; userId: string; username: string; slug: string }
  if (requestedProfileId && requestedProfileId !== user.profile?.id) {
    if (!isSiteAdmin(user)) {
      return NextResponse.json({ error: 'Only an admin can post as another member' }, { status: 403 })
    }
    const target = await prisma.userProfile.findUnique({
      where: { id: requestedProfileId },
      select: { id: true, userId: true, username: true, slug: true },
    })
    if (!target) return NextResponse.json({ error: 'Posting profile not found' }, { status: 404 })
    profile = target
  } else {
    const ensuredProfile = await ensureMemberProfile(user)
    profile = await prisma.userProfile.findUniqueOrThrow({
      where: { id: ensuredProfile.id },
      select: { id: true, userId: true, username: true, slug: true },
    })
  }
  const baseSlug = isChat ? `chat-${Date.now().toString(36)}` : artifactSlug(title)

  const artifact = await prisma.$transaction(async tx => {
    let slug = baseSlug
    for (let suffix = 2; await tx.artifact.findUnique({
      where: { userProfileId_slug: { userProfileId: profile.id, slug } },
      select: { id: true },
    }); suffix++) {
      slug = `${baseSlug}-${suffix}`
    }

    const created = await tx.artifact.create({
      data: {
        userId: profile.userId,
        userProfileId: profile.id,
        title,
        slug,
        type: postType,
        visibility: 'public',
        conversation: { create: {} },
      },
    })
    const revision = await tx.artifactRevision.create({
      data: {
        artifactId: created.id,
        revisionNumber: 1,
        source,
      },
    })
    return tx.artifact.update({
      where: { id: created.id },
      data: {
        currentRevisionId: revision.id,
        publishedRevisionId: revision.id,
      },
      include: {
        currentRevision: true,
        conversation: { include: { messages: true } },
        userProfile: { select: { username: true, slug: true } },
      },
    })
  })

  await recordArtifactPosted({
    id: artifact.id,
    title: artifact.title,
    slug: artifact.slug,
    type: artifact.type,
    userId: artifact.userId,
    userProfileId: artifact.userProfileId,
    userProfile: artifact.userProfile,
  })

  return NextResponse.json({ artifact }, { status: 201 })
}
