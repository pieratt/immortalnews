/** @jest-environment node */

jest.mock('@/lib/ai/gateway', () => ({ generateAI: jest.fn() }))

import {
  artifactHasCoverMotion,
  coverPromptIsImageLed,
  defaultCardHtml,
  preferredCoverImageUrl,
} from './artifactCard'
import {
  cardPromptForbidsText,
  cardRebuildSystemPrompt,
  cardSurgicalSystemPrompt,
  heuristicCardDelta,
  visibleCardText,
} from './artifactCardGenerate'

const existingHtml = '<!doctype html><html><body><div>face</div></body></html>'

describe('heuristicCardDelta', () => {
  it('rebuilds when the prompt asks for 3D / bevel / whole-card identity', () => {
    expect(
      heuristicCardDelta({
        previousPrompt: 'make a TAP ME cover',
        nextPrompt: 'make the cover look like a giant TAP ME button with 3d bevel effects',
        previousHtml: existingHtml,
      })?.mode,
    ).toBe('rebuild')

    expect(
      heuristicCardDelta({
        previousPrompt: 'red square with TAP ME',
        nextPrompt: 'no avatar no image just TAP ME, the whole card itself should look like one button',
        previousHtml: existingHtml,
      })?.mode,
    ).toBe('rebuild')
  })

  it('still allows surgical for small local tweaks', () => {
    // Falls through to classifier (null) — not forced rebuild.
    expect(
      heuristicCardDelta({
        previousPrompt: 'Make a red square face that says TAP ME in white.',
        nextPrompt: 'Make a red square face that says TAP ME in white, slightly larger type.',
        previousHtml: existingHtml,
      }),
    ).toBeNull()
  })

  it('treats a new Image URL as a surgical asset swap', () => {
    expect(heuristicCardDelta({
      previousPrompt: 'No text\nImage: https://example.com/old.jpg',
      nextPrompt: 'No text\nImage: https://example.com/new.jpg',
      previousHtml: existingHtml,
    })).toMatchObject({
      mode: 'surgical',
      reason: 'Prompt replaces the cover image.',
    })
  })
})

describe('preferredCoverImageUrl', () => {
  it('prefers a newly pasted image over the one already in HTML', () => {
    expect(preferredCoverImageUrl({
      prompt: [
        '3:2 postcard cover — the same postcard face as the object, shrunk, no title.',
        'Image: https://old.example/cover.jpg',
        'Image: https://darla.com/cdn/shop/files/SeasonalEchoes.jpg?v=1759083124',
      ].join('\n'),
      previousPrompt: 'Image: https://old.example/cover.jpg',
      existingCover: 'https://old.example/cover.jpg',
    })).toBe('https://darla.com/cdn/shop/files/SeasonalEchoes.jpg?v=1759083124')
  })

  it('uses the last Image: line when the prompt was rewritten', () => {
    expect(preferredCoverImageUrl({
      prompt: 'Image: https://new.example/photo.png',
      previousPrompt: 'Image: https://old.example/cover.jpg',
      existingCover: 'https://old.example/cover.jpg',
    })).toBe('https://new.example/photo.png')
  })

  it('reads an Image label when the URL is on the next line', () => {
    expect(preferredCoverImageUrl({
      prompt: 'Image:\nhttps://d2w9rnfcy7mm78.cloudfront.net/38409360/original_dc13fd756acb47f5a625ac4e6476cef5.jpg',
      previousPrompt: '',
      existingCover: 'https://res.cloudinary.com/demo/old.jpg',
    })).toBe('https://d2w9rnfcy7mm78.cloudfront.net/38409360/original_dc13fd756acb47f5a625ac4e6476cef5.jpg')
  })
})

describe('coverPromptIsImageLed', () => {
  it('treats a lone Image URL as a factory cover, not an AI redesign', () => {
    expect(coverPromptIsImageLed(
      'Image:\nhttps://d2w9rnfcy7mm78.cloudfront.net/38409360/original_dc13fd756acb47f5a625ac4e6476cef5.jpg',
    )).toBe(true)
    expect(coverPromptIsImageLed([
      '3:2 postcard cover — the same postcard face as the object, shrunk, no title.',
      'Same background, outline, and sheen as the large card. No title, avatar, or buttons.',
      'Image: https://example.com/cover.jpg',
    ].join('\n'))).toBe(true)
    expect(coverPromptIsImageLed(
      'Make the cover look like a giant TAP ME button with 3d bevel effects',
    )).toBe(false)
  })
})

describe('derived cover motion', () => {
  it('carries object pan/zoom motion into an unspecialized cover', () => {
    expect(artifactHasCoverMotion(`
      @keyframes gentle-pan { from { transform: scale(1) } to { transform: scale(1.1) translateX(-3%) } }
    `)).toBe(true)
    const html = defaultCardHtml({
      title: 'Environmental Music',
      type: 'page',
      coverImageUrl: 'https://example.com/cover.jpg',
      animatedCover: true,
    })
    expect(html).toContain('sand-cover-drift')
    expect(html).toContain('animation: sand-cover-drift 14s')
  })
})

describe('AI cover instructions', () => {
  it('asks both generation modes to implement nuanced motion as CSS', () => {
    for (const prompt of [cardRebuildSystemPrompt(), cardSurgicalSystemPrompt()]) {
      expect(prompt).toContain('natural-language motion instructions')
      expect(prompt).toContain('pan direction/path')
      expect(prompt).toContain('Never wrap the current document')
      expect(prompt).not.toContain('viewport is a square')
    }
  })

  it('detects a visible-text violation without mistaking CSS for copy', () => {
    expect(cardPromptForbidsText('Please use the image with no text.')).toBe(true)
    expect(visibleCardText(
      '<!doctype html><html><style>.x{display:block}</style><body><div>OPEN</div></body></html>',
    )).toBe('OPEN')
    expect(visibleCardText(
      '<!doctype html><html><body><img src="cover.jpg" alt="" /></body></html>',
    )).toBe('')
  })
})
