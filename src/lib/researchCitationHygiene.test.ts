import {
  isResearchScraperUrl,
  rewriteScraperTweetUrl,
  scrubResearchScraperLinks,
} from './researchCitationHygiene'

describe('researchCitationHygiene', () => {
  it('detects TwStalker / Nitter hosts', () => {
    expect(isResearchScraperUrl('https://twstalker.com/eigenrobot/status/1')).toBe(true)
    expect(isResearchScraperUrl('https://nitter.net/eigenrobot/status/1')).toBe(true)
    expect(isResearchScraperUrl('https://x.com/eigenrobot/status/1')).toBe(false)
  })

  it('rewrites scraper status paths to x.com', () => {
    expect(rewriteScraperTweetUrl('https://twstalker.com/eigenrobot/status/123'))
      .toBe('https://x.com/eigenrobot/status/123')
    expect(rewriteScraperTweetUrl('https://fxtwitter.com/jack/status/99'))
      .toBe('https://x.com/jack/status/99')
  })

  it('scrubs HTML: rewrite when possible, unwrap otherwise', () => {
    const html = [
      '<a href="https://twstalker.com/eigenrobot/status/42">quote</a>',
      '<a href="https://twstalker.com/eigenrobot">profile dump</a>',
      '<a href="https://x.com/eigenrobot/status/42">ok</a>',
    ].join(' ')
    const out = scrubResearchScraperLinks(html)
    expect(out).toContain('href="https://x.com/eigenrobot/status/42"')
    expect(out).toContain('>ok</a>')
    expect(out).toContain('profile dump')
    expect(out).not.toContain('twstalker.com')
  })
})
