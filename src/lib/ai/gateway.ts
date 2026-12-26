import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'
import { resolveCuratedModelId } from './curatedModels'
import { resolveAICredential } from './credentials'
import { assertModelCapabilities } from './models'
import {
  AIGatewayError,
  type AIGenerateRequest,
  type AIGenerateResult,
  type AIMessage,
} from './types'

function providerErrorDetail(error: unknown): { status: number; code: string; message: string } {
  const err = error as {
    status?: number
    code?: string
    message?: string
    error?: { message?: string; code?: string; type?: string }
  }
  const nested = err?.error
  return {
    status: Number(err?.status || 0),
    code: String(nested?.code || err?.code || '').toLowerCase(),
    message: String(nested?.message || err?.message || '').trim(),
  }
}

function classifyProviderError(error: unknown): AIGatewayError {
  if (error instanceof AIGatewayError) return error
  const { status, code: rawCode, message: detail } = providerErrorDetail(error)
  const message = detail.toLowerCase()
  if (status === 401 || status === 403 || /invalid.*key|authentication|incorrect api key/.test(message)) {
    return new AIGatewayError('credential_invalid', 'Your API key was rejected. Replace it in Settings.', 401)
  }
  if (/credit|balance|quota|billing|insufficient_quota/.test(`${rawCode} ${message}`)) {
    return new AIGatewayError('insufficient_balance', 'Your provider account needs credits or billing enabled.', 402)
  }
  if (status === 429) return new AIGatewayError('rate_limited', 'The provider is busy. Try again shortly.', 429, true)
  if (status >= 500) return new AIGatewayError('provider_unavailable', 'The AI provider is temporarily unavailable.', 502, true)
  if (/abort|timeout|timed out|ecconnreset|fetch failed|network/.test(`${rawCode} ${message}`)) {
    // A full timeout has already consumed the request's entire budget; an
    // automatic second attempt would double cost and overrun the route.
    return new AIGatewayError('timeout', 'The AI request timed out.', 504)
  }
  if (
    status === 400
    && /max_tokens|max_completion_tokens/.test(message)
  ) {
    return new AIGatewayError(
      'model_unsupported',
      'This model needs a newer OpenAI request shape. Try Mini (gpt-4.1-mini) in Settings → API, or Try again.',
      400,
    )
  }
  if (
    status === 400
    && /unsupported|not supported|unknown parameter|invalid.*parameter/.test(`${rawCode} ${message}`)
  ) {
    return new AIGatewayError(
      'model_unsupported',
      detail
        ? `This model rejected the request: ${detail.slice(0, 160)}`
        : 'This model is not compatible with the requested generation mode.',
      400,
    )
  }
  if (
    status === 404
    || /model.*(?:not found|does not exist|access)|not.*access.*model|does not have access/.test(`${rawCode} ${message}`)
  ) {
    return new AIGatewayError(
      'model_unsupported',
      'This model is not available for generation with this API key. Pick Mini or Sonnet in Settings → API.',
      400,
    )
  }
  // Surface the provider's own wording — the opaque fallback hid real fixes
  // (wrong model id, org limits, JSON mode, etc.).
  const clipped = detail.replace(/\s+/g, ' ').slice(0, 180)
  return new AIGatewayError(
    'provider_unavailable',
    clipped
      ? `The AI provider could not complete the request: ${clipped}`
      : 'The AI provider could not complete the request.',
    status >= 400 && status < 600 ? status : 502,
  )
}

function requestSignal(request: AIGenerateRequest) {
  const timeout = AbortSignal.timeout(
    Math.max(1_000, Math.min(request.timeoutMs || 45_000, 300_000)),
  )
  return request.signal ? AbortSignal.any([timeout, request.signal]) : timeout
}

function openAIChatMessages(messages: AIMessage[]): OpenAI.Chat.Completions.ChatCompletionMessageParam[] {
  return messages.map(message => {
    if (message.role === 'user' && message.imageUrls?.length) {
      return {
        role: 'user',
        content: [
          { type: 'text', text: message.content },
          ...message.imageUrls.map(url => ({ type: 'image_url' as const, image_url: { url } })),
        ],
      }
    }
    return { role: message.role, content: message.content }
  })
}

function isModernOpenAIModel(model: string) {
  return /^(?:gpt-5|o[134](?:-|$))/i.test(model)
}

function openAIResponsesInput(messages: AIMessage[]) {
  return messages.map(message => ({
    role: message.role === 'assistant' ? 'assistant' as const : 'user' as const,
    content: [
      { type: 'input_text' as const, text: message.content },
      ...(message.imageUrls || []).map(imageUrl => ({
        type: 'input_image' as const,
        image_url: imageUrl,
        detail: 'auto' as const,
      })),
    ],
  }))
}

function openAIResponsesText(response: Awaited<ReturnType<OpenAI['responses']['create']>>) {
  if ('output_text' in response && typeof response.output_text === 'string' && response.output_text.trim()) {
    return response.output_text
  }
  if (!('output' in response) || !Array.isArray(response.output)) return ''
  const chunks: string[] = []
  for (const item of response.output) {
    if (item.type !== 'message') continue
    for (const content of item.content || []) {
      if (content.type === 'output_text' && content.text) chunks.push(content.text)
    }
  }
  return chunks.join('\n')
}

