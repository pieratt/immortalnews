import { IMMORTAL_ON_THIS_DATE, immortalOnThisDate } from './immortalFacts'

describe('immortalOnThisDate', () => {
  it('reads the line for a day by its month and day', () => {
    expect(immortalOnThisDate('2026-12-26')).toMatch(/^On this date in 1606, Shakespeare/)
    expect(immortalOnThisDate('2031-12-26')).toBe(immortalOnThisDate('2026-12-26'))
  })

  it('has nothing to say on a day with no line', () => {
    expect(immortalOnThisDate('2026-07-04')).toBeNull()
  })

  it('keeps every line a sentence that reads on from the year', () => {
    for (const [key, fact] of Object.entries(IMMORTAL_ON_THIS_DATE)) {
      expect(key).toMatch(/^\d{2}-\d{2}$/)
      expect(fact.text).toMatch(/\.$/)
    }
  })
})
