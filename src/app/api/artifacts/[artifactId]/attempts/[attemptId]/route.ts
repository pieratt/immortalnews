import { randomUUID } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { cancelGenerationAttempt } from '@/lib/ai/attempts'
import { prisma } from '@/lib/prisma'

async function ownedAttempt(userId: string, artifactId: string, attemptId: string) {
  return prisma.artifactGenerationAttempt.findFirst({
    where: { id: attemptId, artifactId, userId },
    select: {
      id: true,
      artifactId: true,
      type: true,
      status: true,
      stage: true,
      provider: true,
      model: true,
      attemptCount: true,
      idempotencyKey: true,
      safeErrorCode: true,
      resultRevisionId: true,
      createdAt: true,
      startedAt: true,
      finishedAt: true,
      prompt: true,
      displayPrompt: true,
    },
  })
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ artifactId: string; attemptId: string }> },
) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  const { artifactId, attemptId } = await params
  const attempt = await ownedAttempt(user.id, artifactId, attemptId)
  if (!attempt) return NextResponse.json({ error: 'Attempt not found' }, { status: 404 })
  const {
    prompt: _prompt,
    displayPrompt: _displayPrompt,
    idempotencyKey: _idempotencyKey,
    ...safeAttempt
  } = attempt
  return NextResponse.json({ attempt: safeAttempt })
}

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ artifactId: string; attemptId: string }> },
) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  const { artifactId, attemptId } = await params
  const attempt = await ownedAttempt(user.id, artifactId, attemptId)
  if (!attempt) return NextResponse.json({ error: 'Attempt not found' }, { status: 404 })
  if (attempt.status === 'running') {
    return NextResponse.json({ error: 'This attempt is still running' }, { status: 409 })
  }
  // Fresh key — reusing the failed key either no-ops as a replay or reopens
  // the same attempt without the original client flags (designAuthority, etc.).
  const idempotencyKey = randomUUID()
  // attempt.prompt is the already-wrapped generationPrompt; the maker brief
  // lives in displayPrompt. Sending the wrapped prompt again double-nests
  // editable designs and often yields prose instead of HTML.
  const makerPrompt = (attempt.displayPrompt || attempt.prompt || '').trim()
  const designedType = !['text', 'chat'].includes(attempt.type)
  await prisma.artifactGenerationAttempt.update({
    where: { id: attempt.id },
    data: {
      // Leave this row failed; the new generate call creates/uses the new key.
      attemptCount: { increment: 1 },
    },
  })
  return NextResponse.json({
    endpoint: attempt.type === 'chat'
      ? `/api/artifacts/${artifactId}/chat`
      : `/api/artifacts/${artifactId}/generate`,
    payload: {
      prompt: makerPrompt,
      displayPrompt: makerPrompt,
      idempotencyKey,
      ...(designedType
        ? {
            designAuthority: true,
            persistPrompt: false,
            publish: false,
            recordConversation: false,
          }
        : {}),
    },
  })
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ artifactId: string; attemptId: string }> },
) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  const { artifactId, attemptId } = await params
  const attempt = await ownedAttempt(user.id, artifactId, attemptId)
  if (!attempt) return NextResponse.json({ error: 'Attempt not found' }, { status: 404 })
  if (!['queued', 'running'].includes(attempt.status)) {
    return NextResponse.json({ attempt })
  }
  await cancelGenerationAttempt(artifactId, attemptId)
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
