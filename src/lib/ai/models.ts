import type { AICapability, AIProvider } from './types'
import { AIGatewayError } from './types'

type ModelDefinition = {
  provider: AIProvider
  capabilities: ReadonlySet<AICapability>
}

const OPENAI_CAPABILITIES = new Set<AICapability>(['text', 'long-output', 'vision', 'web-search', 'json'])
const ANTHROPIC_CAPABILITIES = new Set<AICapability>(['text', 'long-output', 'vision', 'web-search', 'json'])

export function modelDefinition(provider: AIProvider, model: string): ModelDefinition {
  const normalized = model.trim().toLowerCase()
  if (!normalized) throw new AIGatewayError('model_unsupported', 'Choose an AI model', 400)
  if (provider === 'openai' && !/^(gpt-|o[134](?:-|$))/.test(normalized)) {
    throw new AIGatewayError('model_unsupported', 'That model is not an OpenAI model', 400)
  }
  if (provider === 'anthropic' && !normalized.startsWith('claude-')) {
    throw new AIGatewayError('model_unsupported', 'That model is not an Anthropic model', 400)
  }
  return {
    provider,
    capabilities: provider === 'openai' ? OPENAI_CAPABILITIES : ANTHROPIC_CAPABILITIES,
  }
}

export function assertModelCapabilities(
  provider: AIProvider,
  model: string,
  required: AICapability[] = [],
) {
  const definition = modelDefinition(provider, model)
  const missing = required.filter(capability => !definition.capabilities.has(capability))
  if (missing.length) {
    throw new AIGatewayError(
      'model_unsupported',
      `${model} does not support: ${missing.join(', ')}`,
      400,
    )
  }
}
