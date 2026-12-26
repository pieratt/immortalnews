/** @jest-environment node */

import { injectPostcardDirectory } from './postcardDirectory'
import { buildPostcardHtml } from './postcardDocument'

describe('injectPostcardDirectory', () => {
  const source = `<!doctype html><html><head></head><body>
    <div class="postcard-page"><div class="postcard-back"></div></div>
    <script type="application/json" id="postcard-urls">[]</script>
  </body></html>`

  it('forces the ~600 / 3:2 card and strips an old in-document grid', () => {
    const withFooter = source.replace(
      '</div>\n    <script',
      `<footer class="postcard-directory" data-postcard-directory>
        <p>More postcards by @david</p>
        <ul class="postcard-directory-grid"></ul>
      </footer></div>
    <script`,
    )
    const html = injectPostcardDirectory(withFooter)
    expect(html).toContain('data-postcard-directory-style')
    expect(html).toContain('max-width:600px')
    expect(html).toContain('aspect-ratio:3/2')
    expect(html).not.toContain('data-postcard-directory>')
    expect(html).not.toContain('postcard-directory-grid')
  })

  it('replaces a previous layout style instead of duplicating', () => {
    const once = injectPostcardDirectory(source)
    const again = injectPostcardDirectory(once)
    expect(again.match(/data-postcard-directory-style/g)).toHaveLength(1)
    expect(again).toContain('max-width:600px')
  })

  it('gives every rendered card the live theme listener, exactly once', () => {
    const once = injectPostcardDirectory(source)
    expect(once).toContain('id="postcard-theme-script"')
    expect(once).toContain('sand:postcard-theme')
    const again = injectPostcardDirectory(once)
    expect(again.match(/id="postcard-theme-script"/g)).toHaveLength(1)
  })

  it('adds current layout even when the maker has no other postcards', () => {
    const html = injectPostcardDirectory(source)
    expect(html).toContain('margin-top:0!important')
    expect(html).not.toContain('data-postcard-directory>')
  })

  it('adds an Open All count to a legacy open pill', () => {
    const html = injectPostcardDirectory(source.replace(
      '<div class="postcard-back"></div>',
      '<button type="button" class="postcard">front</button><button type="button" class="postcard-open">Open</button>',
    ))
    expect(html).toContain('data-sand-increment="opens"')
    expect(html).toContain('data-sand-state="opens"')
    expect(html).toContain('postcard-open-count')
    expect(html).toContain('Open 0 links')
    expect(html).toContain('postcard-open-label')
  })

  it('puts the most frequent host favicons on the Open button', () => {
    const html = injectPostcardDirectory(`<!doctype html><html><head></head><body>
      <button type="button" class="postcard-open">Open</button>
      <script type="application/json" id="postcard-urls">["https://www.youtube.com/watch?v=1","https://youtu.be/2","https://open.spotify.com/track/a"]</script>
    </body></html>`)
    expect(html).toContain('postcard-open-favicons')
    expect(html).toContain('google.com/s2/favicons?domain=youtube.com')
    expect(html).toContain('google.com/s2/favicons?domain=spotify.com')
    expect(html).toContain('Open 3 links')
  })

  it('adds a cover link-count line on older fronts', () => {
    const html = injectPostcardDirectory(`<!doctype html><html><head></head><body>
      <h1 class="postcard-title">Summer mix</h1>
      <script type="application/json" id="postcard-urls">["https://a.com","https://b.com"]</script>
    </body></html>`)
    expect(html).toContain('postcard-detail')
    expect(html).toContain('2 links')
    expect(html).toContain('border:0!important')
  })

  it('clones the back avatar onto the cover, left of the meta pill', () => {
    const html = injectPostcardDirectory(`<!doctype html><html><head></head><body>
      <h1 class="postcard-title">Summer mix</h1>
      <p class="postcard-detail">2 links</p>
      <article class="postcard-back">
        <img class="postcard-avatar" src="https://cdn.example/ava.jpg" alt="" />
      </article>
      <script type="application/json" id="postcard-urls">["https://a.com","https://b.com"]</script>
    </body></html>`)
    expect(html).toContain('class="postcard-cover-row"')
    const row = html.slice(html.indexOf('postcard-cover-row'), html.indexOf('</p></span>'))
    expect(row).toContain('cdn.example/ava.jpg')
    expect(row.indexOf('postcard-avatar')).toBeLessThan(row.indexOf('postcard-detail'))
    // The back keeps its own avatar; only one row is ever added.
    expect(html.match(/postcard-cover-row/g)?.filter(m => m).length).toBeGreaterThan(0)
    expect(html.match(/class="postcard-cover-row"/g)).toHaveLength(1)
    // Idempotent on a second render pass.
    expect(injectPostcardDirectory(html).match(/class="postcard-cover-row"/g)).toHaveLength(1)
  })

  it('stacks a legacy front and back into one flip slot', () => {
    const html = injectPostcardDirectory(`<!doctype html><html><head></head><body>
      <div class="postcard-page">
        <div class="postcard-stage"><button type="button" class="postcard">front</button></div>
        <article class="postcard-back"><div class="postcard-back-note"></div></article>
      </div>
    </body></html>`)
    expect(html).toContain('class="postcard-stack"')
    expect(html).toContain('class="postcard-rig"')
    expect(html).toContain('class="postcard-flip"')
    expect(html).toContain('id="postcard-stack-script"')
    expect(html).toContain('rotateY(180deg)')
    expect(html).toContain('spin += 180')
    expect(html).toContain('backface-visibility: hidden')
    expect(html).toContain('--postcard-tilt')
    expect(html).toContain('rotate(var(--postcard-tilt))')
    expect(html).toContain('rotate(0deg) translateY(-10px) scale(1)')
    expect(html).toContain('setProperty(\'--postcard-tilt\'')
    expect(html).not.toContain('rotate(-6deg)')
    expect(html).not.toContain('rotateX(-8deg)')
    // The cover Open pill is retired — the injector no longer adds it.
    expect(html).not.toContain('is-cover-open')
    // The legacy front <button> still becomes a div so the stack owns clicks.
    expect(html).not.toContain('<button type="button" class="postcard">')
    expect(html).toContain('class="postcard" role="button" tabindex="0"')
    expect(html).not.toContain('postcard-read')
    expect(html).not.toContain('class="postcard-turn"')
    expect(html.match(/class="postcard-stack"/g)).toHaveLength(1)
    expect(html.match(/class="postcard-rig"/g)).toHaveLength(1)
    expect(html.match(/class="postcard-flip"/g)).toHaveLength(1)
  })

  it('upgrades a peeking stack into a flip rig', () => {
    const html = injectPostcardDirectory(`<!doctype html><html><head></head><body>
      <div class="postcard-page">
        <div class="postcard-stack" id="postcard-stack">
          <div class="postcard-stage"><button type="button" class="postcard">front</button></div>
          <article class="postcard-back"></article>
        </div>
      </div>
    </body></html>`)
    expect(html).toContain('class="postcard-rig"')
    expect(html.match(/class="postcard-stack"/g)).toHaveLength(1)
    expect(html.match(/class="postcard-rig"/g)).toHaveLength(1)
  })

  it('pins avatar, like, and save in one row below the signature', () => {
    const html = injectPostcardDirectory(`<!doctype html><html><head></head><body>
      <article class="postcard-back">
        <div class="postcard-back-note">
          <p class="postcard-description">hello</p>
          <div class="postcard-back-sign">
            <img class="postcard-avatar" alt="" />
          </div>
          <p class="postcard-signature">wish you were here,</p>
        </div>
        <div class="postcard-back-index">
          <div class="postcard-back-actions">
            <div class="postcard-back-social">
              <button type="button" class="postcard-react" data-sand-artifact-like>♥</button>
            </div>
            <button type="button" class="postcard-open">Open</button>
          </div>
        </div>
      </article>
    </body></html>`)
    expect(html).not.toContain('postcard-back-actions')
    expect(html).toContain('postcard-back-close')
    expect(html.indexOf('class="postcard-description"')).toBeLessThan(html.indexOf('class="postcard-back-close"'))
    expect(html.indexOf('class="postcard-back-close"')).toBeLessThan(html.indexOf('class="postcard-signature"'))
    expect(html.indexOf('class="postcard-signature"')).toBeLessThan(html.indexOf('class="postcard-back-sign"'))
    expect(html.indexOf('class="postcard-back-sign"')).toBeLessThan(html.indexOf('class="postcard-back-social"'))
    expect(html).toContain('font-size:24px')
  })

  it('keeps like and save with the avatar below the signature', () => {
    const html = injectPostcardDirectory(buildPostcardHtml({
      title: 'Summer mix',
      urls: ['https://www.youtube.com/watch?v=1'],
    }))
    expect(html).not.toContain('postcard-back-actions')
    expect(html).toContain('postcard-back-close')
    expect(html).toContain('postcard-react-star')
    expect(html.indexOf('class="postcard-back-close"')).toBeLessThan(html.indexOf('class="postcard-signature"'))
    expect(html.indexOf('class="postcard-signature"')).toBeLessThan(html.indexOf('class="postcard-back-sign"'))
    expect(html.indexOf('class="postcard-back-sign"')).toBeLessThan(html.indexOf('class="postcard-back-social"'))
  })

  it('strips baked READ buttons, dog-ear corners, and turn stickers', () => {
    const html = injectPostcardDirectory(`<!doctype html><html><head></head><body>
      <div class="postcard-page">
        <div class="postcard-stack" id="postcard-stack">
          <div class="postcard-rig">
            <div class="postcard-stage">
              <div class="postcard" role="button" tabindex="0">
                <span class="postcard-corner" aria-hidden="true"></span>
                <div class="postcard-back-index is-cover-open">
                  <div class="postcard-cover-actions">
                    <button type="button" class="postcard-read" aria-label="Read postcard back"><span>READ</span></button>
                    <button type="button" class="postcard-open" data-sand-increment="opens">Open 2 links</button>
                  </div>
                </div>
              </div>
              <button type="button" class="postcard-turn" aria-label="Turn postcard over"><svg class="postcard-turn-icon"></svg></button>
            </div>
            <article class="postcard-back"><button type="button" class="postcard-turn" aria-label="Turn postcard over"><svg class="postcard-turn-icon"></svg></button><span class="postcard-corner" aria-hidden="true"></span></article>
          </div>
        </div>
      </div>
    </body></html>`)
    expect(html).not.toContain('postcard-read')
    expect(html).not.toContain('postcard-cover-actions')
    expect(html).not.toContain('postcard-corner')
    expect(html).not.toContain('postcard-turn')
    // The whole cover pill block goes with them now.
    expect(html).not.toContain('is-cover-open')
    expect(html).not.toContain('data-sand-increment="opens"')
    const again = injectPostcardDirectory(html)
    expect(again).not.toContain('postcard-turn')
  })

  it('adds the note count to the cover meta when the back has a note', () => {
    const html = injectPostcardDirectory(`<!doctype html><html><head></head><body>
      <h1 class="postcard-title">Summer mix</h1>
      <p class="postcard-detail">2 links</p>
      <article class="postcard-back">
        <p class="postcard-description">A quiet stack of songs.</p>
      </article>
      <script type="application/json" id="postcard-urls">["https://a.com","https://b.com"]</script>
    </body></html>`)
    expect(html).toContain('>1 note, 2 links</p>')
    const noNote = injectPostcardDirectory(`<!doctype html><html><head></head><body>
      <h1 class="postcard-title">Summer mix</h1>
      <p class="postcard-detail">1 note, 2 links</p>
      <article class="postcard-back">
        <p class="postcard-description"></p>
      </article>
      <script type="application/json" id="postcard-urls">["https://a.com","https://b.com"]</script>
    </body></html>`)
    expect(noNote).toContain('>2 links</p>')
    expect(noNote).not.toContain('1 note')
  })

  it('upgrades a legacy links column into Links | Send tabs with a send trigger', () => {
    const legacy = `<!doctype html><html><head></head><body>
      <div class="postcard-page">
        <div class="postcard-stack" id="postcard-stack">
          <div class="postcard-rig">
            <div class="postcard-stage"><button type="button" class="postcard">front</button></div>
            <article class="postcard-back">
              <div class="postcard-back-note">
                <div class="postcard-back-sign">
                  <button type="button" class="postcard-react" data-sand-artifact-like>♥</button>
                  <button type="button" class="postcard-react" data-sand-artifact-save>★</button>
                </div>
              </div>
              <div class="postcard-back-index">
                <p class="postcard-links-heading"># Links:</p>
                <ul class="postcard-links"><li><a href="https://a.com">a</a></li></ul>
                <button type="button" class="postcard-open">Open</button>
              </div>
            </article>
          </div>
        </div>
      </div>
    </body></html>`
    const html = injectPostcardDirectory(legacy)
    expect(html).toContain('postcard-tabs')
    expect(html).toContain('># Send:</button>')
    expect(html).toContain('class="postcard-panel postcard-panel-links"')
    expect(html).toContain('class="postcard-panel postcard-panel-send"')
    expect(html).toContain('data-postcard-send')
    expect(html).toContain('id="postcard-share-script"')
    const again = injectPostcardDirectory(html)
    expect(again.match(/class="postcard-panel postcard-panel-send"/g)).toHaveLength(1)
    expect(again.match(/id="postcard-share-script"/g)).toHaveLength(1)
    expect(again.match(/data-postcard-send aria-label/g)).toHaveLength(1)
  })

  it('rebuilds a baked picture-tile grid into favicon stickers, one per packed URL', () => {
    const tileEra = `<!doctype html><html><head></head><body>
      <div class="postcard-page">
        <ul class="postcard-links postcard-links-stamps">
          <li><a class="postcard-link-stamp" href="https://open.spotify.com/track/a" title="Song A"><span class="postcard-stamp-art"><img class="postcard-stamp-img" src="https://img.example/a.jpg" alt="" /></span><span class="postcard-stamp-host">spotify.com</span></a></li>
          <li><a class="postcard-link-stamp" href="https://open.spotify.com/track/b" title="Song B"><span class="postcard-stamp-art"></span><span class="postcard-stamp-host">spotify.com</span></a></li>
        </ul>
        <button type="button" class="postcard-open">Open</button>
      </div>
      <script type="application/json" id="postcard-urls">["https://open.spotify.com/track/a","https://open.spotify.com/track/b","https://open.spotify.com/track/c"]</script>
    </body></html>`
    const html = injectPostcardDirectory(tileEra)
    // Packed list wins: three spotify links → three spotify stickers, even
    // though the baked grid only carried two tiles.
    expect(html.match(/postcard-link-stamp is-sticker/g)).toHaveLength(3)
    expect(html.match(/google\.com\/s2\/favicons\?domain=spotify\.com&amp;sz=128/g)).toHaveLength(3)
    // Inline tile media is gone from the pile itself; the baked preview image
    // survives as the hover peek's media, and baked titles as tooltips.
    expect(html).not.toContain('postcard-stamp-img')
    expect(html).toContain('class="postcard-sticker-peek-img" src="https://img.example/a.jpg"')
    expect(html).toContain('title="Song A"')
    // Seeded scatter: each sticker gets its own inline spot.
    const spots = [...html.matchAll(/<li style="left:([\d.]+)%;top:([\d.]+)%/g)]
    expect(spots).toHaveLength(3)
    expect(new Set(spots.map(spot => `${spot[1]},${spot[2]}`)).size).toBe(3)
    // Idempotent on a second render pass.
    expect(injectPostcardDirectory(html).match(/postcard-link-stamp is-sticker/g)).toHaveLength(3)
  })

  it('rebuilds first-gen dashed stickers into die-cut stickers', () => {
    const firstGen = `<!doctype html><html><head></head><body>
      <div class="postcard-page">
        <ul class="postcard-links postcard-links-stamps">
          <li style="left:6.0%;top:2.0%;transform:rotate(4deg);z-index:1"><a class="postcard-link-stamp is-sticker" href="https://open.spotify.com/track/a" title="Song A"><img class="postcard-sticker-icon" src="x" alt="" /></a></li>
        </ul>
        <button type="button" class="postcard-open">Open</button>
      </div>
      <script type="application/json" id="postcard-urls">["https://open.spotify.com/track/a","https://example.com/read"]</script>
    </body></html>`
    const html = injectPostcardDirectory(firstGen)
    // is-sticker without the is-cut generation marker → rebuilt from packed JSON.
    expect(html.match(/postcard-link-stamp is-sticker is-cut is-(?:perf|round|square)/g)).toHaveLength(2)
    expect(html).toContain('title="Song A"')
    // New inline seed carries the size band.
    expect(html.match(/--sticker-size:\d+px/g)).toHaveLength(2)
    // Idempotent once the pile wears the current generation marker.
    expect(injectPostcardDirectory(html).match(/postcard-link-stamp is-sticker is-cut/g)).toHaveLength(2)
  })

  it('replaces a baked stack script with the current one', () => {
    const html = injectPostcardDirectory(`<!doctype html><html><head></head><body>
      <div class="postcard-page">
        <div class="postcard-stack" id="postcard-stack">
          <div class="postcard-rig">
            <div class="postcard-stage"><div class="postcard">front</div></div>
            <article class="postcard-back"></article>
          </div>
        </div>
      </div>
      <script id="postcard-stack-script">(function(){/* stale generate-time copy */})();</script>
    </body></html>`)
    expect(html).not.toContain('stale generate-time copy')
    expect(html).toContain('rotateY(14deg)')
    expect(html.match(/id="postcard-stack-script"/g)).toHaveLength(1)
  })

  it('does not duplicate the stack when the document already has one', () => {
    const once = injectPostcardDirectory(buildPostcardHtml({
      title: 'Summer mix',
      urls: ['https://www.youtube.com/watch?v=1'],
    }))
    const again = injectPostcardDirectory(once)
    expect(again.match(/class="postcard-stack"/g)).toHaveLength(1)
    expect(again.match(/class="postcard-rig"/g)).toHaveLength(1)
    expect(again.match(/class="postcard-flip"/g)).toHaveLength(1)
    expect(again.match(/id="postcard-stack-script"/g)).toHaveLength(1)
  })
})
