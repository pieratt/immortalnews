/** @jest-environment node */

import {
  buildPostcardCardHtml,
  buildPostcardHtml,
  clearLeakedPostcardInstructionDescription,
  displayHostLabel,
  displayPostcardUrl,
  extractPostcardCoverFromHtml,
  formatTldSummary,
  postcardDetailLabel,
  postcardKenBurnsSeconds,
  postcardOpenFaviconDomains,
  replaceCoverImageInHtml,
  replacePostcardVisibleTitle,
  summarizePostcardTlds,
  wantsPostcardKenBurns,
} from './postcardDocument'

describe('displayPostcardUrl', () => {
  it('hides the scheme and www from the visible raw url', () => {
    expect(displayPostcardUrl('https://www.youtube.com/watch?v=1')).toBe('youtube.com/watch?v=1')
    expect(displayPostcardUrl('http://example.com/path')).toBe('example.com/path')
  })
})

describe('postcard TLD summary', () => {
  it('collapses youtube and spotify aliases', () => {
    expect(displayHostLabel('https://youtu.be/abc')).toBe('youtube.com')
    expect(displayHostLabel('https://www.youtube.com/watch?v=1')).toBe('youtube.com')
    expect(displayHostLabel('https://open.spotify.com/track/1')).toBe('spotify')
    expect(displayHostLabel('venjent.bandcamp.com')).toBe('bandcamp.com')
  })

  it('counts hosts and rolls a long tail into misc', () => {
    const items = summarizePostcardTlds([
      'https://www.youtube.com/watch?v=1',
      'https://youtu.be/2',
      'https://www.youtube.com/watch?v=3',
      'https://open.spotify.com/track/a',
      'https://open.spotify.com/album/b',
      'https://example.com/1',
      'https://other.com/2',
      'https://third.com/3',
      'https://fourth.com/4',
      'https://fifth.com/5',
    ])
    expect(formatTldSummary(items)).toBe('youtube.com (3)  spotify (2)  misc (5)')
  })

  it('ranks Open-button favicons by host count, max four', () => {
    expect(postcardOpenFaviconDomains([
      'https://www.youtube.com/watch?v=1',
      'https://youtu.be/2',
      'https://youtu.be/3',
      'https://open.spotify.com/track/a',
      'https://open.spotify.com/album/b',
      'https://example.com/1',
      'https://other.com/2',
      'https://third.com/3',
    ])).toEqual(['youtube.com', 'spotify.com', 'example.com', 'other.com'])
  })

  it('keeps a short host list without misc', () => {
    expect(summarizePostcardTlds([
      'https://www.youtube.com/watch?v=1',
      'https://open.spotify.com/track/a',
    ])).toEqual([
      { label: 'spotify', count: 1, domain: 'spotify.com', domains: ['spotify.com'] },
      { label: 'youtube.com', count: 1, domain: 'youtube.com', domains: ['youtube.com'] },
    ])
  })
})

