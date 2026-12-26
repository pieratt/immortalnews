import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { cancelGenerationAttempt } from '@/lib/ai/attempts'
import { prisma } from '@/lib/prisma'

export async function GET(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ attempt: null })
  const artifactId = request.nextUrl.searchParams.get('artifactId')?.trim()
  if (!artifactId) return NextResponse.json({ attempt: null })

  const attempt = await prisma.artifactGenerationAttempt.findFirst({
    where: { userId: user.id, artifactId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      artifactId: true,
      status: true,
      stage: true,
      provider: true,
      model: true,
      safeErrorCode: true,
      createdAt: true,
      startedAt: true,
      finishedAt: true,
      artifact: {
        select: {
          title: true,
          slug: true,
          userProfile: { select: { slug: true, username: true } },
        },
      },
    },
  })
  return NextResponse.json({ attempt })
}

/** Stop the latest running/queued build for this artifact (no attemptId needed). */
export async function DELETE(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  const artifactId = request.nextUrl.searchParams.get('artifactId')?.trim()
  if (!artifactId) return NextResponse.json({ error: 'artifactId required' }, { status: 400 })

  const attempt = await prisma.artifactGenerationAttempt.findFirst({
    where: {
      userId: user.id,
      artifactId,
      status: { in: ['queued', 'running'] },
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      artifactId: true,
      status: true,
      stage: true,
      safeErrorCode: true,
    },
  })
  if (!attempt) {
    return NextResponse.json({ error: 'No running build to stop', attempt: null }, { status: 404 })
  }

  await cancelGenerationAttempt(artifactId, attempt.id)
  return NextResponse.json({
    attempt: {
      ...attempt,
      status: 'failed',
      stage: 'Stopped by maker',
      safeErrorCode: 'cancelled',
      finishedAt: new Date(),
    },
  })
}
