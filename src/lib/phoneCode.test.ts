import { phoneCodeInText } from './phoneCode'

describe('phoneCodeInText', () => {
  it('reads a code texted on its own or beside a link', () => {
    expect(phoneCodeInText('482913')).toBe('482913')
    expect(phoneCodeInText('482913 https://example.com/a')).toBe('482913')
  })

  it('ignores digits buried in a url', () => {
    expect(phoneCodeInText('https://example.com/482913')).toBeNull()
    expect(phoneCodeInText('hello')).toBeNull()
  })
})
