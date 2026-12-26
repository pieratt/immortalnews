import { NextRequest, NextResponse } from 'next/server'
import { resolveAICredential } from '@/lib/ai/credentials'
import { AI_PROVIDERS, type AIProvider } from '@/lib/ai/types'
import { getAuthenticatedArtifactUser } from '@/lib/artifactAuth'

const FALLBACK_MODELS: Record<AIProvider, string[]> = {
  openai: ['gpt-4.1', 'gpt-4.1-mini', 'gpt-4.1-nano', 'gpt-4o', 'gpt-4o-mini'],
  anthropic: ['claude-opus-4-6', 'claude-sonnet-4-6', 'claude-haiku-4-5'],
}

function usefulOpenAIModel(id: string) {
  return /^(gpt-|o[134](?:-|$))/i.test(id)
    && !/(audio|realtime|transcribe|tts|image|search|embedding|moderation)/i.test(id)
}

function usefulAnthropicModel(id: string) {
  return /^claude-/i.test(id)
}

export async function GET(request: NextRequest) {
  const user = await getAuthenticatedArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })

  const requested = request.nextUrl.searchParams.get('provider')
  const provider = AI_PROVIDERS.includes(requested as AIProvider)
    ? requested as AIProvider
    : null
  if (!provider) return NextResponse.json({ error: 'Provider is required' }, { status: 400 })

  try {
    const apiKey = await resolveAICredential({ provider, userId: user.id })
    const response = await fetch(
      provider === 'openai'
        ? 'https://api.openai.com/v1/models'
        : 'https://api.anthropic.com/v1/models?limit=100',
      {
        headers: provider === 'openai'
          ? { Authorization: `Bearer ${apiKey}` }
          : { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        signal: AbortSignal.timeout(10_000),
      },
    )
    if (!response.ok) {
      return NextResponse.json({
        models: FALLBACK_MODELS[provider],
        source: 'fallback',
      })
    }

    const body = await response.json() as { data?: Array<{ id?: string }> }
    const accepts = provider === 'openai' ? usefulOpenAIModel : usefulAnthropicModel
    const discovered = (body.data || [])
      .flatMap(item => typeof item.id === 'string' && accepts(item.id) ? [item.id] : [])
      .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
    const models = [...new Set([...FALLBACK_MODELS[provider], ...discovered])]
    return NextResponse.json({ models, source: 'provider' })
  } catch {
    return NextResponse.json({
      models: FALLBACK_MODELS[provider],
      source: 'fallback',
    })
  }
}
