/** @jest-environment node */

import {
  isDeckUrl,
  parseSpotifyResource,
  parseYouTubeId,
  renderSandDeck,
  resolveDeckPayload,
} from './sandDeck'

describe('sandDeck parsers', () => {
  it('reads Spotify playlist / track / intl paths', () => {
    expect(parseSpotifyResource('https://open.spotify.com/playlist/7mEIJFGHvv9hpyFp2POY16'))
      .toEqual({ type: 'playlist', id: '7mEIJFGHvv9hpyFp2POY16' })
    expect(parseSpotifyResource('https://open.spotify.com/track/abc123'))
      .toEqual({ type: 'track', id: 'abc123' })
    expect(parseSpotifyResource('https://open.spotify.com/intl-de/album/xyz789'))
      .toEqual({ type: 'album', id: 'xyz789' })
    expect(parseSpotifyResource('https://www.youtube.com/watch?v=El-bt81uL_w')).toBeNull()
  })

  it('reads YouTube watch / short / youtu.be ids', () => {
    expect(parseYouTubeId('https://www.youtube.com/watch?v=El-bt81uL_w')).toBe('El-bt81uL_w')
    expect(parseYouTubeId('https://youtu.be/El-bt81uL_w')).toBe('El-bt81uL_w')
    expect(parseYouTubeId('https://www.youtube.com/shorts/abcdef')).toBe('abcdef')
    expect(parseYouTubeId('https://open.spotify.com/track/abc')).toBeNull()
  })

  it('flags only Spotify and YouTube as deck URLs', () => {
    expect(isDeckUrl('https://open.spotify.com/playlist/7mEIJFGHvv9hpyFp2POY16')).toBe(true)
    expect(isDeckUrl('https://www.youtube.com/watch?v=El-bt81uL_w')).toBe(true)
    expect(isDeckUrl('https://soundcloud.com/someone/track')).toBe(false)
  })
})

describe('sandDeck render', () => {
  it('emits skinnable chrome and a static engine iframe', () => {
    const html = renderSandDeck({
      kind: 'spotify',
      type: 'playlist',
      sourceUrl: 'https://open.spotify.com/playlist/7mEIJFGHvv9hpyFp2POY16',
      title: 'Syzygy',
      artist: 'pieratt',
      image: 'https://example.com/cover.jpg',
      tracks: [{
        url: 'https://open.spotify.com/track/aaa',
        embedUrl: 'https://open.spotify.com/embed/track/aaa?theme=0',
        title: 'Above Ground',
        artist: 'Stacks',
        image: 'https://example.com/cover.jpg',
      }],
    })
    expect(html).toContain('wvrld-deck')
    expect(html).toContain('--deck-lcd')
    expect(html).toContain('Above Ground')
    expect(html).toContain('https://open.spotify.com/embed/track/aaa?theme=0')
    expect(html).toContain('data-deck-play')
    expect(html).not.toMatch(/createElement\(['"]iframe['"]\)/)
  })

  it('falls back to a single playlist engine when tracks cannot be expanded', async () => {
    const payload = await resolveDeckPayload(
      'https://open.spotify.com/playlist/7mEIJFGHvv9hpyFp2POY16',
      { title: 'Syzygy', image: 'https://example.com/cover.jpg' },
    )
    expect(payload?.kind).toBe('spotify')
    expect(payload?.tracks).toHaveLength(1)
    expect(payload?.tracks[0].embedUrl).toContain('/embed/playlist/7mEIJFGHvv9hpyFp2POY16')
  })
})
