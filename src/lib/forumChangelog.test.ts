import { FORUM_CHANGELOG, forumChangeDay, forumChangesNews } from './forumChangelog'

describe('FORUM_CHANGELOG', () => {
  it('runs newest first, one entry a day, each with something in it', () => {
    const dates = FORUM_CHANGELOG.map(change => change.date)
    expect([...dates].sort().reverse()).toEqual(dates)
    expect(new Set(dates).size).toBe(dates.length)
    for (const change of FORUM_CHANGELOG) {
      expect(change.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(change.items.length).toBeGreaterThan(0)
    }
  })
})

describe('forumChangeDay', () => {
  it('prints the day it says, whatever the time zone', () => {
    expect(forumChangeDay('2026-12-04')).toBe('Dec 4, 2026')
  })
})

describe('forumChangesNews', () => {
  it('is news until the newest day has been seen', () => {
    expect(forumChangesNews(null, '2026-12-17')).toBe(true)
    expect(forumChangesNews('2026-12-15', '2026-12-17')).toBe(true)
    expect(forumChangesNews('2026-12-17', '2026-12-17')).toBe(false)
  })
})
