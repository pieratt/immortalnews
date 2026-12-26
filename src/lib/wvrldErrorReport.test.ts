import { attachAttemptToErrorReport, formatWvrldErrorReport } from './wvrldErrorReport'

describe('formatWvrldErrorReport', () => {
  it('includes status, codes, and ids without prompts', () => {
    const report = formatWvrldErrorReport({
      kind: 'composer',
      status: 'The AI request timed out.',
      errorCode: 'timeout',
      title: 'Big Button Sound',
      artifactId: 'art_1',
      attemptId: 'att_1',
      href: 'https://wvrld.com/pieratt/big-button',
      provider: 'openai',
      model: 'gpt-5.4',
    })
    expect(report).toContain('kind: composer')
    expect(report).toContain('status: The AI request timed out.')
    expect(report).toContain('code: timeout')
    expect(report).toContain('model: gpt-5.4')
    expect(report).toContain('attempt: att_1')
    expect(report).not.toMatch(/prompt:/i)
  })

  it('does not inherit a leftover OpenAI generate attempt onto a FAL image job', () => {
    const report = attachAttemptToErrorReport(
      {
        status: 'FAL.AI image generation timed out. Try again.',
        provider: 'fal',
        model: 'fal-ai/nano-banana-2',
        artifactId: 'art_1',
      },
      {
        id: 'att_old',
        provider: 'openai',
        model: 'gpt-4.1',
      },
    )
    expect(report.provider).toBe('fal')
    expect(report.model).toBe('fal-ai/nano-banana-2')
    expect(report.attemptId).toBeUndefined()
  })
})
