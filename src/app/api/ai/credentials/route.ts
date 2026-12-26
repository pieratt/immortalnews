import { NextRequest, NextResponse } from 'next/server'
import { encryptCredential } from '@/lib/ai/crypto'
import { validateFalApiKey } from '@/lib/ai/fal'
import { generateAI } from '@/lib/ai/gateway'
import { assertModelCapabilities } from '@/lib/ai/models'
import {
  AIGatewayError,
  AI_PROVIDERS,
  aiCredentialProviderLabel,
  isAICredentialProvider,
  isAIProvider,
  type AICredentialProvider,
  type AIProvider,
} from '@/lib/ai/types'
import { getAuthenticatedArtifactUser } from '@/lib/artifactAuth'
import { prisma } from '@/lib/prisma'

const DEFAULT_MODELS: Record<AIProvider, string> = {
  openai: 'gpt-4.1-mini',
  anthropic: 'claude-sonnet-4-6',
}

function metadata(credential: {
  provider: string
  status: string
  fingerprint: string
  lastFour: string
  validatedAt: Date | null
  lastErrorCode: string | null
}) {
  return {
    provider: credential.provider,
    status: credential.status,
    fingerprint: credential.fingerprint,
    lastFour: credential.lastFour,
    validatedAt: credential.validatedAt,
    lastErrorCode: credential.lastErrorCode,
  }
}

async function validateCredentialKey(provider: AICredentialProvider, apiKey: string, model: string) {
  if (provider === 'fal') {
    await validateFalApiKey(apiKey)
    return
  }
  assertModelCapabilities(provider, model, ['text'])
  await generateAI({
    provider,
    model,
    messages: [{ role: 'user', content: 'Reply with only: OK' }],
    maxOutputTokens: 8,
    timeoutMs: 12_000,
    credential: { apiKey },
  })
}

export async function GET() {
  const user = await getAuthenticatedArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  const credentials = await prisma.aIProviderCredential.findMany({
    where: { userId: user.id, status: { not: 'revoked' } },
    orderBy: { provider: 'asc' },
  })
  const preferenceProvider = isAIProvider(user.aiPreference?.provider)
    ? user.aiPreference.provider
    : 'anthropic'
  return NextResponse.json({
    credentials: credentials.map(metadata),
    preference: user.aiPreference
      ? {
          provider: preferenceProvider,
          model: user.aiPreference.model || DEFAULT_MODELS[preferenceProvider],
        }
      : {
          provider: 'anthropic',
          model: DEFAULT_MODELS.anthropic,
        },
  })
}

export async function POST(request: NextRequest) {
  const user = await getAuthenticatedArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const provider = isAICredentialProvider(body.provider) ? body.provider : null
  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : ''
  const textProvider = provider && isAIProvider(provider) ? provider : null
  const model = typeof body.model === 'string' && body.model.trim()
    ? body.model.trim().slice(0, 100)
    : textProvider
      ? DEFAULT_MODELS[textProvider]
      : 'fal'
  if (!provider || !apiKey) {
    return NextResponse.json({ error: 'Provider and API key are required' }, { status: 400 })
  }

  try {
    await validateCredentialKey(provider, apiKey, model)
    const encrypted = encryptCredential(apiKey)
    const credential = await prisma.aIProviderCredential.upsert({
      where: { userId_provider: { userId: user.id, provider } },
      create: {
        userId: user.id,
        provider,
        ...encrypted,
        status: 'active',
        validatedAt: new Date(),
      },
      update: {
        ...encrypted,
        status: 'active',
        validatedAt: new Date(),
        lastErrorCode: null,
      },
    })

    // FAL is credential-only — never become the chat/generate preference.
    if (!textProvider) {
      return NextResponse.json({
        credential: metadata(credential),
        preference: user.aiPreference || {
          provider: 'anthropic',
          model: DEFAULT_MODELS.anthropic,
        },
      })
    }

    const preference = await prisma.aIProviderPreference.upsert({
      where: { userId: user.id },
      create: { userId: user.id, provider: textProvider, model },
      update: { provider: textProvider, model },
    })
    return NextResponse.json({ credential: metadata(credential), preference })
  } catch (error) {
    const gatewayError = error instanceof AIGatewayError ? error : null
    const message = gatewayError?.message
      || (error instanceof Error && /credential encryption|master key/i.test(error.message)
        ? 'Server encryption is not configured. Ask an admin to set AI_CREDENTIAL_MASTER_KEY.'
        : 'Could not save the encrypted key')
    console.error('AI credential save failed', {
      userId: user.id,
      provider,
      code: gatewayError?.code || (error instanceof Error ? error.message : 'unknown'),
    })
    return NextResponse.json(
      { error: message, code: gatewayError?.code },
      { status: gatewayError?.status || 500 },
    )
  }
}

export async function PATCH(request: NextRequest) {
  const user = await getAuthenticatedArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const provider = AI_PROVIDERS.includes(body.provider) ? body.provider as AIProvider : null
  const model = typeof body.model === 'string' ? body.model.trim().slice(0, 100) : ''
  if (!provider || !model) return NextResponse.json({ error: 'Provider and model are required' }, { status: 400 })
  try {
    assertModelCapabilities(provider, model, ['text'])
    const credential = await prisma.aIProviderCredential.findUnique({
      where: { userId_provider: { userId: user.id, provider } },
    })
    if (!credential || credential.status !== 'active') {
      return NextResponse.json(
        { error: `Add a valid ${aiCredentialProviderLabel(provider)} key first` },
        { status: 409 },
      )
    }
    // A provider may list models that require a newer endpoint or that this
    // particular key cannot actually invoke. Verify the chosen model before
    // making it the generation default so failures happen here, in context.
    await generateAI({
      provider,
      model,
      messages: [{ role: 'user', content: 'Reply with only: OK' }],
      maxOutputTokens: 8,
      timeoutMs: 12_000,
      credential: { userId: user.id },
    })
    const preference = await prisma.aIProviderPreference.upsert({
      where: { userId: user.id },
      create: { userId: user.id, provider, model },
      update: { provider, model },
    })
    return NextResponse.json({ preference })
  } catch (error) {
    const gatewayError = error instanceof AIGatewayError ? error : null
    return NextResponse.json({ error: gatewayError?.message || 'Could not save preference' }, { status: gatewayError?.status || 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const user = await getAuthenticatedArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const provider = isAICredentialProvider(body.provider) ? body.provider : null
  if (!provider) return NextResponse.json({ error: 'Provider is required' }, { status: 400 })
  await prisma.aIProviderCredential.updateMany({
    where: { userId: user.id, provider },
    data: { status: 'revoked', lastErrorCode: null },
  })
  return NextResponse.json({ revoked: true })
}
