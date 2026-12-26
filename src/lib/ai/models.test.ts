/** @jest-environment node */

import { assertModelCapabilities } from './models'
import { AIGatewayError } from './types'

describe('AI model capability validation', () => {
  it('accepts known provider model families', () => {
    expect(() => assertModelCapabilities('openai', 'gpt-4.1-mini', ['vision', 'web-search'])).not.toThrow()
    expect(() => assertModelCapabilities('anthropic', 'claude-sonnet-4-6', ['long-output'])).not.toThrow()
  })

  it('rejects a model assigned to the wrong provider before a provider call', () => {
    expect(() => assertModelCapabilities('openai', 'claude-sonnet-4-6', ['text']))
      .toThrow(expect.objectContaining<Partial<AIGatewayError>>({ code: 'model_unsupported' }))
  })
})
