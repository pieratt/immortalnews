/** @jest-environment node */

import { rewriteArtifactTitleInHtml } from './artifactTitleRewrite'

describe('rewriteArtifactTitleInHtml', () => {
  it('updates <title> and .surf-title together', () => {
    const html = `<!doctype html><html><head><title>Old</title></head><body><h1 class="surf-title">Old</h1></body></html>`
    const next = rewriteArtifactTitleInHtml(html, 'Hard Launches!')
    expect(next).toContain('<title>Hard Launches!</title>')
    expect(next).toContain('<h1 class="surf-title">Hard Launches!</h1>')
    expect(next).not.toContain('>Old<')
  })

  it('escapes HTML in the new title', () => {
    const html = `<html><head><title>A</title></head><body><h1 class="surf-title">A</h1></body></html>`
    const next = rewriteArtifactTitleInHtml(html, 'A <B> & C')
    expect(next).toContain('<title>A &lt;B&gt; &amp; C</title>')
    expect(next).toContain('>A &lt;B&gt; &amp; C</h1>')
  })
})
