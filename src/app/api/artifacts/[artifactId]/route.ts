import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canManageArtifact, getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import { isCompleteHtmlDocument } from '@/lib/artifacts'
import { pinArtifactUpdatedAt } from '@/lib/artifactFeed'
import { rewriteArtifactTitleInHtml } from '@/lib/artifactTitleRewrite'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'
import {
  isArtifactPostType,
  isRetiredArtifactType,
  type ArtifactPostType,
} from '@/lib/artifactTypes'

const artifactInclude = {
  userProfile: { select: { username: true, slug: true, avatarUrl: true } },
  currentRevision: true,
  publishedRevision: true,
  revisions: { orderBy: { revisionNumber: 'desc' as const } },
  conversation: {
    include: { messages: { orderBy: { createdAt: 'asc' as const } } },
  },
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const user = await getArtifactUser()
  if (!user) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  }
  const { artifactId } = await params
  const artifact = await prisma.artifact.findFirst({
    where: { id: artifactId, userId: user.id },
    include: artifactInclude,
  })
  if (!artifact) {
    return NextResponse.json({ error: 'Thing not found' }, { status: 404 })
  }
  return NextResponse.json({ artifact })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)
  const user = access.user
  const { artifactId } = await params
  const existing = await prisma.artifact.findUnique({
    where: { id: artifactId },
    select: {
      id: true,
      userId: true,
      userProfileId: true,
      title: true,
      updatedAt: true,
      currentRevisionId: true,
      publishedRevisionId: true,
      currentRevision: { select: { id: true, source: true, revisionNumber: true } },
      publishedRevision: { select: { id: true, source: true, revisionNumber: true } },
    },
  })
  if (!existing || !canManageArtifact(user, existing.userId, existing.userProfileId)) {
    return NextResponse.json({ error: 'Thing not found' }, { status: 404 })
  }

  const body = await request.json().catch(() => ({}))
  const data: {
    title?: string
    description?: string | null
    visibility?: string
    type?: ArtifactPostType
    currentRevisionId?: string
    publishedRevisionId?: string | null
    hiddenFromHome?: boolean
  } = {}

  if (typeof body.title === 'string' && body.title.trim()) {
    data.title = body.title.trim().slice(0, 120)
  }
  if (typeof body.description === 'string' || body.description === null) {
    data.description = body.description?.trim().slice(0, 500) || null
  }
  if (['public', 'unlisted', 'private'].includes(body.visibility)) {
    data.visibility = body.visibility
  }
  if (isArtifactPostType(body.type)) {
    // Don't allow switching an object into a retired template.
    if (isRetiredArtifactType(body.type)) {
      return NextResponse.json(
        {
          error: `${body.type === 'music' ? 'Music' : 'Analysis'} is retired — use Surf, Primer, Moodboard, or Sandbox.`,
        },
        { status: 410 },
      )
    }
    data.type = body.type === 'zine' ? 'page' : body.type
  }
  if (typeof body.hiddenFromHome === 'boolean') {
    if (!isSiteAdmin(user)) {
      return NextResponse.json(
        { error: 'Only an admin can hide chats from the front page' },
        { status: 403 },
      )
    }
    data.hiddenFromHome = body.hiddenFromHome
  }

  if (typeof body.currentRevisionId === 'string') {
    const revision = await prisma.artifactRevision.findFirst({
      where: { id: body.currentRevisionId, artifactId },
      select: { id: true },
    })
    if (!revision) {
      return NextResponse.json({ error: 'Revision not found' }, { status: 400 })
    }
    data.currentRevisionId = revision.id
  }

  const draftSource = body.draft === true
  if (body.publish === true) {
    const revisionId = data.currentRevisionId || existing.currentRevisionId
    if (!revisionId) {
      return NextResponse.json({ error: 'Nothing to publish' }, { status: 400 })
    }
    data.publishedRevisionId = revisionId
  } else if (body.publish === false && !draftSource) {
    data.publishedRevisionId = null
  }

  const makerSuppliedSource = typeof body.source === 'string' ? body.source.trim() : ''
  let replacementSource = makerSuppliedSource
  let titleChromeRevisionId: string | null = null

  // Rename: keep the object's visible header (and <title>) in sync with the chat name.
  // Rewrite the existing published/current revision in place — do not mint a new
  // published revision (that used to reshuffle the home grid).
  if (
    !replacementSource
    && data.title
    && data.title !== existing.title
  ) {
    const base = existing.publishedRevision || existing.currentRevision
    if (base?.source) {
      const rewritten = rewriteArtifactTitleInHtml(base.source, data.title)
      if (rewritten !== base.source) {
        replacementSource = rewritten
        titleChromeRevisionId = base.id
      }
    }
  }

  if (replacementSource && !isCompleteHtmlDocument(replacementSource)) {
    return NextResponse.json(
      { error: 'Source must be a complete HTML document' },
      { status: 400 },
    )
  }
  if (replacementSource.length > 1_000_000) {
    return NextResponse.json({ error: 'Source is too large' }, { status: 413 })
  }

  // Title / cover / chrome tweaks shouldn't jump the chat to the top of the feed —
  // only full prompt / content / publish activity should bump updatedAt.
  const bumpFeed = Boolean(
    (makerSuppliedSource && !draftSource)
    || data.type
    || data.visibility
    || data.currentRevisionId
    || body.publish === true
    || (body.publish === false && !draftSource),
  )
  const updateData = bumpFeed
    ? data
    : { ...data, updatedAt: existing.updatedAt }

  let artifact
  if (titleChromeRevisionId && replacementSource) {
    artifact = await prisma.$transaction(async tx => {
      await tx.artifactRevision.update({
        where: { id: titleChromeRevisionId },
        data: { source: replacementSource },
      })
      return tx.artifact.update({
        where: { id: artifactId },
        data: updateData,
        include: artifactInclude,
      })
    })
    await pinArtifactUpdatedAt(artifactId, existing.updatedAt)
    artifact = await prisma.artifact.findUniqueOrThrow({
      where: { id: artifactId },
      include: artifactInclude,
    })
  } else if (replacementSource) {
    artifact = await prisma.$transaction(async tx => {
      const latest = await tx.artifactRevision.findFirst({
        where: { artifactId },
        orderBy: { revisionNumber: 'desc' },
        select: { revisionNumber: true },
      })
      const revision = await tx.artifactRevision.create({
        data: {
          artifactId,
          revisionNumber: (latest?.revisionNumber || 0) + 1,
          source: replacementSource,
        },
      })
      return tx.artifact.update({
        where: { id: artifactId },
        data: {
          ...updateData,
          currentRevisionId: revision.id,
          ...(draftSource ? {} : { publishedRevisionId: revision.id }),
        },
        include: artifactInclude,
      })
    })
    if (!bumpFeed) {
      await pinArtifactUpdatedAt(artifactId, existing.updatedAt)
      artifact = await prisma.artifact.findUniqueOrThrow({
        where: { id: artifactId },
        include: artifactInclude,
      })
    }
  } else {
    artifact = await prisma.artifact.update({
      where: { id: artifactId },
      data: updateData,
      include: artifactInclude,
    })
    if (!bumpFeed) {
      await pinArtifactUpdatedAt(artifactId, existing.updatedAt)
      artifact = await prisma.artifact.findUniqueOrThrow({
        where: { id: artifactId },
        include: artifactInclude,
      })
    }
  }
  return NextResponse.json({
    artifact,
    previousRevisionId: existing.currentRevision?.id || null,
    revision: artifact.currentRevision
      ? {
          id: artifact.currentRevision.id,
          revisionNumber: artifact.currentRevision.revisionNumber,
        }
      : null,
  })
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)
  const user = access.user
  const { artifactId } = await params
  const artifact = await prisma.artifact.findUnique({
    where: { id: artifactId },
    select: {
      id: true,
      userId: true,
      conversation: { select: { id: true } },
    },
  })
  if (!artifact) {
    return NextResponse.json({ error: 'Thing not found' }, { status: 404 })
  }
  const privileged = user.role === 'owner'
    || user.role === 'admin'
    || (user.profile?.slug || user.profile?.username || '').toLowerCase() === 'pieratt'
  if (artifact.userId !== user.id && !privileged) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  await prisma.$transaction(async tx => {
    await tx.artifact.update({
      where: { id: artifactId },
      data: { currentRevisionId: null, publishedRevisionId: null },
    })
    if (artifact.conversation) {
      await tx.artifactMessage.deleteMany({ where: { conversationId: artifact.conversation.id } })
      await tx.artifactConversation.delete({ where: { id: artifact.conversation.id } })
    }
    await tx.artifactRevision.deleteMany({ where: { artifactId } })
    await tx.artifact.delete({ where: { id: artifactId } })
  })

  return NextResponse.json({ deleted: true })
}
