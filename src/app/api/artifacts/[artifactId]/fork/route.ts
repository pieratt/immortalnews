import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { ensureMemberProfile } from '@/lib/memberProfiles'
import { artifactSlug } from '@/lib/artifacts'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'
import { recordArtifactPosted } from '@/lib/sandActivity'

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)
  const user = access.user

  const { artifactId } = await params
  const original = await prisma.artifact.findFirst({
    where: {
      id: artifactId,
      visibility: { in: ['public', 'unlisted'] },
      publishedRevisionId: { not: null },
    },
    include: { publishedRevision: true },
  })
  if (!original?.publishedRevision) {
    return NextResponse.json({ error: 'Thing not found' }, { status: 404 })
  }

  const profile = await ensureMemberProfile(user)
  const title = `${original.title} remix`.slice(0, 120)
  const baseSlug = artifactSlug(title)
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
        userId: user.id,
        userProfileId: profile.id,
        title,
        slug,
        visibility: 'public',
        forkedFromId: original.id,
        conversation: { create: {} },
      },
    })
    const revision = await tx.artifactRevision.create({
      data: {
        artifactId: created.id,
        revisionNumber: 1,
        source: original.publishedRevision!.source,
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

  await recordArtifactPosted(artifact, { excerpt: artifact.title })

  return NextResponse.json({ artifact }, { status: 201 })
}
