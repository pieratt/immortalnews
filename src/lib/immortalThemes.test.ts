import { IMMORTAL_QUOTES } from './immortalQuotes'
import { IMMORTAL_POST_THEMES, IMMORTAL_QUOTE_THEMES } from './immortalTags'
import { IMMORTAL_THEMES, immortalThemeName, immortalThemesOf, isImmortalTheme } from './immortalThemes'

describe('themes', () => {
  it('has one entry for every passage, in step with the list', () => {
    expect(IMMORTAL_QUOTE_THEMES).toHaveLength(IMMORTAL_QUOTES.length)
  })

  it('uses only themes that exist', () => {
    const used = [...IMMORTAL_QUOTE_THEMES, ...Object.values(IMMORTAL_POST_THEMES)].flatMap(tags => tags.split(' ').filter(Boolean))
    expect(used.every(isImmortalTheme)).toBe(true)
    expect(new Set(IMMORTAL_THEMES.map(theme => theme.id)).size).toBe(IMMORTAL_THEMES.length)
  })

  it('reads the themes of a passage and of a post', () => {
    // "Death is nothing, and for that reason you must fear it."
    expect(IMMORTAL_QUOTES[61].text).toContain('Death is nothing')
    expect(immortalThemesOf('k61')).toEqual(['de'])
    expect(immortalThemesOf('k99999')).toEqual([])
    expect(immortalThemesOf(440)).toContain('de')
    expect(immortalThemesOf(99999999)).toEqual([])
    expect(immortalThemeName('de')).toBe('Death')
  })

  it('gives every theme something to show', () => {
    for (const theme of IMMORTAL_THEMES) {
      const passages = IMMORTAL_QUOTE_THEMES.filter(tags => tags.split(' ').includes(theme.id)).length
      const pictures = Object.values(IMMORTAL_POST_THEMES).filter(tags => tags.split(' ').includes(theme.id)).length
      expect(passages + pictures).toBeGreaterThan(0)
    }
  })
})