async function callOpenAI(request: AIGenerateRequest, apiKey: string) {
  const client = new OpenAI({ apiKey })
  const system = request.messages.filter(message => message.role === 'system').map(message => message.content).join('\n\n')
  const nonSystem = request.messages.filter(message => message.role !== 'system')
  const modernOpenAI = isModernOpenAIModel(request.model)
  const tokenBudget = Math.max(16, request.maxOutputTokens || 4_096)
  // Web search (and non-JSON gpt-5 / o-series) use the Responses API.
  // JSON planning calls stay on chat.completions with max_completion_tokens.
  const useResponsesAPI = request.capabilities?.includes('web-search')
    || (modernOpenAI && request.responseFormat !== 'json')
  if (useResponsesAPI) {
    // Always send structured messages — a concatenated string collapses a
    // huge CURRENT DOCUMENT + REQUEST into one blob and Sol often replies
    // with a short prose note instead of a full HTML page.
    const response = await client.responses.create({
      model: request.model,
      instructions: system || undefined,
      input: openAIResponsesInput(nonSystem),
      ...(request.capabilities?.includes('web-search')
        ? {
            tools: [{ type: 'web_search_preview' as const }],
            ...(request.forceWebSearch
              ? { tool_choice: { type: 'web_search_preview' as const } }
              : {}),
          }
        : {}),
      max_output_tokens: tokenBudget,
    }, { signal: requestSignal(request) })
    const citations = new Map<string, string>()
    if ('output' in response && Array.isArray(response.output)) {
      for (const item of response.output) {
        if (item.type !== 'message') continue
        for (const content of item.content || []) {
          if (content.type !== 'output_text') continue
          for (const annotation of content.annotations || []) {
            if (annotation.type === 'url_citation') citations.set(annotation.url, annotation.title || annotation.url)
          }
        }
      }
    }
    const text = openAIResponsesText(response)
    const incomplete = 'status' in response && response.status === 'incomplete'
    const incompleteReason = incomplete && 'incomplete_details' in response
      ? String(response.incomplete_details?.reason || 'incomplete')
      : ''
    if (!text.trim() && incomplete) {
      throw new AIGatewayError(
        'invalid_response',
        incompleteReason === 'max_output_tokens'
          ? 'Sol ran out of output budget before writing the page (search/reasoning used the tokens). Try Fable, or Try again.'
          : `Sol returned an incomplete response (${incompleteReason || 'unknown'}). Try Fable, or Try again.`,
        502,
        true,
      )
    }
    return { text, citations: [...citations].map(([url, title]) => ({ url, title })) }
  }

  // Newer OpenAI models (gpt-5 family, o-series) reject the legacy
  // `max_tokens` parameter on chat completions and require
  // `max_completion_tokens` — sending the old one fails the whole call
  // with a 400 "unsupported parameter".
  const completion = await client.chat.completions.create({
    model: request.model,
    messages: openAIChatMessages(request.messages),
    ...(modernOpenAI
      ? { max_completion_tokens: tokenBudget }
      : { max_tokens: tokenBudget }),
    ...(request.responseFormat === 'json' ? { response_format: { type: 'json_object' as const } } : {}),
  }, { signal: requestSignal(request) })
  return { text: completion.choices[0]?.message?.content || '', citations: [] }
}

async function callAnthropic(request: AIGenerateRequest, apiKey: string) {
  const client = new Anthropic({ apiKey })
  const system = request.messages.filter(message => message.role === 'system').map(message => message.content).join('\n\n')
  const messages = request.messages.filter(message => message.role !== 'system').map(message => ({
    role: message.role === 'assistant' ? 'assistant' as const : 'user' as const,
    content: message.imageUrls?.length
      ? [
          { type: 'text' as const, text: message.content },
          ...message.imageUrls.map(url => ({ type: 'image' as const, source: { type: 'url' as const, url } })),
        ]
      : message.content,
  }))
  const payload = {
    model: request.model,
    max_tokens: request.maxOutputTokens || 8_192,
    system,
    messages,
    ...(request.capabilities?.includes('web-search')
      ? {
          tools: [{
            type: 'web_search_20250305' as const,
            name: 'web_search' as const,
            max_uses: request.webSearchMaxUses || 8,
            ...(request.webSearchBlockedDomains?.length
              ? { blocked_domains: request.webSearchBlockedDomains }
              : {}),
          }],
        }
      : {}),
  }
  const completion = request.streamLongOutput
    ? await client.messages.stream(payload, { signal: requestSignal(request) }).finalMessage()
    : await client.messages.create(payload, { signal: requestSignal(request) })
  return {
    text: completion.content.filter(block => block.type === 'text').map(block => block.text).join('\n'),
    citations: [],
  }
}

export async function generateAI(request: AIGenerateRequest): Promise<AIGenerateResult> {
  // Rewrite retired menu ids (claude-fable-5, gpt-5.6-sol) to live API models.
  const model = resolveCuratedModelId(request.model)
  const resolved = { ...request, model }
  assertModelCapabilities(resolved.provider, resolved.model, resolved.capabilities)
  const apiKey = await resolveAICredential({ provider: resolved.provider, ...resolved.credential })
  const started = Date.now()
  let lastError: AIGatewayError | null = null

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (resolved.signal?.aborted) {
        throw new AIGatewayError('timeout', 'The AI request was stopped.', 499)
      }
      const result = resolved.provider === 'openai'
        ? await callOpenAI(resolved, apiKey)
        : await callAnthropic(resolved, apiKey)
      if (!result.text.trim()) {
        throw new AIGatewayError(
          'invalid_response',
          'The provider returned an empty response. Try Mini or Sonnet in Settings → API.',
          502,
        )
      }
      return {
        ...result,
        text: result.text.trim(),
        provider: resolved.provider,
        model: resolved.model,
        durationMs: Date.now() - started,
      }
    } catch (error) {
      lastError = classifyProviderError(error)
      if (resolved.signal?.aborted) break
      if (!lastError.retryable || attempt === 1) break
      await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)))
    }
  }
  throw lastError || new AIGatewayError('provider_unavailable', 'The provider request failed.', 502)
}
