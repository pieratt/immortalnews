/** @jest-environment node */

import { detectSandImageIntent } from './sandImageIntent'

describe('detectSandImageIntent', () => {
  it('detects draw / make me an image phrasing', () => {
    expect(detectSandImageIntent('draw me a red bicycle in the rain')?.kind).toBe('image')
    expect(detectSandImageIntent('make me an image of a lighthouse')?.kind).toBe('image')
    expect(detectSandImageIntent('generate a picture of saturn')?.imagePrompt).toMatch(/saturn/i)
  })

  it('detects cover-art asks', () => {
    expect(
      detectSandImageIntent('generate an original cover that relates to this list of links'),
    ).toMatchObject({ kind: 'image' })
    expect(detectSandImageIntent('make cover art for this surf')?.kind).toBe('image')
  })

  it('defers to object templates (gallery / surf / etc.)', () => {
    expect(detectSandImageIntent('make a gallery of cats')).toBeNull()
    expect(detectSandImageIntent('create a new Surf of these links')).toBeNull()
  })

  it('ignores ordinary chat', () => {
    expect(detectSandImageIntent('what do you think about this?')).toBeNull()
    expect(detectSandImageIntent('draw conclusions from the data')).toBeNull()
  })

  it('does not treat a pasted image URL as a Flux cover ask', () => {
    expect(detectSandImageIntent(
      'change the cover to use this image please https://darla.com/cdn/shop/files/SeasonalEchoes.jpg?v=1759083124',
    )).toBeNull()
    expect(detectSandImageIntent(
      'use this image as the cover https://example.com/photo.png',
    )).toBeNull()
  })
})
