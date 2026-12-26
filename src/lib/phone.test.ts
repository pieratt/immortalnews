import { formatPhone, normalizePhone } from './phone'

describe('normalizePhone', () => {
  it('accepts a US number with or without the country code', () => {
    expect(normalizePhone('(555) 123-4567')).toBe('+15551234567')
    expect(normalizePhone('5551234567')).toBe('+15551234567')
    expect(normalizePhone('1 555 123 4567')).toBe('+15551234567')
    expect(normalizePhone('+1 555 123 4567')).toBe('+15551234567')
  })

  it('keeps an international number that already has a plus', () => {
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958')
  })

  it('rejects blanks and short numbers', () => {
    expect(normalizePhone('')).toBeNull()
    expect(normalizePhone('555')).toBeNull()
    expect(normalizePhone('+123')).toBeNull()
  })
})

describe('formatPhone', () => {
  it('groups a US number', () => {
    expect(formatPhone('+18889875302')).toBe('+1 888 987 5302')
  })
})