describe('buildPostcardHtml', () => {
  const html = buildPostcardHtml({
    title: 'Summer mix',
    handle: 'pieratt',
    avatarUrl: 'https://res.cloudinary.com/demo/image/upload/avatar.jpg',
    coverImageUrl: 'https://res.cloudinary.com/demo/image/upload/cover.jpg',
    urls: [
      'https://www.youtube.com/watch?v=1',
      'https://www.youtube.com/watch?v=2',
      'https://open.spotify.com/track/a',
    ],
  })

  it('renders a 3:2 front and a back with note, links, and open', () => {
    expect(html).toContain('aspect-ratio: 3 / 2')
    expect(html).toContain('max-width: 600px')
    expect(html).toContain('min(600px, calc(100% - 48px))')
    expect(html).toContain('margin-top: 0')
    expect(html).toContain('postcard-sheen')
    expect(html).toContain('Summer mix')
    expect(html).toContain('postcard-avatar')
    expect(html).toContain('postcard-description')
    expect(html).toContain('postcard-back')
    expect(html).toContain('postcard-stack')
    expect(html).toContain('postcard-rig')
    expect(html).toContain('postcard-flip')
    expect(html).toContain('rotateY(180deg)')
    expect(html).toContain('spin += 180')
    expect(html).toContain('clearTimeout(settleTimer)')
    expect(html).toContain('backface-visibility: hidden')
    expect(html).toContain('--postcard-tilt')
    expect(html).toContain('rotate(var(--postcard-tilt))')
    expect(html).toContain('rotate(0deg) translateY(-10px) scale(1)')
    expect(html).toContain('setProperty(\'--postcard-tilt\'')
    expect(html).toContain('[1.3,2.2,3.1,3.9,4.8]')
    expect(html).toContain('rotate(var(--postcard-tilt)) translateY(0) scale(1)')
    expect(html).not.toContain('rotateY(72deg)')
    expect(html).not.toContain('is-leaving')
    expect(html).not.toContain('rotate(-6deg)')
    expect(html).not.toContain('rotateX(-8deg)')
    expect(html).toContain('transform-origin: 50% 50%')
    expect(html).toContain('a, .postcard-open, .postcard-flip, .postcard-react')
    expect(html).toContain('stack.addEventListener(\'click\', onStackClick)')
    expect(html).toContain('0 36px 72px rgba(0, 0, 0, 0.26)')
    expect(html).not.toContain('5px 8px 0 #120e0b')
    expect(html).toContain('is-flipped')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('background: transparent')
    expect(html).toContain('data-sand-artifact-like')
    expect(html).toContain('postcard-react-heart')
    expect(html).toContain('data-sand-artifact-save')
    // The cover Open pill is retired — Open lives only on the back.
    expect(html).not.toContain('is-cover-open')
    expect(html).toContain('postcard-open')
    expect(html).toContain('postcard-open-favicons')
    expect(html).toContain('postcard-open-favicon')
    expect(html).toContain('postcard-open-label')
    expect(html).toContain('Open 3 links')
    expect(html).not.toContain('>Flip</button>')
    expect(html).not.toContain('postcard-read')
    expect(html).not.toContain('postcard-cover-actions')
    expect(html).not.toContain('postcard-corner')
    expect(html).not.toContain('postcard-turn')
    expect(html).toContain('rotateY(14deg)')
    expect(html).toContain('postcard-tabs')
    expect(html).toContain('># Links:</button>')
    expect(html).toContain('># Send:</button>')
    expect(html).toContain('postcard-panel-links')
    expect(html).toContain('postcard-panel-send')
    expect(html).toContain('data-postcard-send')
    expect(html).toContain('postcard-send-input')
    expect(html).toContain('id="postcard-share-script"')
    expect(html).toContain('a, .postcard-open, .postcard-flip, .postcard-react, .postcard-tabs, .postcard-panel-send')
    expect(html).toContain('3 links')
    expect(html).toContain('class="postcard-lockup"')
    expect(html).not.toContain('data-place=')
    expect(html).toContain('postcard-detail')
    expect(html).not.toContain('var(--postcard-outline-hex)')
    expect(html).toContain('clamp(32px, 9.6vw, 58px)')
    expect(html).toContain('data-sand-increment="opens"')
    expect(html).toContain('data-sand-state="opens"')
    expect(html).toContain('postcard-open-count')
    expect(html).toContain('# Links:')
    expect(html).toContain('line-height: 1.2')
    expect(html).toContain('overflow-y: auto')
    expect(html).toContain('postcard-back-close')
    expect(html).toContain('margin-top: auto')
    expect(html).toContain('font-size: 24px')
    expect(html).toContain('postcard-react-star')
    expect(html).toContain('stroke-linejoin="round"')
    expect(html).toContain('postcard-signature')
    expect(html).toContain('wish you were here,')
    expect(html.indexOf('class="postcard-description"')).toBeLessThan(html.indexOf('class="postcard-back-close"'))
    expect(html.indexOf('class="postcard-back-close"')).toBeLessThan(html.indexOf('class="postcard-signature"'))
    expect(html.indexOf('class="postcard-signature"')).toBeLessThan(html.indexOf('class="postcard-back-sign"'))
    expect(html.indexOf('class="postcard-back-sign"')).toBeLessThan(html.indexOf('class="postcard-back-social"'))
    expect(html).not.toContain('postcard-back-actions')
    expect(html).not.toContain('postcard-back-rule')
    expect(html).not.toContain('postcard-edge')
    expect(html).not.toContain('0 0 0 3px rgba(255, 255, 255, 0.9)')
    expect(html).toContain('Inconsolata')
    expect(html).toContain('youtube.com/watch')
    expect(html).toContain('open.spotify.com/track')
    expect(html).toContain('google.com/s2/favicons?domain=youtube.com')
    expect(html).toContain('id="postcard-urls"')
    expect(html).toContain('window.open')
    expect(html).toContain('transform: none')
    expect(html).not.toContain('postcard-favicons')
    expect(html).not.toContain('postcard-meta')
    expect(html.indexOf('class="postcard-stack"')).toBeLessThan(html.indexOf('class="postcard-rig"'))
    expect(html.indexOf('class="postcard-rig"')).toBeLessThan(html.indexOf('class="postcard-stage"'))
    expect(html.indexOf('class="postcard-lockup"')).toBeLessThan(html.indexOf('class="postcard-back"'))
    // The cover carries the maker avatar under the headline, left of the pill.
    const cover = html.slice(
      html.indexOf('class="postcard-lockup"'),
      html.indexOf('class="postcard-back"'),
    )
    expect(cover).toContain('class="postcard-cover-row"')
    expect(cover.indexOf('postcard-avatar')).toBeLessThan(cover.indexOf('class="postcard-detail"'))
    expect(html.indexOf('class="postcard-back"')).toBeLessThan(html.indexOf('class="postcard-flip"'))
    expect(html.indexOf('class="postcard-tabs"')).toBeLessThan(html.indexOf('class="postcard-links postcard-links-stamps"'))
    expect(html.indexOf('class="postcard-links postcard-links-stamps"')).toBeLessThan(html.lastIndexOf('class="postcard-open"'))
  })

  it('keeps the headline in the default bottom-left lockup', () => {
    const html = buildPostcardHtml({
      title: 'Plant Intelligence',
      urls: ['https://www.youtube.com/watch?v=1'],
    })
    expect(html).toContain('>Plant Intelligence</h1>')
    expect(html).toContain('class="postcard-lockup"')
    expect(html).not.toContain('data-place=')
    expect(html).not.toContain('data-ink=')
    expect(html).not.toContain('--title-ink')
  })

  it('keeps the feed thumb as the same postcard face without a title', () => {
    const face = buildPostcardCardHtml({
      title: 'Summer mix',
      coverImageUrl: 'https://res.cloudinary.com/demo/image/upload/cover.jpg',
      urls: [
        'https://www.youtube.com/watch?v=1',
        'https://open.spotify.com/track/a',
      ],
    })
    expect(face).toContain('class="postcard-thumb"')
    expect(face).toContain('class="postcard-bg"')
    expect(face).toContain('class="postcard-sheen"')
    expect(face).not.toContain('var(--postcard-outline-hex)')
    expect(face).toContain('object-fit: cover')
    expect(face).toContain('cover.jpg')
    expect(face).not.toContain('class="face"')
    expect(face).not.toContain('postcard-favicons')
    expect(face).not.toContain('google.com/s2/favicons')
    expect(face).not.toContain('postcard-lockup')
    expect(face).not.toContain('postcard-avatar')
    expect(face).not.toContain('postcard-tlds')
    expect(face).not.toContain('Summer mix</h1>')
    expect(face).not.toContain('is-ken-burns')
  })

  it('adds a ken burns drift when the cover prompt asks for it', () => {
    expect(wantsPostcardKenBurns('please add a subtle ken burns style animation to the image.')).toBe(true)
    const face = buildPostcardCardHtml({
      title: 'Summer mix',
      coverImageUrl: 'https://darla.com/cdn/shop/files/SeasonalEchoes.jpg?v=1',
      kenBurns: true,
      kenBurnsSeconds: postcardKenBurnsSeconds('Use a 9-second Ken Burns cycle.'),
    })
    expect(face).toContain('is-ken-burns')
    expect(face).toContain('postcard-ken-burns')
    expect(face).toContain('SeasonalEchoes.jpg')
    expect(face).toContain('postcard-ken-burns 9s')
    expect(postcardKenBurnsSeconds('The animation should be fast.')).toBe(5)
    expect(postcardKenBurnsSeconds('Make the animation very fast.')).toBe(3)
    expect(postcardKenBurnsSeconds('Use a slower drift.')).toBe(24)
  })

  it('reserves description space and prints leftover maker copy', () => {
    const withCopy = buildPostcardHtml({
      title: 'Summer mix',
      description: 'A quiet stack of songs for the porch.',
      urls: ['https://www.youtube.com/watch?v=1'],
    })
    expect(withCopy).toContain('A quiet stack of songs for the porch.')
    expect(withCopy).toContain('line-height: 1.2')
  })

  it('counts the note in the cover meta when a description exists', () => {
    const withNote = buildPostcardHtml({
      title: 'Summer mix',
      description: 'A quiet stack of songs for the porch.',
      urls: [
        'https://www.youtube.com/watch?v=1',
        'https://www.youtube.com/watch?v=2',
      ],
    })
    expect(withNote).toContain('<p class="postcard-detail">1 note, 2 links</p>')
    expect(html).toContain('<p class="postcard-detail">3 links</p>')
    expect(postcardDetailLabel(1, true)).toBe('1 note, 1 link')
    expect(postcardDetailLabel(5, false)).toBe('5 links')
  })

  it('bakes maker theme colors as CSS variables', () => {
    const themed = buildPostcardHtml({
      title: 'Summer mix',
      urls: ['https://www.youtube.com/watch?v=1'],
      theme: {
        textColor: '#111111',
        cardColor: '#faf3e0',
        buttonColor: '#e63946',
      },
    })
    expect(themed).toContain('--pc-ink: #111111;')
    expect(themed).toContain('--pc-card: #faf3e0;')
    expect(themed).toContain('--pc-button: #e63946;')
    // Red is a dark fill, so the pill ink flips to cream.
    expect(themed).toContain('--pc-button-ink: #f6f1e8;')
    expect(themed).toContain('background: var(--pc-card, #1a1612)')
    expect(themed).toContain('color-mix(in srgb, var(--pc-ink, #f6f1e8) 72%, transparent)')
    // The page behind the card is never baked into the document — themed or
    // not, the canvas stays transparent so every host paints the one default.
    expect(themed).toContain('background: transparent')
    expect(html).toContain('--pc-ink: #f6f1e8;')
    expect(html).toContain('--pc-card: #1a1612;')
    expect(html).toContain('background: transparent')
  })

  it('renders back links as scattered favicon stickers — one per link, dupes included', () => {
    const stickers = buildPostcardHtml({
      title: 'Summer mix',
      urls: [
        'https://open.spotify.com/track/a',
        'https://open.spotify.com/track/b',
        'https://example.com/read',
      ],
      assets: [{
        url: 'https://example.com/read',
        host: 'example.com',
        kind: 'card',
        title: 'A great read',
        description: null,
        image: 'https://img.example/read.jpg',
      }],
    })
    expect(stickers).toContain('postcard-links-stamps')
    // Three links → three stickers, even with two from the same host.
    expect(stickers.match(/postcard-link-stamp is-sticker is-cut/g)).toHaveLength(3)
    expect(stickers.match(/class="postcard-sticker-icon"/g)).toHaveLength(3)
    // Every sticker wears a seeded die-cut shape.
    expect(stickers.match(/is-cut is-(?:perf|round|square)/g)).toHaveLength(3)
    // Verified title rides the tooltip.
    expect(stickers).toContain('title="A great read"')
    // Every sticker carries a hover peek with the raw protocol-less url;
    // the verified link's peek also carries its title and preview image.
    expect(stickers.match(/class="postcard-sticker-peek"/g)).toHaveLength(3)
    expect(stickers).toContain('<span class="postcard-sticker-peek-url">example.com/read</span>')
    expect(stickers).toContain('<strong class="postcard-sticker-peek-title">A great read</strong>')
    expect(stickers).toContain('class="postcard-sticker-peek-img" src="https://img.example/read.jpg"')
    // Old inline tile media never renders on the back itself.
    expect(stickers).not.toContain('postcard-stamp-img')
    // Seeded scatter: every sticker carries its own inline spot, size + tilt.
    const spots = [...stickers.matchAll(/<li style="left:([\d.]+)%;top:([\d.]+)%;--sticker-size:(\d+)px;transform:rotate\(-?[\d.]+deg\)/g)]
    expect(spots).toHaveLength(3)
    expect(new Set(spots.map(spot => `${spot[1]},${spot[2]}`)).size).toBe(3)
  })

  it('keeps structured prompt instructions out of visible metadata', () => {
    const leaked = html
      .replace('Summer mix</h1>', 'title: &quot;Links I love&quot; instruction: ken burns</h1>')
      .replace(
        '<p class="postcard-description"></p>',
        '<p class="postcard-description">instruction: ken burns effect; add open all N links</p>',
      )
    const fixed = clearLeakedPostcardInstructionDescription(
      replacePostcardVisibleTitle(leaked, 'Links I love'),
    )
    expect(fixed).toContain('>Links I love</h1>')
    expect(fixed).toContain('<p class="postcard-description"></p>')
    expect(fixed).not.toContain('title: &quot;Links I love')
  })

  it('reads a custom cover back out of object HTML', () => {
    expect(extractPostcardCoverFromHtml(html)).toBe(
      'https://res.cloudinary.com/demo/image/upload/cover.jpg',
    )
  })

  it('swaps a baked-in cover without rewriting the rest of the document', () => {
    const next = replaceCoverImageInHtml(html, 'https://darla.com/cdn/shop/files/SeasonalEchoes.jpg?v=1')
    expect(next).toContain('https://darla.com/cdn/shop/files/SeasonalEchoes.jpg?v=1')
    expect(next).not.toContain('https://res.cloudinary.com/demo/image/upload/cover.jpg')
    expect(next).toContain('Summer mix')
    expect(next).toContain('id="postcard-urls"')
  })

  it('packs every url into the click payload', () => {
    expect(html).toContain('https://www.youtube.com/watch?v=1')
    expect(html).toContain('https://open.spotify.com/track/a')
  })
})
