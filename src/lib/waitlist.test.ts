import {
  normalizeWaitlistEmail,
  normalizeWaitlistName,
  normalizeWaitlistWebsite,
  normalizeWaitlistXHandle,
} from './waitlist'

describe('waitlist normalize', () => {
  it('requires a real name and email', () => {
    expect(normalizeWaitlistName('  Ada  ')).toBe('Ada')
    expect(normalizeWaitlistName('')).toBeNull()
    expect(normalizeWaitlistEmail('Ada@Site.COM')).toBe('ada@site.com')
    expect(normalizeWaitlistEmail('nope')).toBeNull()
  })

  it('accepts @handles and x.com URLs', () => {
    expect(normalizeWaitlistXHandle('@pieratt')).toBe('pieratt')
    expect(normalizeWaitlistXHandle('https://x.com/pieratt')).toBe('pieratt')
    expect(normalizeWaitlistXHandle('https://twitter.com/pieratt')).toBe('pieratt')
    expect(normalizeWaitlistXHandle('')).toBeNull()
    expect(normalizeWaitlistXHandle('!!!')).toBeNull()
    expect(normalizeWaitlistXHandle('thishandleiswaytoolong')).toBeNull()
  })

  it('adds https and rejects junk sites', () => {
    expect(normalizeWaitlistWebsite('pieratt.com')).toBe('https://pieratt.com/')
    expect(normalizeWaitlistWebsite('https://pieratt.com/about')).toBe('https://pieratt.com/about')
    expect(normalizeWaitlistWebsite('')).toBeNull()
    expect(normalizeWaitlistWebsite('nope')).toBeNull()
  })
})
