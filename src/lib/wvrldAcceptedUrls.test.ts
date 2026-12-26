import { wvrldDeskKindFromUrl, isWvrldDeskUrl, readWvrldAddUrl } from './wvrldAcceptedUrls'

const SAMPLES: Array<[string, ReturnType<typeof wvrldDeskKindFromUrl>]> = [
  ['https://www.youtube.com/watch?v=abc123', 'video'],
  ['https://youtu.be/abc123', 'video'],
  ['https://m.youtube.com/watch?v=abc123', 'video'],
  ['https://www.youtube.com/shorts/abc123', 'video'],
  ['https://x.com/jack/status/20', 'tweets'],
  ['https://twitter.com/jack/status/20', 'tweets'],
  ['https://www.instagram.com/p/abc/', 'instagram'],
  ['https://www.instagram.com/reel/abc123xyz/', 'instagram'],
  ['https://open.spotify.com/track/abc', 'music'],
  ['https://www.amazon.com/dp/B00TEST', 'amazon'],
  ['https://vvorldwide.com/#swu-fm', 'radio'],
  ['https://vvorldwide.com/', 'radio'],
  ['https://amzn.to/abc', 'amazon'],
  ['https://music.youtube.com/watch?v=abc', null],
  ['https://vimeo.com/123', null],
  ['https://en.wikipedia.org/wiki/Folder', null],
  ['https://chatgpt.com/share/abc', null],
  ['https://wvrld.com/quote/12', null],
  ['https://mail.google.com/', null],
]

describe('wvrld desk URLs', () => {
  it.each(SAMPLES)('%s → %s', (url, kind) => {
    expect(wvrldDeskKindFromUrl(url)).toBe(kind)
    expect(isWvrldDeskUrl(url)).toBe(kind != null)
  })

  it('reads a safe ?add= desk URL and ignores the rest', () => {
    expect(readWvrldAddUrl('?add=https://youtu.be/abc123')).toBe('https://youtu.be/abc123')
    expect(readWvrldAddUrl('?kind=video&add=https://open.spotify.com/track/x')).toBe(
      'https://open.spotify.com/track/x',
    )
    expect(readWvrldAddUrl('?add=https://en.wikipedia.org/wiki/X')).toBeNull()
    expect(readWvrldAddUrl('?add=javascript:alert(1)')).toBeNull()
    expect(readWvrldAddUrl('')).toBeNull()
  })
})
