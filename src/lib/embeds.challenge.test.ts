/** @jest-environment node */

import {
  embedHtmlForUrl,
  isBotChallengeResponse,
  linkPreviewNeedsBrowser,
  normalizeLinkPreviews,
  repairUnreliableFrames,
} from './embeds'

describe('link preview challenge helpers', () => {
  it('detects Vercel / Cloudflare challenge responses', () => {
    const challenged = new Response('<title>Vercel Security Checkpoint</title>', {
      status: 429,
      headers: { 'x-vercel-mitigated': 'challenge' },
    })
    expect(isBotChallengeResponse(challenged, 'Vercel Security Checkpoint')).toBe(true)

    const ok = new Response('<html></html>', { status: 200 })
    expect(isBotChallengeResponse(ok, '<title>Hello</title>')).toBe(false)
  })

  it('marks previews without images as needing the browser', () => {
    expect(linkPreviewNeedsBrowser({ title: 'Met', image: null })).toBe(true)
    expect(linkPreviewNeedsBrowser({
      title: 'Met',
      image: 'https://images.metmuseum.org/x.jpg',
    })).toBe(false)
  })

  it('normalizes extension ingest rows', () => {
    const map = normalizeLinkPreviews([{
      sourceUrl: 'https://www.metmuseum.org/art/collection/search/1',
      title: 'Wheat Field',
      image: 'https://images.metmuseum.org/x.jpg',
    }])
    expect(map.get('https://www.metmuseum.org/art/collection/search/1')?.title).toBe('Wheat Field')
  })

  it('resolves X status URLs to preview cards, not provider iframes', async () => {
    const html = await embedHtmlForUrl('https://x.com/Jackyhuang/status/2072044972581486658')
    expect(html).toBeTruthy()
    expect(html).not.toMatch(/platform\.twitter\.com|iframely\.net\/api\/iframe/i)
    expect(html).toMatch(/<a\b|<img\b/i)
  })

  it('repairs shortener iframes into preview cards', async () => {
    const source = '<div><iframe src="https://t.co/u93AyJWsVX"></iframe></div>'
    const repaired = await repairUnreliableFrames(source)
    expect(repaired).not.toContain('<iframe')
    expect(repaired).toMatch(/<a\b|<img\b/i)
  })
})
