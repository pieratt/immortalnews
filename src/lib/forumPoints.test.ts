import {
  forumAnnounced,
  forumAnnounceSpan,
  forumAnnounceUntil,
  pressedForumPoint,
  tallyForumPoints,
} from './forumPoints'

describe('forum points', () => {
  it('tallies per post and marks the reader’s own', () => {
    const rows = [
      { postId: 1, userId: 'a' },
      { postId: 1, userId: 'b' },
      { postId: 2, userId: 'b' },
    ]
    expect(tallyForumPoints(rows, 'a')).toEqual({
      1: { count: 2, mine: true },
      2: { count: 1, mine: false },
    })
    expect(tallyForumPoints(rows, null)[1]).toEqual({ count: 2, mine: false })
  })

  it('a press gives a point, a second takes it back', () => {
    const given = pressedForumPoint({ count: 2, mine: false })
    expect(given).toEqual({ count: 3, mine: true })
    expect(pressedForumPoint(given)).toEqual({ count: 2, mine: false })
  })
})

describe('forum announcements', () => {
  const now = new Date('2026-12-14T12:00:00Z')

  it('knows its spans', () => {
    expect(forumAnnounceSpan('week')).toBe('week')
    expect(forumAnnounceSpan('year')).toBeNull()
    expect(forumAnnounceUntil('day', now).toISOString()).toBe('2026-12-15T12:00:00.000Z')
    expect(forumAnnounceUntil('week', now).toISOString()).toBe('2026-12-21T12:00:00.000Z')
    expect(forumAnnounceUntil('month', now).toISOString()).toBe('2027-01-13T12:00:00.000Z')
  })

  it('stops when its time is up', () => {
    expect(forumAnnounced('2026-12-15T00:00:00Z', now)).toBe(true)
    expect(forumAnnounced('2026-12-14T11:59:00Z', now)).toBe(false)
    expect(forumAnnounced(null, now)).toBe(false)
  })
})
