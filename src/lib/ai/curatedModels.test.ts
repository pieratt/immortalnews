import {
  CURATED_MODELS,
  defaultCuratedModel,
  FLAGSHIP_TYPES,
} from './curatedModels'

describe('defaultCuratedModel', () => {
  const both: Array<'openai' | 'anthropic'> = ['openai', 'anthropic']

  it('defaults Surf to Sol (flagship)', () => {
    expect(defaultCuratedModel('page', both).id).toBe('gpt-4.1')
    expect(defaultCuratedModel('page', both).tier).toBe('flagship')
  })

  it('defaults Primer (research) to Fable (flagship)', () => {
    expect(defaultCuratedModel('research', both).id).toBe('claude-opus-4-6')
    expect(defaultCuratedModel('research', both).tier).toBe('flagship')
    expect(FLAGSHIP_TYPES.has('research')).toBe(true)
  })

  it('defaults Moodboard and Sandbox to flagship, not Mini', () => {
    expect(defaultCuratedModel('gallery', both).tier).toBe('flagship')
    expect(defaultCuratedModel('blank', both).tier).toBe('flagship')
    expect(defaultCuratedModel('gallery', both).id).not.toBe('gpt-4.1-mini')
  })

  it('reserves Mini for plain chat only', () => {
    expect(defaultCuratedModel('text', both).id).toBe('gpt-4.1-mini')
  })

  it('keeps Sol/Fable as the only flagship ids', () => {
    const flagships = CURATED_MODELS.filter(item => item.tier === 'flagship').map(item => item.id)
    expect(flagships).toEqual(['claude-opus-4-6', 'gpt-4.1'])
  })
})
