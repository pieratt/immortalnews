/** @jest-environment node */

import { replaceMakerIntent } from './artifactMakerIntent'
import { buildPostcardHtml } from './postcardDocument'
import {
  appendPostcardBackgroundUrl,
  buildPostcardEditorIntent,
  confinePostcardBackgroundPrompt,
  extractPostcardBackgroundPrompt,
  extractPostcardImagesFromMessages,
  isPostcardBackgroundUrl,
  postcardBackgroundImageAsk,
  postcardEditorStateFromObject,
  shouldReusePostcardBackground,
} from './postcardEditor'

describe('postcard editor fields', () => {
  it('keeps a background prompt out of maker intent', () => {
    const intent = buildPostcardEditorIntent({
      title: 'Summer mix',
      comment: 'porch stack',
      links: 'https://www.youtube.com/watch?v=1\nhttps://open.spotify.com/track/a',
      background: 'sun-faded motel carpet, no type',
    })
    expect(intent).toContain('title: Summer mix')
    expect(intent).not.toContain('titleStyle:')
    expect(intent).toContain('description: porch stack')
    expect(intent).toContain('youtube.com/watch?v=1')
    expect(intent).toContain('background: sun-faded motel carpet, no type')
    expect(intent).not.toContain('Image:')
  })

  it('keeps a written prompt and hangs the generated URL off the end', () => {
    expect(appendPostcardBackgroundUrl(
      'sun-faded motel carpet',
      'https://res.cloudinary.com/demo/image/upload/cover.jpg',
    )).toBe('sun-faded motel carpet\n\nhttps://res.cloudinary.com/demo/image/upload/cover.jpg')
    expect(extractPostcardBackgroundPrompt(
      'sun-faded motel carpet\n\nhttps://res.cloudinary.com/demo/image/upload/old.jpg',
    )).toBe('sun-faded motel carpet')
    expect(buildPostcardEditorIntent({
      title: 'Summer mix',
      comment: '',
      links: 'https://www.youtube.com/watch?v=1',
      background: 'sun-faded motel carpet\n\nhttps://res.cloudinary.com/demo/image/upload/cover.jpg',
    })).toContain('Image: https://res.cloudinary.com/demo/image/upload/cover.jpg')
    expect(buildPostcardEditorIntent({
      title: 'Summer mix',
      comment: '',
      links: 'https://www.youtube.com/watch?v=1',
      background: 'sun-faded motel carpet\n\nhttps://res.cloudinary.com/demo/image/upload/cover.jpg',
    })).toContain('background: sun-faded motel carpet')
  })

  it('labels a background URL as the cover only', () => {
    const intent = buildPostcardEditorIntent({
      title: 'Summer mix',
      comment: '',
      links: 'https://www.youtube.com/watch?v=1',
      background: 'https://res.cloudinary.com/demo/image/upload/cover.jpg',
    })
    expect(intent).toContain('Image: https://res.cloudinary.com/demo/image/upload/cover.jpg')
    expect(intent).not.toContain('description:')
  })

  it('reads live title, comment, links, and cover from the object', () => {
    const html = buildPostcardHtml({
      title: 'Summer mix',
      description: 'porch stack',
      coverImageUrl: 'https://res.cloudinary.com/demo/image/upload/cover.jpg',
      urls: [
        'https://www.youtube.com/watch?v=1',
        'https://open.spotify.com/track/a',
      ],
    })
    expect(postcardEditorStateFromObject({
      title: 'Summer mix',
      html,
      prompt: '# Editable postcard design\n\n## Collection, title, and maker intent\n\nold note',
    })).toEqual({
      title: 'Summer mix',
      comment: 'porch stack',
      links: 'https://www.youtube.com/watch?v=1\nhttps://open.spotify.com/track/a',
      background: 'https://res.cloudinary.com/demo/image/upload/cover.jpg',
      signature: '- - - - - - - - - - - - - -\nwish you were here,\na friend',
      textColor: '',
      titleColor: '',
      cardColor: '',
      buttonColor: '',
    })
  })

  it('round-trips maker colors through intent lines', () => {
    const intent = buildPostcardEditorIntent({
      title: 'Summer mix',
      comment: '',
      links: 'https://www.youtube.com/watch?v=1',
      background: '',
      signature: '- - - - -\nxo',
      textColor: '#111111',
      cardColor: '#faf3e0',
      buttonColor: '#e63946',
    })
    expect(intent).toContain('textColor: #111111')
    expect(intent).toContain('cardColor: #faf3e0')
    expect(intent).toContain('buttonColor: #e63946')
    // The page is never maker-colored — no pageBackground line survives.
    expect(intent).not.toContain('pageBackground:')
    // Color lines come before the signature so its parser never eats them.
    expect(intent.indexOf('buttonColor:')).toBeLessThan(intent.indexOf('signature:'))
    expect(intent).toContain('signature:\n- - - - -\nxo')
    const state = postcardEditorStateFromObject({
      title: 'Summer mix',
      html: '',
      prompt: `# Editable postcard design\n\n## Collection, title, and maker intent\n\n${intent}`,
    })
    expect(state.textColor).toBe('#111111')
    expect(state.cardColor).toBe('#faf3e0')
    expect(state.buttonColor).toBe('#e63946')
    expect(state.signature).toBe('- - - - -\nxo')
    expect(state.background).toBe('')
  })

  it('prefers a locked per-card signature over the settings default', () => {
    const html = buildPostcardHtml({
      title: 'Summer mix',
      urls: ['https://www.youtube.com/watch?v=1'],
      signature: 'xo from the porch',
      signatureLocked: true,
    })
    expect(postcardEditorStateFromObject({
      title: 'Summer mix',
      html,
      defaultSignature: '- - - - - - - - - - - - - -\nwish you were here,\nDarla',
    }).signature).toBe('xo from the porch')
  })

  it('writes a custom signature into maker intent without eating the links', () => {
    const intent = buildPostcardEditorIntent({
      title: 'Summer mix',
      comment: '',
      links: 'https://www.youtube.com/watch?v=1',
      background: '',
      signature: '- - - - -\nxo',
    })
    expect(intent).toContain('signature:\n- - - - -\nxo')
    expect(intent).toContain('https://www.youtube.com/watch?v=1')
  })

  it('does not dump description, image, or links into the title field', () => {
    const state = postcardEditorStateFromObject({
      title: 'Plant Intelligence',
      html: '<p class="postcard-description">My description is this long sentence</p>',
      prompt: `# Editable postcard design

## Collection, title, and maker intent

title: Plant Intelligence

description: My description is this long sentence that goes on for a bit

Image: https://res.cloudinary.com/demo/image/upload/cover.jpg

https://www.youtube.com/watch?v=1
https://www.youtube.com/watch?v=2`,
    })
    expect(state.title).toBe('Plant Intelligence')
    expect(state.comment).toBe('My description is this long sentence')
    expect(state.background).toContain('https://res.cloudinary.com/demo/image/upload/cover.jpg')
  })

  it('restores a saved background prompt next to the cover URL', () => {
    const state = postcardEditorStateFromObject({
      title: 'Summer mix',
      html: '<img class="postcard-bg" src="https://res.cloudinary.com/demo/image/upload/cover.jpg" />',
      prompt: `## Collection, title, and maker intent

title: Summer mix

background: sun-faded motel carpet

Image: https://res.cloudinary.com/demo/image/upload/cover.jpg`,
    })
    expect(state.background).toBe(
      'sun-faded motel carpet\n\nhttps://res.cloudinary.com/demo/image/upload/cover.jpg',
    )
  })

  it('strips leaked title and description lines out of a background field', () => {
    expect(extractPostcardBackgroundPrompt(
      'title: Plant Intelligence\ndescription: a long sentence\n\ndusty amber light',
    )).toBe('dusty amber light')
    expect(postcardBackgroundImageAsk(
      'dusty amber light\nadd a ken burns effect\n\nhttps://res.cloudinary.com/demo/image/upload/cover.jpg',
    )).toBe('dusty amber light')
    expect(shouldReusePostcardBackground(
      'dusty amber light\nadd a ken burns effect\nhttps://res.cloudinary.com/demo/image/upload/cover.jpg',
      'https://res.cloudinary.com/demo/image/upload/cover.jpg',
      'dusty amber light',
    )).toBe(true)
  })

  it('reads prior chat images into background history', () => {
    const images = extractPostcardImagesFromMessages([
      { content: 'sun-faded motel carpet', createdAt: '2026-08-15T12:00:00.000Z' },
      {
        content: '![cover](https://res.cloudinary.com/demo/image/upload/wvrld/sand-posts/a.jpg)',
        createdAt: '2026-08-15T12:00:01.000Z',
      },
      {
        content: 'https://res.cloudinary.com/demo/image/upload/wvrld/sand-posts/b.jpg',
        createdAt: '2026-08-15T12:01:00.000Z',
      },
    ])
    expect(images.map(item => item.url)).toEqual([
      'https://res.cloudinary.com/demo/image/upload/wvrld/sand-posts/b.jpg',
      'https://res.cloudinary.com/demo/image/upload/wvrld/sand-posts/a.jpg',
    ])
    expect(images[1].prompt).toBe('sun-faded motel carpet')
    expect(extractPostcardImagesFromMessages([
      {
        content: 'title: Plant Intelligence\n\ndescription: a long sentence',
        createdAt: '2026-08-15T12:00:00.000Z',
      },
      {
        content: 'https://res.cloudinary.com/demo/image/upload/wvrld/sand-posts/c.jpg',
        createdAt: '2026-08-15T12:00:01.000Z',
      },
    ])[0].prompt).toBe('')
  })

  it('confines a background prompt to image treatment', () => {
    const brief = confinePostcardBackgroundPrompt('dusty amber light')
    expect(brief).toContain('dusty amber light')
    expect(brief).toContain('background treatment only')
    expect(brief).toContain('No text')
    expect(isPostcardBackgroundUrl('dusty amber light')).toBe(false)
    expect(isPostcardBackgroundUrl('https://example.com/x.jpg')).toBe(true)
  })

  it('replaces maker intent without touching the design wrapper', () => {
    const next = replaceMakerIntent(
      '# Editable postcard design\n\nKeep the sheen.\n\n## Collection, title, and maker intent\n\nold',
      'title: New\n\nhttps://a.com',
    )
    expect(next).toContain('# Editable postcard design')
    expect(next).toContain('Keep the sheen.')
    expect(next).toContain('title: New')
    expect(next).not.toContain('\nold')
  })
})
