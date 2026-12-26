/** @jest-environment node */

import {
  extractPostcardThemeFromIntent,
  normalizePostcardTheme,
  postcardThemeIntentLines,
  postcardThemeIsEmpty,
  postcardThemeVarsCss,
  readablePostcardInk,
  sanitizePostcardColor,
} from './postcardTheme'

describe('sanitizePostcardColor', () => {
  it('accepts hex only and lowercases it', () => {
    expect(sanitizePostcardColor('#FFD166')).toBe('#ffd166')
    expect(sanitizePostcardColor('#abc')).toBe('#abc')
    expect(sanitizePostcardColor('#aabbccdd')).toBe('#aabbccdd')
    expect(sanitizePostcardColor(' red ')).toBe('')
    expect(sanitizePostcardColor('url(javascript:alert(1))')).toBe('')
    expect(sanitizePostcardColor('#12345')).toBe('')
    expect(sanitizePostcardColor('')).toBe('')
  })
})

describe('readablePostcardInk', () => {
  it('flips the pill ink by fill luminance', () => {
    expect(readablePostcardInk('#f6f1e8')).toBe('#1a1612')
    expect(readablePostcardInk('#ffffff')).toBe('#1a1612')
    expect(readablePostcardInk('#1a1612')).toBe('#f6f1e8')
    expect(readablePostcardInk('#e63946')).toBe('#f6f1e8')
    expect(readablePostcardInk('#ffd166')).toBe('#1a1612')
  })
})

describe('theme intent round-trip', () => {
  it('serializes only the controls the maker set', () => {
    expect(postcardThemeIntentLines(normalizePostcardTheme({
      textColor: '#111111',
      cardColor: '#fefae0',
    }))).toEqual([
      'textColor: #111111',
      'cardColor: #fefae0',
    ])
    expect(postcardThemeIntentLines(normalizePostcardTheme(null))).toEqual([])
  })

  it('reads labeled lines back out of maker intent', () => {
    const intent = [
      'title: Summer mix',
      'textColor: #111111',
      'cardColor: #FAF3E0',
      'buttonColor: #e63946',
      'https://a.com',
    ].join('\n')
    expect(extractPostcardThemeFromIntent(intent)).toEqual({
      textColor: '#111111',
      titleColor: '',
      cardColor: '#faf3e0',
      buttonColor: '#e63946',
    })
    expect(postcardThemeIsEmpty(extractPostcardThemeFromIntent('title: Hi\nhttps://a.com'))).toBe(true)
  })

  it('ignores legacy pageBackground lines — the page is never maker-colored', () => {
    const theme = extractPostcardThemeFromIntent(
      'pageBackground: #fefae0 #d4a373\ncardColor: #1a1612',
    )
    expect(theme.cardColor).toBe('#1a1612')
    expect(theme).not.toHaveProperty('pageColors')
  })
})

describe('postcardThemeVarsCss', () => {
  it('emits defaults when nothing is set', () => {
    expect(postcardThemeVarsCss(normalizePostcardTheme(null)))
      .toBe('--pc-ink: #f6f1e8; --pc-title: #f6f1e8; --pc-card: #1a1612; --pc-button: #f6f1e8; --pc-button-ink: #1a1612;')
  })

  it('derives the button ink from the button fill', () => {
    const css = postcardThemeVarsCss(normalizePostcardTheme({ buttonColor: '#e63946' }))
    expect(css).toContain('--pc-button: #e63946;')
    expect(css).toContain('--pc-button-ink: #f6f1e8;')
  })

  it('headline ink follows the text ink unless set on its own', () => {
    expect(postcardThemeVarsCss(normalizePostcardTheme({ textColor: '#112233' })))
      .toContain('--pc-title: #112233;')
    expect(postcardThemeVarsCss(normalizePostcardTheme({
      textColor: '#112233',
      titleColor: '#e63946',
    }))).toContain('--pc-title: #e63946;')
  })
})

describe('titleColor intent line', () => {
  it('round-trips through serialize + extract', () => {
    const lines = postcardThemeIntentLines(normalizePostcardTheme({ titleColor: '#ffd166' }))
    expect(lines).toEqual(['titleColor: #ffd166'])
    expect(extractPostcardThemeFromIntent(lines.join('\n')).titleColor).toBe('#ffd166')
  })
})
