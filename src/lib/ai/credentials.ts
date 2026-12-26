import 'server-only'
import { prisma } from '@/lib/prisma'
import { decryptCredential } from './crypto'
import { AIGatewayError, type AICredentialProvider, type AIProvider } from './types'

export function isMissingUserCredentialError(error: unknown): error is AIGatewayError {
  return error instanceof AIGatewayError
    && (error.code === 'credential_required' || error.code === 'credential_invalid')
}

/**
 * Temporary house-key mode for Sand.
 *
 * When on, AI calls prefer the caller's saved key, then fall back to
 * @pieratt's saved key, then OPENAI_API_KEY / ANTHROPIC_API_KEY.
 * Set `SAND_AI_USE_SITE_KEY=0` (or false/off) to restore strict BYOK.
 * Default is ON until we flip it back.
 */
export function sandAiUsesSiteKey() {
  const raw = process.env.SAND_AI_USE_SITE_KEY
  if (raw == null || raw.trim() === '') return true
  return !['0', 'false', 'no', 'off'].includes(raw.trim().toLowerCase())
}

let cachedPierattUserId: string | null | undefined

/** Test helper — clears the pieratt userId memo. */
export function resetSandSiteKeyCache() {
  cachedPierattUserId = undefined
}

async function pierattBillingUserId() {
  if (cachedPierattUserId !== undefined) return cachedPierattUserId
  const profile = await prisma.userProfile.findFirst({
    where: {
      OR: [
        { slug: 'pieratt' },
        { username: 'pieratt' },
      ],
    },
    select: { userId: true },
  })
  cachedPierattUserId = profile?.userId ?? null
  return cachedPierattUserId
}

function serviceApiKey(provider: AICredentialProvider) {
  if (provider === 'openai') {
    return process.env.OPENAI_SERVICE_API_KEY || process.env.OPENAI_API_KEY
  }
  if (provider === 'anthropic') {
    return process.env.ANTHROPIC_SERVICE_API_KEY || process.env.ANTHROPIC_API_KEY
  }
  return process.env.FAL_SERVICE_API_KEY || process.env.FAL_KEY
}

/**
 * Resolve the caller's stored key. When site-key mode is on, Sand may bill
 * pieratt / house keys instead of requiring every maker to BYOK.
 */
export async function requireUserAICredential(args: {
  provider: AIProvider
  userId: string
}) {
  return resolveAICredential({
    provider: args.provider,
    userId: args.userId,
    // Site-key mode opts into the same fallbacks as internal service calls.
    allowServiceCredential: sandAiUsesSiteKey(),
  })
}

export async function resolveAICredential(args: {
  provider: AICredentialProvider
  userId?: string
  apiKey?: string
  allowServiceCredential?: boolean
}) {
  if (args.apiKey?.trim()) return args.apiKey.trim()

  const useSite = sandAiUsesSiteKey()
  const allowService = Boolean(args.allowServiceCredential) || useSite

  if (args.userId) {
    const credential = await prisma.aIProviderCredential.findUnique({
      where: { userId_provider: { userId: args.userId, provider: args.provider } },
    })
    if (credential?.status === 'active') {
      try {
        return decryptCredential(credential)
      } catch {
        // Do NOT mark the row invalid — that makes Settings look empty and
        // forces a re-paste when the real issue is usually server master-key
        // misconfig. Keep the ciphertext; fall through or surface a read error.
        console.error('AI credential decrypt failed', {
          userId: args.userId,
          provider: args.provider,
          credentialId: credential.id,
          keyVersion: credential.keyVersion,
        })
        if (!useSite && !allowService) {
          throw new AIGatewayError(
            'credential_invalid',
            'Your saved API key could not be read. Replace it in Settings.',
            401,
          )
        }
      }
    }
  }

  if (useSite) {
    const pierattUserId = await pierattBillingUserId()
    if (pierattUserId && pierattUserId !== args.userId) {
      const credential = await prisma.aIProviderCredential.findUnique({
        where: { userId_provider: { userId: pierattUserId, provider: args.provider } },
      })
      if (credential?.status === 'active') {
        try {
          return decryptCredential(credential)
        } catch {
          // Leave pieratt's row alone — fall through to env service keys.
        }
      }
    }
  }

  if (allowService) {
    const serviceKey = serviceApiKey(args.provider)
    if (serviceKey) return serviceKey
  }

  throw new AIGatewayError('credential_required', 'Add your API key in Settings to continue.', 402)
}
