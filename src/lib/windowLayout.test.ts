/** @jest-environment jsdom */

import { getWindowPosition, updateWindowPosition } from './windowLayout'

describe('windowLayout', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('returns nothing until a window has been placed', () => {
    expect(getWindowPosition('about')).toBeUndefined()
  })

  it('round-trips size, place, and collapse without wiping sibling keys', () => {
    window.localStorage.setItem('wvrld-modal-state', JSON.stringify({ nightMode: false }))
    updateWindowPosition('about', { x: 80, y: 120, w: 640, h: 420, collapsed: false })
    expect(getWindowPosition('about')).toEqual({
      x: 80,
      y: 120,
      w: 640,
      h: 420,
      collapsed: false,
    })
    expect(JSON.parse(window.localStorage.getItem('wvrld-modal-state') || '{}').nightMode).toBe(false)
  })

  it('ignores leftover non-layout keys on the same store', () => {
    window.localStorage.setItem('wvrld-modal-state', JSON.stringify({ about: { x: 1 } }))
    expect(getWindowPosition('about')).toBeUndefined()
  })
})
