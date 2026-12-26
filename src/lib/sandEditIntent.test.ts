/** @jest-environment node */

import {
  editSourcesMatch,
  parseArtifactEditProposal,
} from './artifactEditProposal'
import { detectSandEditIntent } from './sandEditIntent'

describe('detectSandEditIntent', () => {
  it('detects explicit Prompt and HTML revision requests on objects', () => {
    expect(
      detectSandEditIntent('update the prompt to require primary sources', { hasObject: true }),
    ).toEqual({ target: 'prompt' })
    expect(
      detectSandEditIntent('change the HTML so every card is square', { hasObject: true }),
    ).toEqual({ target: 'html' })
    expect(
      detectSandEditIntent('fix the CSS spacing in this page', { hasObject: true }),
    ).toEqual({ target: 'html' })
  })

  it('detects build/publish/create Prompt authoring requests', () => {
    expect(
      detectSandEditIntent('can you please build and publish a new prompt for this', {
        hasObject: true,
      }),
    ).toEqual({ target: 'prompt' })
    expect(
      detectSandEditIntent('create a new prompt.md from our conversation', { hasObject: true }),
    ).toEqual({ target: 'prompt' })
    expect(
      detectSandEditIntent('write me a revised HTML for this object', { hasObject: true }),
    ).toEqual({ target: 'html' })
    expect(
      detectSandEditIntent('draft a prompt that requires primary sources', { hasObject: true }),
    ).toEqual({ target: 'prompt' })
  })

  it('does not intercept ordinary chat or non-object posts', () => {
    expect(detectSandEditIntent('what does this prompt mean?', { hasObject: true })).toBeNull()
    expect(detectSandEditIntent('update this interface', { hasObject: true })).toBeNull()
    expect(detectSandEditIntent('rewrite the HTML', { hasObject: false })).toBeNull()
    // Product object templates use other words; do not steal "make a Primer".
    expect(detectSandEditIntent('make a Primer of this', { hasObject: true })).toBeNull()
  })
})

describe('parseArtifactEditProposal', () => {
  it('accepts the persisted proposal shape', () => {
    expect(parseArtifactEditProposal(JSON.stringify({
      version: 1,
      target: 'prompt',
      instruction: 'Make it concise',
      summary: 'Shortened the Overview and dropped duplicate rules.',
      source: '# Revised',
      baseRevisionId: 'revision-1',
    }))).toEqual({
      version: 1,
      target: 'prompt',
      instruction: 'Make it concise',
      summary: 'Shortened the Overview and dropped duplicate rules.',
      source: '# Revised',
      baseRevisionId: 'revision-1',
    })
  })

  it('rejects arbitrary chat content', () => {
    expect(parseArtifactEditProposal('hello')).toBeNull()
    expect(parseArtifactEditProposal('{"version":1,"target":"css"}')).toBeNull()
  })
})

describe('editSourcesMatch', () => {
  it('ignores trailing whitespace and CRLF differences', () => {
    expect(editSourcesMatch('hello\r\nworld  \n', 'hello\nworld')).toBe(true)
    expect(editSourcesMatch('hello', 'hello!')).toBe(false)
  })
})
