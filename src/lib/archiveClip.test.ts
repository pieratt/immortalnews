import { designateClipPool, looksLikeTextDocument, pickClipExpansionIds, pickClipExpansionIdsRelaxed, pickClipGridIds, rankClipNeighbors } from './archiveClip'
import { archiveBotProgramLine } from './archiveBot'

describe('archiveBotProgramLine', () => {
  it('prints remaining over total and the cadence', () => {
    expect(archiveBotProgramLine(3, 700, 'twice a day')).toBe('3/700, twice a day')
  })
})

describe('looksLikeTextDocument', () => {
  it('cuts a page of body text and keeps a smooth picture', () => {
    const width = 160
    const height = 220
    const page = Buffer.alloc(width * height, 245)
    for (let line = 0; line < 12; line++) {
      const y0 = 18 + line * 16
      for (let y = y0; y < y0 + 6; y++) {
        for (let x = 8; x < 152; x++) {
          if ((x + line) % 4 !== 0) page[y * width + x] = 25
        }
      }
    }
    expect(looksLikeTextDocument(page, width, height)).toBe(true)

    const photo = Buffer.alloc(width * height)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        photo[y * width + x] = Math.round((x / width) * 80 + (y / height) * 80 + 40)
      }
    }
    expect(looksLikeTextDocument(photo, width, height)).toBe(false)
  })
})

describe('designateClipPool', () => {
  it('takes the highest-scoring images per radio without duplicating a URL', () => {
    const rows = [
      { urlId: 1, handle: 'followsophia', score: 0.95, imageUrl: 'https://a.jpg' },
      { urlId: 2, handle: 'followsophia', score: 0.8, imageUrl: 'https://b.jpg' },
      { urlId: 3, handle: 'followsophia', score: 0.7, imageUrl: 'https://c.jpg' },
      { urlId: 1, handle: 'drstrangeloop', score: 0.99, imageUrl: 'https://a.jpg' },
      { urlId: 4, handle: 'drstrangeloop', score: 0.9, imageUrl: 'https://d.jpg' },
    ]
    const picked = designateClipPool(rows, ['followsophia', 'drstrangeloop', 'dienew'], 2)
    expect(picked.map(row => row.urlId)).toEqual([1, 2, 4])
  })
})

describe('pickClipGridIds', () => {
  it('takes the seed then nearest neighbors, preferring the same cluster', () => {
    const items = [
      { urlId: 1, embedding: [1, 0], cluster: 0 },
      { urlId: 2, embedding: [0.95, 0.05], cluster: 0 },
      { urlId: 3, embedding: [0.9, 0.1], cluster: 0 },
      { urlId: 5, embedding: [0.88, 0.12], cluster: 0 },
      { urlId: 6, embedding: [0.85, 0.15], cluster: 0 },
      { urlId: 4, embedding: [0, 1], cluster: 1 },
    ]
    expect(pickClipGridIds(1, 5, items)).toEqual([1, 2, 3, 5, 6])
  })

  it('returns empty when fewer than five visual neighbors', () => {
    expect(pickClipGridIds(1, 5, [
      { urlId: 1, embedding: [1, 0] },
      { urlId: 2, embedding: [0, 1] },
    ])).toEqual([])
  })
})

describe('rankClipNeighbors', () => {
  it('orders by cosine similarity', () => {
    const ranked = rankClipNeighbors([1, 0], [
      { urlId: 2, embedding: [0, 1] },
      { urlId: 3, embedding: [0.8, 0.2] },
    ])
    expect(ranked.map(row => row.urlId)).toEqual([3, 2])
  })
})

describe('pickClipExpansionIds', () => {
  it('takes nearest unused neighbors of the seed centroid', () => {
    const seeds = [
      { urlId: 1, embedding: [1, 0] },
      { urlId: 2, embedding: [0.98, 0.02] },
    ]
    const pool = [
      ...seeds,
      { urlId: 3, embedding: [0.9, 0.1] },
      { urlId: 4, embedding: [0.85, 0.15] },
      { urlId: 5, embedding: [0, 1] },
    ]
    expect(pickClipExpansionIds(seeds, pool, 2)).toEqual([3, 4])
  })

  it('includes far neighbors when the similarity floor is relaxed', () => {
    const seeds = [{ urlId: 1, embedding: [1, 0] }]
    const pool = [
      { urlId: 1, embedding: [1, 0] },
      { urlId: 2, embedding: [0, 1] },
    ]
    expect(pickClipExpansionIds(seeds, pool, 1)).toEqual([])
    expect(pickClipExpansionIds(seeds, pool, 1, 0)).toEqual([2])
    expect(pickClipExpansionIdsRelaxed(seeds, pool, 1)).toEqual([2])
  })
})
