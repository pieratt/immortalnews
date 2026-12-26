/** Text-generation providers used by chat / object builds. */
export const AI_PROVIDERS = ['openai', 'anthropic'] as const
export type AIProvider = typeof AI_PROVIDERS[number]

/**
 * All BYOK slots makers can store in Settings.
 * `fal` is credential-only for now (image/media tools); it is never the
 * chat/generate preference until a FAL caller is wired.
 */
export const AI_CREDENTIAL_PROVIDERS = ['openai', 'anthropic', 'fal'] as const
export type AICredentialProvider = typeof AI_CREDENTIAL_PROVIDERS[number]

export function isAIProvider(value: unknown): value is AIProvider {
  return typeof value === 'string' && (AI_PROVIDERS as readonly string[]).includes(value)
}

export function isAICredentialProvider(value: unknown): value is AICredentialProvider {
  return typeof value === 'string' && (AI_CREDENTIAL_PROVIDERS as readonly string[]).includes(value)
}

export function aiCredentialProviderLabel(provider: AICredentialProvider) {
  if (provider === 'openai') return 'OpenAI'
  if (provider === 'anthropic') return 'Anthropic'
  return 'FAL.ai'
}

/** Image generation is FAL only — never the chat/generate preference. */
export const FAL_IMAGE_PROVIDER = 'fal'
export const FAL_IMAGE_MODEL = 'fal-ai/nano-banana-2'

export type AICapability = 'text' | 'long-output' | 'vision' | 'web-search' | 'json'

export type AIMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string
  imageUrls?: string[]
}

export type AIGenerateRequest = {
  provider: AIProvider
  model: string
  messages: AIMessage[]
  capabilities?: AICapability[]
  maxOutputTokens?: number
  timeoutMs?: number
  signal?: AbortSignal
  responseFormat?: 'text' | 'json'
  forceWebSearch?: boolean
  webSearchMaxUses?: number
  /** Anthropic web_search only — bare hostnames never returned in results. */
  webSearchBlockedDomains?: string[]
  streamLongOutput?: boolean
  credential: {
    userId?: string
    apiKey?: string
    allowServiceCredential?: boolean
  }
}

export type AIGenerateResult = {
  text: string
  provider: AIProvider
  model: string
  citations: Array<{ url: string; title: string }>
  durationMs: number
}

export type AIErrorCode =
  | 'credential_required'
  | 'credential_invalid'
  | 'insufficient_balance'
  | 'rate_limited'
  | 'model_unsupported'
  | 'timeout'
  | 'provider_unavailable'
  | 'invalid_response'

export class AIGatewayError extends Error {
  constructor(
    public readonly code: AIErrorCode,
    message: string,
    public readonly status: number,
    public readonly retryable = false,
  ) {
    super(message)
    this.name = 'AIGatewayError'
  }
}
