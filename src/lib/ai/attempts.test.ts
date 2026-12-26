/** @jest-environment node */

jest.mock('server-only', () => ({}), { virtual: true })
jest.mock('@/lib/prisma', () => ({
  prisma: {
    artifactGenerationAttempt: {
      findUnique: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    artifact: {
      updateMany: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
    },
    artifactMessage: {
      delete: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    artifactRevision: {
      findFirst: jest.fn(),
      delete: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}))

import { prisma } from '@/lib/prisma'
import {
  abortGenerationAttempt,
  beginGenerationAttempt,
  cancelGenerationAttempt,
  clearGenerationAttemptSignal,
  generationAttemptSignal,
} from './attempts'

const attempts = prisma.artifactGenerationAttempt as unknown as {
  findUnique: jest.Mock
  count: jest.Mock
  create: jest.Mock
  update: jest.Mock
}
const artifacts = prisma.artifact as unknown as {
  updateMany: jest.Mock
  update: jest.Mock
  findUnique: jest.Mock
}
const messages = prisma.artifactMessage as unknown as {
  delete: jest.Mock
  update: jest.Mock
  updateMany: jest.Mock
  create: jest.Mock
}
const revisions = prisma.artifactRevision as unknown as {
  findFirst: jest.Mock
  delete: jest.Mock
}
const tx = prisma.$transaction as unknown as jest.Mock

const request = {
  artifactId: 'artifact-1',
  userId: 'user-1',
  idempotencyKey: 'request-1',
  provider: 'openai',
  model: 'gpt-4.1-mini',
  type: 'chat',
  prompt: 'Hello',
  displayPrompt: 'Hello',
  ipHash: 'ip-hash',
}

describe('generation attempt idempotency and locking', () => {
  beforeEach(() => jest.clearAllMocks())

  it('replays the original result for the same user idempotency key', async () => {
    const existing = { id: 'attempt-1', status: 'succeeded' }
    attempts.findUnique.mockResolvedValue(existing)
    await expect(beginGenerationAttempt(request)).resolves.toEqual({ attempt: existing, replay: true })
    expect(attempts.create).not.toHaveBeenCalled()
    expect(artifacts.updateMany).not.toHaveBeenCalled()
  })

  it('rejects concurrent generation when the artifact lock is held', async () => {
    attempts.findUnique.mockResolvedValue(null)
    attempts.count.mockResolvedValue(0)
    artifacts.updateMany.mockResolvedValue({ count: 0 })
    await expect(beginGenerationAttempt(request)).rejects.toMatchObject({ status: 409 })
    expect(attempts.create).not.toHaveBeenCalled()
  })

  it('creates one attempt only after acquiring the artifact lock', async () => {
    attempts.findUnique.mockResolvedValue(null)
    attempts.count.mockResolvedValue(0)
    artifacts.updateMany.mockResolvedValue({ count: 1 })
    attempts.create.mockResolvedValue({ id: 'attempt-2', status: 'running' })
    await expect(beginGenerationAttempt(request)).resolves.toMatchObject({ replay: false })
    expect(artifacts.updateMany.mock.invocationCallOrder[0])
      .toBeLessThan(attempts.create.mock.invocationCallOrder[0])
  })

  it('aborts the active provider request when a build is stopped', () => {
    const signal = generationAttemptSignal('attempt-stop')
    expect(signal.aborted).toBe(false)
    abortGenerationAttempt('attempt-stop')
    expect(signal.aborted).toBe(true)
    clearGenerationAttemptSignal('attempt-stop')
  })

  it('scrubs half-built revisions and leaves a Process stopped reply', async () => {
    tx.mockImplementation(async (fn: (client: typeof prisma) => Promise<unknown>) => fn(prisma))
    attempts.findUnique.mockResolvedValue({
      status: 'running',
      userMessageId: 'user-msg',
      assistantMessageId: 'assistant-msg',
      resultRevisionId: 'rev-2',
      model: 'gpt-4.1',
      artifact: {
        type: 'gallery',
        currentRevisionId: 'rev-2',
        publishedRevisionId: 'rev-2',
        conversation: { id: 'convo-1' },
      },
    })
    attempts.update.mockResolvedValue({})
    artifacts.updateMany.mockResolvedValue({ count: 1 })
    revisions.findFirst.mockResolvedValue({ id: 'rev-1' })
    artifacts.update.mockResolvedValue({})
    artifacts.findUnique.mockResolvedValue({
      type: 'gallery',
      publishedRevision: { source: '<!doctype html><title>New</title>' },
    })
    messages.update.mockResolvedValue({})
    messages.updateMany.mockResolvedValue({ count: 1 })
    revisions.delete.mockResolvedValue({})

    await cancelGenerationAttempt('artifact-1', 'attempt-stop')

    expect(messages.update).toHaveBeenCalledWith({
      where: { id: 'assistant-msg' },
      data: expect.objectContaining({ content: 'Process stopped.' }),
    })
    expect(attempts.update).toHaveBeenCalledWith({
      where: { id: 'attempt-stop' },
      data: expect.objectContaining({
        status: 'failed',
        safeErrorCode: 'cancelled',
        assistantMessageId: 'assistant-msg',
        resultRevisionId: null,
      }),
    })
    expect(artifacts.update).toHaveBeenCalledWith({
      where: { id: 'artifact-1' },
      data: { currentRevisionId: 'rev-1', publishedRevisionId: 'rev-1' },
    })
    expect(revisions.delete).toHaveBeenCalledWith({ where: { id: 'rev-2' } })
    expect(messages.delete).not.toHaveBeenCalled()
    expect(artifacts.update).toHaveBeenCalledWith({
      where: { id: 'artifact-1' },
      data: { type: 'text' },
    })
  })
})
