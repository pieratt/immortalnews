import {
  oldeGridBackAt,
  oldeGridFrontAt,
  oldeGridMovedId,
  oldeGridOrderStamps,
  oldeGridSortMs,
  oldeQuoteGridDesk,
  oldeQuoteMatchesGridDesk,
  parseOldeGridAt,
  serializeOldeGridAt,
  oldeSendBackDate,
} from './oldeGridOrder'

describe('oldeSendBackDate', () => {
  it('lands one second before the oldest sibling', () => {
    const current = new Date('2026-09-18T12:00:00.000Z')
    const oldest = new Date('2024-01-01T00:00:00.000Z')
    expect(oldeSendBackDate(oldest, current).toISOString()).toBe('2023-12-31T23:59:59.000Z')
  })

  it('steps behind itself when it is already last', () => {
    const current = new Date('2024-01-01T00:00:00.000Z')
    expect(oldeSendBackDate(null, current).toISOString()).toBe('2023-12-31T23:59:59.000Z')
    expect(oldeSendBackDate(current, current).toISOString()).toBe('2023-12-31T23:59:59.000Z')
  })
})

describe('oldeGridOrder', () => {
  it('reads ISO stamps and ignores unknown desks', () => {
    expect(parseOldeGridAt({
      images: '2026-10-09T12:00:00.000Z',
      nope: '2026-10-09T12:00:00.000Z',
    })).toEqual({ images: Date.parse('2026-10-09T12:00:00.000Z') })
  })

  it('files plain text on the Amazon desk', () => {
    expect(oldeQuoteGridDesk('words')).toBe('amazon')
    expect(oldeQuoteGridDesk('images')).toBe('images')
    expect(oldeQuoteMatchesGridDesk({ kind: 'words' }, 'amazon')).toBe(true)
    expect(oldeQuoteMatchesGridDesk({ kind: 'tweets' }, 'amazon')).toBe(false)
    expect(oldeQuoteMatchesGridDesk({ kind: 'tweets' }, 'tweets')).toBe(true)
  })

  it('falls back to chronology until a desk is pinned', () => {
    const created = Date.parse('2026-01-01T00:00:00.000Z')
    const pinned = Date.parse('2026-10-09T12:00:00.000Z')
    expect(oldeGridSortMs({ at: created, gridAt: {} }, 'images')).toBe(created)
    expect(oldeGridSortMs({ at: created, gridAt: { images: pinned } }, 'images')).toBe(pinned)
    expect(oldeGridSortMs({ at: created, gridAt: { images: pinned } }, 'music')).toBe(created)
  })

  it('keeps a later post in front of an earlier send-to-front', () => {
    const olderFront = oldeGridFrontAt(new Date('2026-10-09T12:00:00.000Z')).getTime()
    const posted = Date.parse('2026-10-09T12:00:05.000Z')
    const fronted = { at: Date.parse('2025-01-01T00:00:00.000Z'), gridAt: { images: olderFront } }
    const fresh = { at: posted, gridAt: {} }
    expect(oldeGridSortMs(fresh, 'images')).toBeGreaterThan(oldeGridSortMs(fronted, 'images'))
  })

  it('stamps a dragged folder from the front, one millisecond apart', () => {
    const stamps = oldeGridOrderStamps([9, 4, 9, 2], 1_000)
    expect([...stamps.entries()]).toEqual([
      [9, 1_000],
      [4, 999],
      [2, 998],
    ])
  })

  it('names the post a drag picked up', () => {
    expect(oldeGridMovedId([1, 2, 3, 4, 5], [4, 1, 2, 3, 5])).toBe(4)
    expect(oldeGridMovedId([1, 2, 3, 4, 5], [2, 3, 1, 4, 5])).toBe(1)
    expect(oldeGridMovedId([1, 2, 3], [1, 3, 2])).toBe(3)
    expect(oldeGridMovedId([1, 2, 3], [1, 2, 3])).toBe(null)
    expect(oldeGridMovedId([1, 2, 3, 4], [3, 4, 1, 2])).toBe(3)
  })

  it('writes only the touched desk back as ISO', () => {
    const at = oldeGridBackAt(
      new Date('2024-01-01T00:00:00.000Z'),
      new Date('2026-09-18T12:00:00.000Z'),
    )
    expect(serializeOldeGridAt({ images: at.getTime() })).toEqual({
      images: '2023-12-31T23:59:59.000Z',
    })
  })
})
