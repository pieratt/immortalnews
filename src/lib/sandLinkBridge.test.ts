/** @jest-environment node */

import { injectSandLinkBridge, sandLinkBridgeScript } from './sandLinkBridge'

describe('sand link bridge', () => {
  it('injects style and script before </head>', () => {
    const html = injectSandLinkBridge(
      '<!doctype html><html><head><title>x</title></head><body></body></html>',
      'art_123',
    )
    expect(html).toContain('data-sand-link-bridge')
    expect(html).toContain('art_123')
    expect(html.indexOf('data-sand-link-bridge')).toBeLessThan(html.indexOf('</head>'))
  })

  it('emits postMessage handlers for like, save, click, and page-nav', () => {
    const script = sandLinkBridgeScript('art_123')
    expect(script).toContain('sand:link-like')
    expect(script).toContain('sand:link-save')
    expect(script).toContain('sand:artifact-like')
    expect(script).toContain('sand:artifact-save')
    expect(script).toContain('optimisticArtifactToggle')
    expect(script).toContain('sand:artifact-reactions')
    expect(script).toContain('data-sand-artifact-like')
    expect(script).toContain('sand:link-click')
    expect(script).toContain('sand:page-nav')
    expect(script).toContain('navigatePages')
    expect(script).toContain('player-index-row')
    expect(script).toContain('ArrowLeft')
    expect(script).toContain('.like-count')
    expect(script).toContain('data-sand-leaderboard')
    expect(script).toContain('sand:state')
    expect(script).toContain('window.sand.state')
    expect(script).toContain('data-sand-increment')
    expect(script).toContain('data-sand-state')
    expect(script).toContain('then(stateValue)')
    expect(script).toContain('if (node.textContent === next) return')
    expect(script).toContain('incrementKey')
    expect(script).toContain(', true)')
    expect(script).toContain('/state')
    expect(script).toContain('pullState')
    expect(script).toContain('hostOrigin')
  })
})
