import 'server-only'
import { createHash, randomUUID } from 'crypto'
import { prisma } from '@/lib/prisma'
import { AIGatewayError } from './types'

const LOCK_MS = 6 * 60_000
export const GENERATION_ERROR_PROVIDER = 'artifact-generation-error'
type ActiveGeneration = {
  controller: AbortController
  cancellationPoll: ReturnType<typeof setInterval>
}
const activeGenerations = new Map<string, ActiveGeneration>()

/**
 * Register the provider request so an authenticated STOP can abort it. The DB
 * poll matters in serverless deployments where DELETE and the running request
 * may land in different isolates and therefore cannot share this Map.
 */
export function generationAttemptSignal(attemptId: string) {
  clearGenerationAttemptSignal(attemptId)
  const controller = new AbortController()
  const cancellationPoll = setInterval(async () => {
    const attempt = await prisma.artifactGenerationAttempt.findUnique({
      where: { id: attemptId },
      select: { safeErrorCode: true },
    }).catch(() => null)
    if (attempt?.safeErrorCode === 'cancelled') controller.abort()
  }, 500)
  activeGenerations.set(attemptId, { controller, cancellationPoll })
  return controller.signal
}

export function clearGenerationAttemptSignal(attemptId: string) {
  const active = activeGenerations.get(attemptId)
  if (active) clearInterval(active.cancellationPoll)
  activeGenerations.delete(attemptId)
}

export function abortGenerationAttempt(attemptId: string) {
  const active = activeGenerations.get(attemptId)
  active?.controller.abort()
  if (active) clearInterval(active.cancellationPoll)
  activeGenerations.delete(attemptId)
}

export function requestIpHash(headers: Headers) {
  const ip = (headers.get('x-forwarded-for') || headers.get('x-real-ip') || 'unknown').split(',')[0].trim()
  const salt = process.env.ABUSE_HASH_SALT || process.env.NEXTAUTH_SECRET || 'wvrld'
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex')
}

export async function enforceGenerationLimit(userId: string, artifactId: string, ipHash: string) {
  const since = new Date(Date.now() - 60_000)
  // Per-user-per-artifact (plus a soft IP cap) so a busy thread does not
  // throttle every other replier on the same Thing.
  const [userOnArtifact, ipCount] = await Promise.all([
    prisma.artifactGenerationAttempt.count({
      where: {
        createdAt: { gte: since },
        userId,
        artifactId,
      },
    }),
    prisma.artifactGenerationAttempt.count({
      where: {
        createdAt: { gte: since },
        ipHash,
      },
    }),
  ])
  if (userOnArtifact >= 8 || ipCount >= 24) {
    throw new AIGatewayError('rate_limited', 'Please wait a moment before asking again.', 429)
  }
}

export async function beginGenerationAttempt(args: {
  artifactId: string
  userId: string
  idempotencyKey: string
  provider: string
  model: string
  type: string
  prompt: string
  displayPrompt?: string
  ipHash: string
}) {
  const existing = await prisma.artifactGenerationAttempt.findUnique({
    where: { userId_idempotencyKey: { userId: args.userId, idempotencyKey: args.idempotencyKey } },
    include: { userMessage: true, assistantMessage: true, resultRevision: true },
  })
  if (existing && existing.status !== 'queued') return { attempt: existing, replay: true }

  await enforceGenerationLimit(args.userId, args.artifactId, args.ipHash)
  const id = existing?.id || randomUUID()
  const now = new Date()
  const lockUntil = new Date(now.getTime() + LOCK_MS)
  const locked = await prisma.artifact.updateMany({
    where: {
      id: args.artifactId,
      OR: [
        { generationLockId: null },
        { generationLockUntil: { lt: now } },
      ],
    },
    data: { generationLockId: id, generationLockUntil: lockUntil },
  })
  if (!locked.count) {
    throw new AIGatewayError('rate_limited', 'This Thing is already generating. Wait for it to finish.', 409)
  }

  try {
    const attempt = existing
      ? await prisma.artifactGenerationAttempt.update({
          where: { id },
          data: {
            status: 'running',
            stage: 'Preparing',
            safeErrorCode: null,
            startedAt: now,
            finishedAt: null,
            ipHash: args.ipHash,
          },
          include: { userMessage: true, assistantMessage: true, resultRevision: true },
        })
      : await prisma.artifactGenerationAttempt.create({
          data: { id, ...args, status: 'running', stage: 'Preparing' },
          include: { userMessage: true, assistantMessage: true, resultRevision: true },
        })
    return { attempt, replay: false }
  } catch (error) {
    await releaseArtifactLock(args.artifactId, id)
    throw error
  }
}

/**
 * Record what a running attempt is currently doing, so the build-status bar
 * can show real progress instead of a generic "Generating…". Best effort —
 * a failed stage write must never break the generation itself.
 */
export async function setGenerationStage(attemptId: string, stage: string) {
  await prisma.artifactGenerationAttempt.update({
    where: { id: attemptId },
    data: { stage },
  }).catch(() => undefined)
}

export async function releaseArtifactLock(artifactId: string, attemptId: string) {
  await prisma.artifact.updateMany({
    where: { id: artifactId, generationLockId: attemptId },
    data: { generationLockId: null, generationLockUntil: null },
  })
}

