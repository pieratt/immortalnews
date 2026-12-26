import {
  rewriteWvrldHouseProfile,
  shouldRewriteToWvrldApp,
  stripWvrldPrefix,
  wvrldAuthorPath,
  wvrldHomePath,
  wvrldProfilePath,
  wvrldAllPath,
  wvrldUsersPath,
  wvrldAboutPath,
  wvrldPrivacyPath,
  wvrldTermsPath,
  wvrldSmsPath,
  wvrldQueuePath,
  wvrldQuotePath,
} from './wvrldRoutes'

describe('wvrldRoutes', () => {
  it('builds unprefixed public paths', () => {
    expect(wvrldHomePath()).toBe('/')
    expect(wvrldProfilePath('pieratt')).toBe('/pieratt')
    expect(wvrldQuotePath(12)).toBe('/quote/12')
    expect(wvrldQueuePath()).toBe('/queue')
    expect(wvrldAllPath()).toBe('/latest')
    expect(wvrldUsersPath()).toBe('/users')
    expect(wvrldAboutPath()).toBe('/about')
    expect(wvrldPrivacyPath()).toBe('/privacy')
    expect(wvrldTermsPath()).toBe('/terms')
    expect(wvrldSmsPath()).toBe('/sms')
    expect(wvrldAuthorPath('emerson')).toBe('/source/emerson')
  })

  it('strips leftover /oldetech and /wvrld prefixes', () => {
    expect(stripWvrldPrefix('/oldetech')).toBe('/')
    expect(stripWvrldPrefix('/oldetech/pieratt')).toBe('/pieratt')
    expect(stripWvrldPrefix('/oldetech/api/quotes')).toBe('/api/quotes')
    expect(stripWvrldPrefix('/wvrld/quote/12')).toBe('/quote/12')
  })

  it('rewrites public /wvrld to the house profile, not home', () => {
    expect(rewriteWvrldHouseProfile('/wvrld')).toBe('/wvrld/wvrld')
    expect(rewriteWvrldHouseProfile('/wvrld/')).toBe('/wvrld/wvrld')
    expect(rewriteWvrldHouseProfile('/wvrld/quote/12')).toBe(null)
    expect(shouldRewriteToWvrldApp('/wvrld')).toBe(false)
    expect(shouldRewriteToWvrldApp('/')).toBe(true)
  })

  it('rewrites the home, library, quote, source, and handles', () => {
    expect(shouldRewriteToWvrldApp('/')).toBe(true)
    expect(shouldRewriteToWvrldApp('/library')).toBe(true)
    expect(shouldRewriteToWvrldApp('/quote/12')).toBe(true)
    expect(shouldRewriteToWvrldApp('/source/emerson/nature')).toBe(true)
    expect(shouldRewriteToWvrldApp('/queue')).toBe(true)
    expect(shouldRewriteToWvrldApp('/all')).toBe(true)
    expect(shouldRewriteToWvrldApp('/latest')).toBe(true)
    expect(shouldRewriteToWvrldApp('/users')).toBe(true)
    expect(shouldRewriteToWvrldApp('/about')).toBe(true)
    expect(shouldRewriteToWvrldApp('/privacy')).toBe(true)
    expect(shouldRewriteToWvrldApp('/terms')).toBe(true)
    expect(shouldRewriteToWvrldApp('/sms')).toBe(true)
    expect(shouldRewriteToWvrldApp('/binary')).toBe(true)
    expect(shouldRewriteToWvrldApp('/binary/text')).toBe(true)
    expect(shouldRewriteToWvrldApp('/binary/image')).toBe(true)
    expect(shouldRewriteToWvrldApp('/binary/image/12')).toBe(true)
    expect(shouldRewriteToWvrldApp('/pieratt')).toBe(true)
    expect(shouldRewriteToWvrldApp('/forum')).toBe(false)
    expect(shouldRewriteToWvrldApp('/wwwishyouwerehere')).toBe(false)
    expect(shouldRewriteToWvrldApp('/api/quotes')).toBe(false)
    expect(shouldRewriteToWvrldApp('/login')).toBe(false)
    expect(shouldRewriteToWvrldApp('/pieratt/chat-1')).toBe(false)
  })
})
