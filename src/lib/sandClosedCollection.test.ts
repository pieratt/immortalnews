import {
  collectionResourceKey,
  extractCollectionUrlsFromHtml,
  extractHttpUrls,
  normalizeCollectionUrl,
  pruneSurfToVerifiedUrls,
  stripUrlsFromMetadata,
  wantsCollectionResearch,
} from './sandClosedCollection'

describe('stripUrlsFromMetadata', () => {
  it('removes http(s) and www URLs from YouTube-style descriptions', () => {
    const raw = 'Follow Venjent: Instagram https://instagram.com/venjent Bandcamp https://venjent.bandcamp.com/track/composure www.venjent.com'
    const cleaned = stripUrlsFromMetadata(raw)
    expect(cleaned).not.toMatch(/https?:\/\//i)
    expect(cleaned).not.toMatch(/www\./i)
    expect(cleaned).toContain('Follow Venjent')
    expect(cleaned).toContain('Instagram')
    expect(cleaned).toContain('Bandcamp')
  })

  it('strips bare social host paths common in YouTube bios', () => {
    const raw = 'Listen: instagram.com/venjent bandcamp.com/track/composure linktr.ee/venjent'
    const cleaned = stripUrlsFromMetadata(raw)
    expect(cleaned).not.toMatch(/instagram\.com/i)
    expect(cleaned).not.toMatch(/bandcamp\.com/i)
    expect(cleaned).not.toMatch(/linktr\.ee/i)
  })
})

describe('wantsCollectionResearch', () => {
  it('is false for ordinary playlist asks', () => {
    expect(wantsCollectionResearch('Make a player from these youtube links')).toBe(false)
  })

  it('is true when the maker asks to expand from bios / research', () => {
    expect(wantsCollectionResearch('Research related links and expand the playlist')).toBe(true)
    expect(wantsCollectionResearch('Also pull from the bio')).toBe(true)
  })
})

describe('collectionResourceKey', () => {
  it('treats youtube watch / embed / youtu.be as the same resource', () => {
    const id = 'El-bt81uL_w'
    expect(collectionResourceKey(`https://www.youtube.com/watch?v=${id}`)).toBe(`yt:${id}`)
    expect(collectionResourceKey(`https://www.youtube-nocookie.com/embed/${id}`)).toBe(`yt:${id}`)
    expect(collectionResourceKey(`https://youtu.be/${id}`)).toBe(`yt:${id}`)
  })
})

describe('pruneSurfToVerifiedUrls', () => {
  const youtube = 'https://www.youtube.com/watch?v=El-bt81uL_w'
  const bandcamp = 'https://venjent.bandcamp.com/track/composure'
  const site = 'https://venjent.com/'
  const ig = 'https://www.instagram.com/venjent'

  const html = `<!doctype html><html><body>
    <div class="player-card">
      <div class="player-mediazone" data-page="0"><a href="${youtube}">yt</a></div>
      <div class="player-mediazone" data-page="1" hidden><a href="${bandcamp}">bc</a></div>
      <div class="player-mediazone" data-page="2" hidden><a href="${site}">site</a></div>
      <div class="player-mediazone" data-page="3" hidden><a href="${ig}">ig</a></div>
      <span id="pager-text">1/4</span>
      <nav class="player-index-root">
        <div class="player-index-row selected" data-row="0" aria-current="true">
          <a class="player-index-link" href="${youtube}" data-sand-click="${youtube}">↗</a>
          <button data-sand-like="${youtube}"></button>
        </div>
        <div class="player-index-row" data-row="1">
          <a class="player-index-link" href="${bandcamp}" data-sand-click="${bandcamp}">↗</a>
        </div>
        <div class="player-index-row" data-row="2">
          <a class="player-index-link" href="${site}" data-sand-click="${site}">↗</a>
        </div>
        <div class="player-index-row" data-row="3">
          <a class="player-index-link" href="${ig}" data-sand-click="${ig}">↗</a>
        </div>
      </nav>
    </div>
  </body></html>`

  it('keeps only the verified YouTube row and media zone', () => {
    const next = pruneSurfToVerifiedUrls(html, [youtube])
    expect(next).toContain(youtube)
    expect(next).not.toContain('bandcamp.com')
    expect(next).not.toContain('venjent.com')
    expect(next).not.toContain('instagram.com')
    expect(next).toContain('1/1')
    expect(next.match(/player-index-row/g)?.length).toBe(1)
    expect(next.match(/player-mediazone/g)?.length).toBe(1)
  })

  it('matches youtube-nocookie embed srcs to a watch URL allowlist', () => {
    const embedHtml = `<!doctype html><html><body>
      <div class="player-mediazone" data-page="0">
        <iframe src="https://www.youtube-nocookie.com/embed/El-bt81uL_w"></iframe>
      </div>
      <div class="player-mediazone" data-page="1" hidden>
        <a href="${ig}">ig</a>
      </div>
      <nav class="player-index-root">
        <div class="player-index-row" data-row="0">
          <a href="https://youtu.be/El-bt81uL_w">yt</a>
        </div>
        <div class="player-index-row" data-row="1">
          <a href="${ig}">ig</a>
        </div>
      </nav>
    </body></html>`
    const next = pruneSurfToVerifiedUrls(embedHtml, [youtube])
    expect(next).toContain('youtube-nocookie.com/embed/El-bt81uL_w')
    expect(next).not.toContain('instagram.com')
    expect(next.match(/player-index-row/g)?.length).toBe(1)
  })

  it('normalizes trailing slashes when matching', () => {
    expect(normalizeCollectionUrl('https://venjent.com/')).toBe(
      normalizeCollectionUrl('https://venjent.com'),
    )
  })
})

describe('extractCollectionUrlsFromHtml', () => {
  it('reads player playlist urls in order', () => {
    const youtube = 'https://www.youtube.com/watch?v=El-bt81uL_w'
    const bandcamp = 'https://venjent.bandcamp.com/track/composure'
    const html = `<div class="player-index-row"><a href="${youtube}" data-sand-click="${youtube}"></a></div>
      <div class="player-index-row"><a href="${bandcamp}" data-sand-click="${bandcamp}"></a></div>`
    expect(extractCollectionUrlsFromHtml(html)).toEqual([youtube, bandcamp])
  })

  it('reads packed postcard urls from the json payload', () => {
    const youtube = 'https://www.youtube.com/watch?v=El-bt81uL_w'
    const spotify = 'https://open.spotify.com/track/abc'
    const html = `<button class="postcard"></button>
      <script type="application/json" id="postcard-urls">${JSON.stringify([youtube, spotify])}</script>`
    expect(extractCollectionUrlsFromHtml(html)).toEqual([youtube, spotify])
  })

  it('extractHttpUrls caps and dedupes', () => {
    expect(extractHttpUrls('see https://a.com and https://a.com and https://b.com')).toEqual([
      'https://a.com',
      'https://b.com',
    ])
  })
})
