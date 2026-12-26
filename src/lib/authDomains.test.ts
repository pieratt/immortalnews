/** @jest-environment node */

import { allowedAuthRedirect, magicLinkDeliveryUrl } from './authDomains'

describe('multi-domain authentication URLs', () => {
  it('delivers a verification link on the Sand callback host', () => {
    const source = 'https://wvrld.com/api/auth/callback/email?callbackUrl=https%3A%2F%2Fwwwishyouwerehere.com%2F&token=t'
    const delivered = magicLinkDeliveryUrl(source)
    expect(delivered.origin).toBe('https://wwwishyouwerehere.com')
    expect(delivered.pathname).toBe('/api/auth/callback/email')
    expect(delivered.searchParams.get('token')).toBe('t')
  })

  it('does not move verification links to an untrusted callback host', () => {
    const source = 'https://wwwishyouwerehere.com/api/auth/callback/email?callbackUrl=https%3A%2F%2Fevil.example%2F&token=t'
    expect(magicLinkDeliveryUrl(source).origin).toBe('https://wwwishyouwerehere.com')
  })

  it('allows known product callbacks and rejects unknown origins', () => {
    expect(allowedAuthRedirect('https://wwwishyouwerehere.com/', 'https://wvrld.com'))
      .toBe('https://wwwishyouwerehere.com/')
    expect(allowedAuthRedirect('https://sandsandsand.com/sand', 'https://wvrld.com'))
      .toBe('https://sandsandsand.com/sand')
    expect(allowedAuthRedirect('https://exploders.club/forum', 'https://wvrld.com'))
      .toBe('https://exploders.club/forum')
    expect(allowedAuthRedirect('https://fffforum.com/forum', 'https://wvrld.com'))
      .toBe('https://fffforum.com/forum')
    expect(allowedAuthRedirect('https://evil.example/', 'https://wwwishyouwerehere.com'))
      .toBe('https://wwwishyouwerehere.com')
  })
})
