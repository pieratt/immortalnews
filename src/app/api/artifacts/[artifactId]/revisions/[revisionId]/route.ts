import { NextRequest, NextResponse } from 'next/server'
import { canManageArtifact, getAuthenticatedArtifactUser } from '@/lib/artifactAuth'
import { prisma } from '@/lib/prisma'

/** Maker-only: fetch one revision's snapshot (prompt + model) for version restore. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ artifactId: string; revisionId: string }> },
) {
  const user = await getAuthenticatedArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })

  const { artifactId, revisionId } = await params
  const artifact = await prisma.artifact.findFirst({
    where: { id: artifactId },
    select: { id: true, userId: true, userProfileId: true },
  })
  if (!artifact || !canManageArtifact(user, artifact.userId, artifact.userProfileId)) {
    return NextResponse.json({ error: 'Thing not found' }, { status: 404 })
  }

  const revision = await prisma.artifactRevision.findFirst({
    where: { id: revisionId, artifactId },
    select: {
      id: true,
      revisionNumber: true,
      createdAt: true,
      model: true,
      provider: true,
      promptSnapshot: true,
    },
  })
  if (!revision) return NextResponse.json({ error: 'Revision not found' }, { status: 404 })

  return NextResponse.json({ revision })
}
