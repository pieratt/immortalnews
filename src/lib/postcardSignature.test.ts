import {
  applyPostcardSignature,
  defaultPostcardSignature,
  resolvePostcardSignature,
  sanitizePostcardSignature,
} from './postcardSignature'

describe('postcard signature', () => {
  it('builds the default wish-you-were-here block', () => {
    expect(defaultPostcardSignature('Darla')).toBe(
      '- - - - - - - - - - - - - -\nwish you were here,\nDarla',
    )
  })

  it('strips tags and keeps emoji', () => {
    expect(sanitizePostcardSignature('<img src="x">hello ✉️')).toBe('hello ✉️')
  })

  it('falls back to the default when empty', () => {
    expect(resolvePostcardSignature('   ', 'Sam')).toContain('wish you were here,')
    expect(resolvePostcardSignature('   ', 'Sam')).toContain('Sam')
  })

  it('injects or replaces the signature on a postcard back', () => {
    const source = '<div class="postcard-back-note"><p class="postcard-description">hi</p></div><div class="postcard-back-index">'
    const once = applyPostcardSignature(source, 'xo')
    expect(once).toContain('<p class="postcard-signature">xo</p>')
    expect(applyPostcardSignature(once, 'later')).toContain('<p class="postcard-signature">later</p>')
    expect(applyPostcardSignature(once, 'later')).not.toContain('>xo</p>')
  })

  it('leaves a per-card signature alone when settings change', () => {
    const locked = '<p class="postcard-signature" data-postcard-signature="local">xo from the porch</p>'
    expect(applyPostcardSignature(locked, 'wish you were here,')).toBe(locked)
  })
})
