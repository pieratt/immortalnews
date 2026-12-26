/** @jest-environment node */

import {
  __clearLiveMasterForTests,
  __setLiveMasterForTests,
} from './artifactMasterLive'
import {
  applyMasterShellToHtml,
  extractStyleBlock,
  masterShellContext,
  masterShellPath,
  readMasterShell,
} from './artifactShell'

describe('artifactShell', () => {
  afterEach(() => {
    __clearLiveMasterForTests()
  })

  it('extracts and reapplies a style block', () => {
    const html = '<!doctype html><html><head><style>.a{color:red}</style></head><body>hi</body></html>'
    const shell = '<style>.b{color:blue}</style>'
    const next = applyMasterShellToHtml(html, shell)
    expect(extractStyleBlock(next)).toContain('.b{color:blue}')
    expect(next).toContain('<body>hi</body>')
    expect(next).not.toContain('.a{color:red}')
  })

  it('builds a master shell context when a shell file exists', () => {
    const ctx = masterShellContext('page')
    // Seeded from the cleaned Surf index CSS in this repo.
    expect(ctx).toContain('MASTER STYLE SHELL')
    expect(ctx).toMatch(/player-index-row|\.surf-wrap|grid-template-columns/)
  })

  it('reads Primer shells from the live DB override', () => {
    __setLiveMasterForTests(
      'research',
      '# Article',
      '<style>.page .ledger { display: grid; }</style>',
    )
    expect(readMasterShell('research')).toContain('.ledger')
    const ctx = masterShellContext('research')
    expect(ctx).toContain('MASTER STYLE SHELL')
    expect(ctx).toContain('.ledger')
    expect(masterShellPath('research')).toMatch(/article\.shell\.html$/)
  })
})
