import { oldeFollowPeek, oldePeekPlacement, oldePeekSideFromRect } from './oldePeek'

describe('oldePeekSideFromRect', () => {
  const width = window.innerWidth

  it('opens the peek on the right when the image sits in the left half of the viewport', () => {
    expect(oldePeekSideFromRect({ left: 40, width: 120 })).toBe('right')
  })

  it('opens the peek on the left when the image sits in the right half of the viewport', () => {
    expect(oldePeekSideFromRect({ left: width - 160, width: 120 })).toBe('left')
  })
})

describe('oldePeekPlacement', () => {
  it('keeps the same horizontal transform when the cursor crosses the midline', () => {
    const left = oldePeekPlacement(80, 80, 'right')
    const right = oldePeekPlacement(window.innerWidth - 80, 80, 'right')
    expect(left.transform).toBe(right.transform)
    expect(left.transform).toContain('24px')
    expect(left.transform).not.toContain('-100%')
  })

  it('hangs the peek to the left of the cursor when the locked side is left', () => {
    const at = oldePeekPlacement(80, 80, 'left')
    expect(at.transform).toContain('calc(-100% - 24px)')
  })

  it('keeps a full-size overlay when the cursor is near a viewport edge', () => {
    const top = oldePeekPlacement(200, 20, 'right')
    const bottom = oldePeekPlacement(200, window.innerHeight - 20, 'right')
    const mid = oldePeekPlacement(200, window.innerHeight / 2, 'right')
    expect(top.maxHeight).toBe(mid.maxHeight)
    expect(bottom.maxHeight).toBe(mid.maxHeight)
    expect(top.maxHeight).toBeGreaterThanOrEqual(240)
  })
})

describe('oldeFollowPeek', () => {
  it('does not read a DOM event target — only the snapshot box', () => {
    const at = oldeFollowPeek(80, 80, { left: 40, width: 120 })
    expect(at.side).toBe('right')
    expect(oldeFollowPeek(900, 80, { left: 40, width: 120 }, 'right').side).toBe('right')
  })
})