export async function failGenerationAttempt(
  artifactId: string,
  attemptId: string,
  safeErrorCode: string,
  reply?: { content: string; model?: string; stage?: string },
) {
  await prisma.$transaction(async tx => {
    const attempt = await tx.artifactGenerationAttempt.findUnique({
      where: { id: attemptId },
      select: {
        status: true,
        assistantMessageId: true,
        artifact: { select: { conversation: { select: { id: true } } } },
      },
    })
    // Terminal attempts (including cancelled scrub) must not grow new chat rows.
    if (!['queued', 'running'].includes(attempt?.status || '')) {
      return
    }
    let assistantMessageId = attempt?.assistantMessageId
    if (!assistantMessageId && reply && attempt?.artifact.conversation) {
      const message = await tx.artifactMessage.create({
        data: {
          conversationId: attempt.artifact.conversation.id,
          role: 'assistant',
          content: reply.content,
          provider: GENERATION_ERROR_PROVIDER,
          model: reply.model,
        },
      })
      assistantMessageId = message.id
    }
    await tx.artifactGenerationAttempt.update({
      where: { id: attemptId },
      data: {
        status: 'failed',
        stage: reply?.stage,
        safeErrorCode,
        assistantMessageId,
        finishedAt: new Date(),
      },
    })
    await tx.artifact.updateMany({
      where: { id: artifactId, generationLockId: attemptId },
      data: { generationLockId: null, generationLockUntil: null },
    })
  })
}

/**
 * Stop a running build: scrub any half-written revision (so object evidence
 * leaves the nav/workspace), keep the maker's prompt, and leave a short
 * assistant reply so the thread stays conversational.
 */
export async function cancelGenerationAttempt(artifactId: string, attemptId: string) {
  abortGenerationAttempt(attemptId)
  await prisma.$transaction(async tx => {
    const attempt = await tx.artifactGenerationAttempt.findUnique({
      where: { id: attemptId },
      select: {
        status: true,
        userMessageId: true,
        assistantMessageId: true,
        resultRevisionId: true,
        model: true,
        artifact: {
          select: {
            type: true,
            currentRevisionId: true,
            publishedRevisionId: true,
            conversation: { select: { id: true } },
          },
        },
      },
    })
    if (!attempt || !['queued', 'running'].includes(attempt.status)) {
      return
    }

    const resultRevisionId = attempt.resultRevisionId
    let assistantMessageId = attempt.assistantMessageId

    // Prefer a clear "Process stopped." over whatever partial AI text landed.
    if (attempt.artifact.conversation) {
      if (assistantMessageId) {
        await tx.artifactMessage.update({
          where: { id: assistantMessageId },
          data: {
            content: 'Process stopped.',
            provider: GENERATION_ERROR_PROVIDER,
            model: attempt.model || undefined,
          },
        })
      } else {
        const message = await tx.artifactMessage.create({
          data: {
            conversationId: attempt.artifact.conversation.id,
            role: 'assistant',
            content: 'Process stopped.',
            provider: GENERATION_ERROR_PROVIDER,
            model: attempt.model || undefined,
          },
        })
        assistantMessageId = message.id
      }
    }

    await tx.artifactGenerationAttempt.update({
      where: { id: attemptId },
      data: {
        status: 'failed',
        stage: 'Stopped by maker',
        safeErrorCode: 'cancelled',
        assistantMessageId,
        resultRevisionId: null,
        finishedAt: new Date(),
      },
    })
    await tx.artifact.updateMany({
      where: { id: artifactId, generationLockId: attemptId },
      data: { generationLockId: null, generationLockUntil: null },
    })

    if (resultRevisionId) {
      const wasCurrent = attempt.artifact.currentRevisionId === resultRevisionId
      const wasPublished = attempt.artifact.publishedRevisionId === resultRevisionId
      if (wasCurrent || wasPublished) {
        const previous = await tx.artifactRevision.findFirst({
          where: { artifactId, id: { not: resultRevisionId } },
          orderBy: { revisionNumber: 'desc' },
          select: { id: true },
        })
        await tx.artifact.update({
          where: { id: artifactId },
          data: {
            ...(wasCurrent ? { currentRevisionId: previous?.id ?? null } : {}),
            ...(wasPublished ? { publishedRevisionId: previous?.id ?? null } : {}),
          },
        })
      }
      await tx.artifactMessage.updateMany({
        where: { revisionId: resultRevisionId },
        data: { revisionId: null },
      })
      await tx.artifactRevision.delete({ where: { id: resultRevisionId } })
    }

    // Object type flips to Moodboard/Primer/etc. before the build finishes.
    // If the live revision is still an empty starter shell, demote back to
    // Chat so the left nav doesn't keep a hollow object footprint.
    const after = await tx.artifact.findUnique({
      where: { id: artifactId },
      select: {
        type: true,
        publishedRevision: { select: { source: true } },
      },
    })
    if (after && after.type !== 'text') {
      const source = after.publishedRevision?.source || ''
      const looksEmpty = !source || source.length < 160 || !/<img\b/i.test(source)
      if (looksEmpty) {
        await tx.artifact.update({
          where: { id: artifactId },
          data: { type: 'text' },
        })
      }
    }
  })
}
