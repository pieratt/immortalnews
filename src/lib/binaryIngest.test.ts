import { parseBinaryKubrick } from './binaryClassify'
import { binaryCanonicalInstagramUrl, binaryCanonicalTweetUrl, binarySeedUrl, binarySourceFromUrl } from './binaryLab'
import { clustersFromNearest } from './archiveClip'

describe('parseBinaryKubrick', () => {
  it('keeps 0–1 scores and drops empty maps', () => {
    expect(parseBinaryKubrick({
      metric: { longform: 0.91, look: -1, instructions: 2 },
      psycho: { jung: 0.8, unknown: 0.9 },
      people: ['Jung', 12],
      author: 'C.G. Jung',
      work: 'Red Book',
      text: 'The privilege of a lifetime is to become who you truly are.',
    })).toEqual({
      metric: { longform: 0.91, instructions: 1 },
      psycho: { jung: 0.8 },
      people: ['Jung'],
      author: 'C.G. Jung',
      work: 'Red Book',
      text: 'The privilege of a lifetime is to become who you truly are.',
    })
  })

  it('returns null when nothing scored', () => {
    expect(parseBinaryKubrick({ metric: {}, psycho: {} })).toBeNull()
    expect(parseBinaryKubrick('nope')).toBeNull()
  })
})

describe('binary ingest urls', () => {
  it('canonicalizes a tweet permalink and files it as twitter', () => {
    expect(binaryCanonicalTweetUrl('https://twitter.com/paulg/status/123')).toBe('https://x.com/i/status/123')
    expect(binarySeedUrl('see https://x.com/paulg/status/123 wow', [], 'tok')).toBe('https://x.com/i/status/123')
    expect(binarySourceFromUrl('https://x.com/i/status/123')).toBe('twitter')
  })

  it('canonicalizes an instagram permalink and files it as instagram', () => {
    expect(binaryCanonicalInstagramUrl('https://www.instagram.com/nigo/p/AbC_12/')).toBe(
      'https://www.instagram.com/p/AbC_12/',
    )
    expect(binarySeedUrl('see https://www.instagram.com/reel/xyz789/ wow', [], 'tok')).toBe(
      'https://www.instagram.com/reel/xyz789/',
    )
    expect(binarySourceFromUrl('https://www.instagram.com/p/AbC_12/')).toBe('instagram')
  })

  it('keeps a named instagram carousel slide on the filed url', () => {
    expect(binaryCanonicalInstagramUrl('https://www.instagram.com/p/Ddtu7FBjkBh/?img_index=7')).toBe(
      'https://www.instagram.com/p/Ddtu7FBjkBh/?img_index=7',
    )
    expect(binarySeedUrl('https://www.instagram.com/p/Ddtu7FBjkBh/?img_index=7', [], 'tok')).toBe(
      'https://www.instagram.com/p/Ddtu7FBjkBh/?img_index=7',
    )
  })

  it('falls back to a pasted picture, then a note url', () => {
    expect(binarySeedUrl('no links', ['https://res.cloudinary.com/x/a.jpg'], 'tok')).toBe(
      'https://res.cloudinary.com/x/a.jpg',
    )
    expect(binarySeedUrl('just words', [], 'abc')).toBe('https://wvrld.com/binary/note/abc')
    expect(binarySourceFromUrl('https://wvrld.com/binary/note/abc')).toBe('user')
  })
})

describe('clustersFromNearest', () => {
  it('copies cluster ids from the closest CLIP neighbor', () => {
    expect(clustersFromNearest([1, 0], [
      { embedding: [0, 1], clusters: { followsophia: 3 } },
      { embedding: [0.9, 0.1], clusters: { followsophia: 1, dienew: 4 } },
    ])).toEqual({ followsophia: 1, dienew: 4 })
    expect(clustersFromNearest([1, 0], [])).toEqual({})
  })
})
