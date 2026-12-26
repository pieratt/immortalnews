/** @jest-environment node */

import { detectSandObjectIntent } from './sandObjectIntent'

describe('detectSandObjectIntent', () => {
  it('detects explicit create for every live object template', () => {
    expect(detectSandObjectIntent('create a new gallery please')?.type).toBe('gallery')
    expect(detectSandObjectIntent('make a Moodboard of symbols')?.type).toBe('gallery')
    expect(detectSandObjectIntent('make an article about wizards')?.type).toBe('research')
    expect(detectSandObjectIntent('build a collection of arthur links')?.type).toBe('page')
    expect(detectSandObjectIntent('ideally make it a Surf prompt')?.type).toBe('page')
    expect(detectSandObjectIntent('can you create a sandbox for this')?.type).toBe('blank')
    expect(detectSandObjectIntent('make a Primer of Frank Barron')?.type).toBe('research')
    expect(detectSandObjectIntent('make a Headshot of Frank Barron')?.type).toBe('research')
    expect(detectSandObjectIntent('make a postcard of these links')?.type).toBe('postcard')
  })

  it('never offers retired Music or Analysis', () => {
    expect(detectSandObjectIntent('make a playlist from this mood')?.type).toBe('page')
    expect(detectSandObjectIntent('run an analysis on this photo')).toBeNull()
    expect(
      detectSandObjectIntent([
        'https://open.spotify.com/playlist/7mEIJFGHvv9hpyFp2POY16',
        'https://www.youtube.com/watch?v=El-bt81uL_w',
        'call this Music on Repeat please',
        'ideally make it a Surf prompt',
      ].join('\n')),
    ).toEqual({ type: 'page', kind: 'explicit' })
    expect(detectSandObjectIntent('make a music object')?.type).not.toBe('music')
  })

  it('uses aliases (article, primer, collection, sandbox, zine, surf, tv)', () => {
    expect(detectSandObjectIntent('I wanted you to create a new article')?.type).toBe('research')
    expect(detectSandObjectIntent('create a collection please')?.type).toBe('page')
    expect(detectSandObjectIntent('make a zine of these links')?.type).toBe('page')
    expect(detectSandObjectIntent('spin up a new sandbox')?.type).toBe('blank')
    expect(detectSandObjectIntent('make a Surf of these links')?.type).toBe('page')
    expect(detectSandObjectIntent('make a TV of these links')?.type).toBe('page')
    expect(detectSandObjectIntent('make a Player of these links')?.type).toBe('page')
    expect(detectSandObjectIntent('make a postcard of these links')?.type).toBe('postcard')
  })

  it('infers Sandbox for interactive HTML toys (not bare "page" → TV)', () => {
    expect(
      detectSandObjectIntent(
        "I'd like to make a page that has a giant button and when you click it makes a sound.",
      ),
    ).toEqual({ type: 'blank', kind: 'explicit' })
    expect(
      detectSandObjectIntent('make a page with a button that plays a sound'),
    ).toEqual({ type: 'blank', kind: 'explicit' })
    // Everyday "page" without toy signals is not a TV offer.
    expect(detectSandObjectIntent('make a page about frogs')).toBeNull()
  })

  it('rebuilds the current object when type is omitted', () => {
    expect(
      detectSandObjectIntent('rebuild this with a focus on wizards', { currentType: 'gallery' }),
    ).toEqual({ type: 'gallery', kind: 'rebuild' })
    expect(
      detectSandObjectIntent('can you remake this', { currentType: 'research' }),
    ).toEqual({ type: 'research', kind: 'rebuild' })
    // Retired Music / Analysis threads fall through — no create offer.
    expect(
      detectSandObjectIntent('rebuild this', { currentType: 'music' }),
    ).toBeNull()
    expect(
      detectSandObjectIntent('rebuild this', { currentType: 'analysis' }),
    ).toBeNull()
  })

  it('prefers an explicitly named type over the current thread type', () => {
    expect(
      detectSandObjectIntent('no I wanted you to create a new gallery please', {
        currentType: 'research',
      })?.type,
    ).toBe('gallery')
  })

  it('ignores casual mentions without create/rebuild intent', () => {
    expect(detectSandObjectIntent('the merlin section of this gallery is cute')).toBeNull()
    expect(detectSandObjectIntent('what do you think about articles?')).toBeNull()
    expect(detectSandObjectIntent("what's new with this gallery?")).toBeNull()
    expect(detectSandObjectIntent('king arthur')).toBeNull()
  })

  it('treats soft "type please" asks as explicit creates', () => {
    expect(detectSandObjectIntent('twitter user eigenrobot gallery please')).toEqual({
      type: 'gallery',
      kind: 'explicit',
    })
    expect(detectSandObjectIntent('eigenrobot Primer please')?.type).toBe('research')
    // Question about a gallery should not open a build offer.
    expect(detectSandObjectIntent('what is this gallery please')).toBeNull()
  })

  it('offers a rebuild when chat asks to change the live object', () => {
    expect(
      detectSandObjectIntent('can you please add Like and Save buttons to each of the links', {
        currentType: 'page',
      }),
    ).toEqual({ type: 'page', kind: 'rebuild' })
    expect(
      detectSandObjectIntent('update the interface to show a leaderboard', {
        currentType: 'page',
      }),
    ).toEqual({ type: 'page', kind: 'rebuild' })
    expect(
      detectSandObjectIntent(
        'Can we update it so that the headline is a running count of how many times its been clicked?',
        { currentType: 'blank' },
      ),
    ).toEqual({ type: 'blank', kind: 'rebuild' })
    expect(
      detectSandObjectIntent('please add Like buttons to each of the links'),
    ).toBeNull()
    expect(
      detectSandObjectIntent(
        'change the cover to use this image please https://darla.com/cdn/shop/files/SeasonalEchoes.jpg?v=1759083124',
        { currentType: 'postcard' },
      ),
    ).toEqual({ type: 'postcard', kind: 'rebuild' })
  })

  it('offers a Player when the post is mostly a multi-link paste', () => {
    const dump = [
      'https://x.com/foo/status/1',
      'https://hardlaunchcompany.com/',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    ].join('\n')
    expect(detectSandObjectIntent(dump)).toEqual({ type: 'page', kind: 'links' })
    expect(
      detectSandObjectIntent(`${dump}\n\nsome of my favorite launches`),
    ).toEqual({ type: 'page', kind: 'links' })
    // A bare site alone is ordinary chat.
    expect(detectSandObjectIntent('https://example.com/alone')).toBeNull()
  })

  it('offers a Player for a single YouTube / Spotify / media paste', () => {
    expect(
      detectSandObjectIntent('https://www.youtube.com/watch?v=EI-bt81uL_w'),
    ).toEqual({ type: 'page', kind: 'links' })
    expect(
      detectSandObjectIntent('https://youtu.be/EI-bt81uL_w'),
    ).toEqual({ type: 'page', kind: 'links' })
    expect(
      detectSandObjectIntent('https://open.spotify.com/playlist/7mEIJFGHvv9hpyFp2POY16'),
    ).toEqual({ type: 'page', kind: 'links' })
    expect(
      detectSandObjectIntent([
        'https://open.spotify.com/playlist/7mEIJFGHvv9hpyFp2POY16',
        'https://www.youtube.com/watch?v=EI-bt81uL_w',
      ].join('\n')),
    ).toEqual({ type: 'page', kind: 'links' })
  })

  it('treats a multi-link paste on a Postcard thread as a rebuild', () => {
    expect(
      detectSandObjectIntent(
        'https://a.example/1\nhttps://b.example/2',
        { currentType: 'postcard' },
      ),
    ).toEqual({ type: 'postcard', kind: 'rebuild' })
  })

  it('treats a multi-link paste on a Surf thread as a rebuild', () => {
    expect(
      detectSandObjectIntent(
        'https://a.example/1\nhttps://b.example/2',
        { currentType: 'page' },
      ),
    ).toEqual({ type: 'page', kind: 'rebuild' })
  })

  it('does not turn a multi-link paste into a Surf on other object threads', () => {
    expect(
      detectSandObjectIntent(
        'https://a.example/1\nhttps://b.example/2',
        { currentType: 'gallery' },
      ),
    ).toBeNull()
  })

  it('prefers an explicit template over a bare link dump', () => {
    expect(
      detectSandObjectIntent(
        'https://a.example/1\nhttps://b.example/2\nmake a gallery of these',
      ),
    ).toEqual({ type: 'gallery', kind: 'explicit' })
  })
})
