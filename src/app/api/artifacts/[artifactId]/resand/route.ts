import { NextRequest, NextResponse } from 'next/server'
import { isSiteAdmin } from '@/lib/artifactAuth'
import { ARTIFACT_TYPE_LABELS, isArtifactPostType } from '@/lib/artifactTypes'
import { ensureMemberProfile } from '@/lib/memberProfiles'
import { prisma } from '@/lib/prisma'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'
import { recordArtifactPosted } from '@/lib/sandActivity'

/**
 * Duplicate a published object + its editable prompt into a fresh chat-first
 * conversation owned by the requester. The new thread opens as:
 *   user: "resand {title}"
 *   AI:   created object (same HTML + design prompt)
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)
  const user = access.user

  const { artifactId } = await params
  const body = await request.json().catch(() => ({}))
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
    const ensured = await ensureMemberProfile(user)
    profile = await prisma.userProfile.findUniqueOrThrow({
      where: { id: ensured.id },
      select: { id: true, userId: true, username: true, slug: true },
    })
  }

  const original = await prisma.artifact.findFirst({
    where: {
      id: artifactId,
      visibility: { in: ['public', 'unlisted'] },
      publishedRevisionId: { not: null },
    },
    include: {
      publishedRevision: { select: { source: true } },
      conversation: {
        select: {
          messages: {
            where: {
              provider: { in: ['artifact-design-prompt', 'artifact-zine-design-prompt'] },
            },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { content: true, provider: true },
          },
        },
      },
    },
  })
  if (!original?.publishedRevision) {
    return NextResponse.json({ error: 'Thing not found' }, { status: 404 })
  }

  // Reprompted copies get a Re: title so the fork is obvious in feeds/nav.
  const baseTitle = original.title.replace(/^Re:\s*/i, '').trim() || 'Untitled'
  const title = `Re: ${baseTitle}`.slice(0, 120)
  const typeLabel = isArtifactPostType(original.type)
    ? ARTIFACT_TYPE_LABELS[original.type].toLowerCase()
    : 'object'
  const userPrompt = `reprompt ${typeLabel} ${title}`.slice(0, 2_000)
  const designPrompt = original.conversation?.messages[0]
  const baseSlug = `chat-${Date.now().toString(36)}`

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
        type: original.type,
        visibility: 'public',
        forkedFromId: original.id,
        conversation: { create: {} },
      },
      include: { conversation: { select: { id: true } } },
    })
    const revision = await tx.artifactRevision.create({
      data: {
        artifactId: created.id,
        revisionNumber: 1,
        source: original.publishedRevision!.source,
      },
    })
    const conversationId = created.conversation!.id

    if (designPrompt?.content?.trim()) {
      await tx.artifactMessage.create({
        data: {
          conversationId,
          role: 'system',
          content: designPrompt.content,
          provider: designPrompt.provider || 'artifact-design-prompt',
        },
      })
    }

    await tx.artifactMessage.create({
      data: {
        conversationId,
        role: 'user',
        content: userPrompt,
        provider: 'artifact-generation-user',
        model: profile.username,
        authorUserId: user.id,
        authorProfileId: profile.id,
        speakerProfileId: profile.id,
      },
    })
    await tx.artifactMessage.create({
      data: {
        conversationId,
        role: 'assistant',
        content: `Created ${title}.`,
        provider: 'artifact-generation-ai',
        revisionId: revision.id,
        authorUserId: user.id,
        authorProfileId: profile.id,
        speakerProfileId: profile.id,
      },
    })

    return tx.artifact.update({
      where: { id: created.id },
      data: {
        currentRevisionId: revision.id,
        publishedRevisionId: revision.id,
      },
      select: {
        id: true,
        title: true,
        slug: true,
        type: true,
        userId: true,
        userProfileId: true,
        userProfile: { select: { username: true, slug: true } },
      },
    })
  })

  await recordArtifactPosted(artifact, { excerpt: `reprompt ${artifact.title}` })

  return NextResponse.json({ artifact }, { status: 201 })
}
