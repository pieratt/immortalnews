import { describe, expect, it } from 'vitest'
import {
  extractArtifactPreviewImage,
  extractArtifactPreviewImages,
} from './artifactPreviewImage'

describe('extractArtifactPreviewImages', () => {
  it('returns unique http(s) img srcs in order, capped', () => {
    expect(extractArtifactPreviewImages(`
      <p>hi</p>
      <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" />
      <img src="https://res.cloudinary.com/demo/image/upload/a.jpg" alt="x" />
      <img src="https://example.com/b.jpg" />
      <img src="https://res.cloudinary.com/demo/image/upload/a.jpg" />
      <img src="https://example.com/c.jpg" />
      <img src="https://example.com/d.jpg" />
      <img src="https://example.com/e.jpg" />
      <img src="https://example.com/f.jpg" />
    `, 5)).toEqual([
      'https://res.cloudinary.com/demo/image/upload/a.jpg',
      'https://example.com/b.jpg',
      'https://example.com/c.jpg',
      'https://example.com/d.jpg',
      'https://example.com/e.jpg',
    ])
  })

  it('returns an empty list when there is no usable image', () => {
    expect(extractArtifactPreviewImages('<div>no images</div>')).toEqual([])
    expect(extractArtifactPreviewImages(null)).toEqual([])
  })
})

describe('extractArtifactPreviewImage', () => {
  it('returns the first http(s) img src', () => {
    expect(extractArtifactPreviewImage(`
      <img src="https://example.com/first.jpg" />
      <img src="https://example.com/second.jpg" />
    `)).toBe('https://example.com/first.jpg')
  })
})
