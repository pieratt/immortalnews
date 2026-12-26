import { oldeMemberGridSlots } from './oldeMembersGrid'
import { nextOldeDesk } from './oldeDeskLive'

describe('member window grid', () => {
  it('lays ten cards out as two rows of five on a desktop', () => {
    const slots = oldeMemberGridSlots(10, 1440, 900)
    expect(slots).toHaveLength(10)
    expect(slots[1].x).toBeGreaterThan(slots[0].x)
    expect(slots[1].y).toBe(slots[0].y)
    expect(slots[5].y).toBeGreaterThan(slots[0].y)
    expect(slots[5].x).toBe(slots[0].x)
    expect(slots[0].h).toBeGreaterThan(slots[0].w)
  })

  it('uses three columns on a phone', () => {
    const slots = oldeMemberGridSlots(6, 390, 800)
    expect(slots[3].y).toBeGreaterThan(slots[0].y)
    expect(slots[2].y).toBe(slots[0].y)
  })

  it('shrinks a tall pile so rows stay apart inside a short window', () => {
    const slots = oldeMemberGridSlots(10, 639, 734)
    const bottoms = slots.map(slot => slot.y + slot.h)
    expect(Math.max(...bottoms)).toBeLessThanOrEqual(734 - 20)
    const rows = [...new Set(slots.map(slot => slot.y))].sort((a, b) => a - b)
    expect(rows).toHaveLength(4)
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i] - rows[i - 1]).toBeGreaterThan(slots[0].h * 0.8)
    }
  })
})

describe('members desk toggle', () => {
  it('opens members over the current pile and closes back to it', () => {
    const open = nextOldeDesk({ desk: 'tweets', beneath: 'tweets' }, 'users')
    expect(open).toEqual({ desk: 'users', beneath: 'tweets' })
    expect(nextOldeDesk(open, 'users')).toEqual({ desk: 'tweets', beneath: 'tweets' })
  })

  it('a folder pick closes the layer onto that pile', () => {
    const open = nextOldeDesk({ desk: 'all', beneath: 'all' }, 'users')
    expect(nextOldeDesk(open, 'video')).toEqual({ desk: 'video', beneath: 'video' })
  })
})
