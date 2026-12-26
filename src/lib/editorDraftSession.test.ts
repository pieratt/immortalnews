/**
 * @jest-environment jsdom
 */
import {
  clearEditorDraft,
  readEditorDraft,
  stashEditorDraft,
} from './editorDraftSession'

describe('editorDraftSession', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('round-trips prompt and html drafts per artifact', () => {
    stashEditorDraft('prompt', 'a1', 'hello prompt')
    stashEditorDraft('html', 'a1', '<html>hi</html>')
    stashEditorDraft('prompt', 'a2', 'other')

    expect(readEditorDraft('prompt', 'a1')).toBe('hello prompt')
    expect(readEditorDraft('html', 'a1')).toBe('<html>hi</html>')
    expect(readEditorDraft('prompt', 'a2')).toBe('other')
    expect(readEditorDraft('html', 'a2')).toBeNull()
  })

  it('clears drafts and ignores empty text', () => {
    stashEditorDraft('prompt', 'a1', 'keep me')
    stashEditorDraft('prompt', 'a1', '   ')
    expect(readEditorDraft('prompt', 'a1')).toBeNull()

    stashEditorDraft('html', 'a1', '<p>x</p>')
    clearEditorDraft('html', 'a1')
    expect(readEditorDraft('html', 'a1')).toBeNull()
  })
})
