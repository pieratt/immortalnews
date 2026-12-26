/** @jest-environment node */

jest.mock('server-only', () => ({}), { virtual: true })
jest.mock('@/lib/prisma', () => ({
  prisma: {
    aIProviderCredential: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    userProfile: {
      findFirst: jest.fn(),
    },
  },
}))

import { prisma } from '@/lib/prisma'
import {
  requireUserAICredential,
  resetSandSiteKeyCache,
  resolveAICredential,
  sandAiUsesSiteKey,
} from './credentials'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const credentialStore = prisma.aIProviderCredential as jest.Mocked<typeof prisma.aIProviderCredential>
const profileStore = prisma.userProfile as jest.Mocked<typeof prisma.userProfile>

describe('AI credential resolution', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    resetSandSiteKeyCache()
    delete process.env.OPENAI_API_KEY
    delete process.env.OPENAI_SERVICE_API_KEY
    delete process.env.ANTHROPIC_API_KEY
    delete process.env.ANTHROPIC_SERVICE_API_KEY
    // Strict BYOK for legacy assertions unless a test opts into site-key mode.
    process.env.SAND_AI_USE_SITE_KEY = '0'
  })

  afterEach(() => {
    delete process.env.SAND_AI_USE_SITE_KEY
    resetSandSiteKeyCache()
  })

  it('defaults site-key mode on when the env flag is unset', () => {
    delete process.env.SAND_AI_USE_SITE_KEY
    expect(sandAiUsesSiteKey()).toBe(true)
  })

  it('does not fall back to a server key for a user request when BYOK is on', async () => {
    credentialStore.findUnique.mockResolvedValue(null)
    process.env.OPENAI_API_KEY = 'server-key'
    await expect(resolveAICredential({ provider: 'openai', userId: 'user-1' }))
      .rejects.toMatchObject({ code: 'credential_required' })
  })

  it('requireUserAICredential never spends house keys on Sand makers when BYOK is on', async () => {
    credentialStore.findUnique.mockResolvedValue(null)
    process.env.OPENAI_API_KEY = 'server-key'
    process.env.OPENAI_SERVICE_API_KEY = 'service-key'
    await expect(requireUserAICredential({ provider: 'openai', userId: 'user-1' }))
      .rejects.toMatchObject({ code: 'credential_required' })
  })

  it('allows service credentials only through the explicit internal path', async () => {
    process.env.OPENAI_SERVICE_API_KEY = 'service-key'
    await expect(resolveAICredential({ provider: 'openai', allowServiceCredential: true }))
      .resolves.toBe('service-key')
  })

  it('site-key mode bills pieratt then the env service key', async () => {
    delete process.env.SAND_AI_USE_SITE_KEY
    process.env.OPENAI_API_KEY = 'house-openai'
    credentialStore.findUnique.mockResolvedValue(null)
    profileStore.findFirst.mockResolvedValue({ userId: 'pieratt-user' } as never)

    await expect(requireUserAICredential({ provider: 'openai', userId: 'paul-user' }))
      .resolves.toBe('house-openai')

    expect(profileStore.findFirst).toHaveBeenCalled()
    expect(credentialStore.findUnique).toHaveBeenCalledWith({
      where: { userId_provider: { userId: 'paul-user', provider: 'openai' } },
    })
    expect(credentialStore.findUnique).toHaveBeenCalledWith({
      where: { userId_provider: { userId: 'pieratt-user', provider: 'openai' } },
    })
  })

  it('gates generate and chat routes on BYOK before any soft fallback', () => {
    const generate = readFileSync(
      resolve(process.cwd(), 'src/app/api/artifacts/[artifactId]/generate/route.ts'),
      'utf8',
    )
    const chat = readFileSync(
      resolve(process.cwd(), 'src/app/api/artifacts/[artifactId]/chat/route.ts'),
      'utf8',
    )
    const composer = readFileSync(
      resolve(process.cwd(), 'src/app/sand/ChatComposer.tsx'),
      'utf8',
    )
    expect(generate).toContain('requireUserAICredential')
    expect(generate).toContain('isMissingUserCredentialError')
    expect(generate).not.toContain('no API key required')
    expect(chat).toContain('requireUserAICredential')
    expect(composer).toContain('Add your API key in Settings before making anything.')
  })
})
