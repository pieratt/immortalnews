import { immortalMadeAt, immortalPageMade } from './immortalMade'

describe('when a thing was made', () => {
  it('is in the address of a post on X or Instagram', () => {
    expect(immortalMadeAt('https://x.com/qiaochuyuan/status/2137633539940331562?s=20')).toMatch(/^2026-12-28T19:35/)
    expect(immortalMadeAt('https://www.instagram.com/p/DhgPGzgoPWB/?img_index=1')).toMatch(/^2026-12-28T19:18/)
    // A reel, under someone's name.
    expect(immortalMadeAt('https://www.instagram.com/someone/reel/DhgPGzgoPWB/')).toMatch(/^2026-12-28T19:18/)
  })

  it('is not made up where the address does not say', () => {
    expect([
      null, '', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://x.com/pieratt', 'https://x.com/a/status/20',
      'https://www.instagram.com/p/abc/', 'https://pieratt.com/2026/12/28',
    ].map(immortalMadeAt)).toEqual([null, null, null, null, null, null, null])
  })

  it('is what a page says of itself', () => {
    expect(immortalPageMade('<meta property="article:published_time" content="2026-12-28T09:00:00-05:00">')).toBe('2026-12-28T14:00:00.000Z')
    expect(immortalPageMade('<meta itemprop="datePublished" content="2009-10-24T23:57:33-07:00">')).toBe('2009-10-25T06:57:33.000Z')
    expect(immortalPageMade('<script>{"@type":"Article","datePublished": "2026-12-28"}</script>')).toBe('2026-12-28')
    expect(immortalPageMade('"datePublished":"2026-12-28T23:30:00"')).toBe('2026-12-28')
    expect([immortalPageMade('<p>December 28</p>'), immortalPageMade('"datePublished":"soon"')]).toEqual([null, null])
  })
})
