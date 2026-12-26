import { oldeFirstRowGhostCount, oldeFirstRowGhosts } from './oldeWallGhosts'

describe('oldeFirstRowGhosts', () => {
  const grid = { columns: 5, width: 515, gap: 3, colWidth: 100, aspect: 1 }

  it('fills an empty folder with one blank per column', () => {
    expect(oldeFirstRowGhostCount(0, 5)).toBe(5)
    const ghosts = oldeFirstRowGhosts({ ...grid, slots: [] })
    expect(ghosts.map(slot => slot.x)).toEqual([0, 103, 206, 309, 412])
    expect(ghosts.every(slot => slot.y === 0 && slot.width === 100 && slot.height === 100)).toBe(true)
  })

  it('fills only the open seats beside a short first row', () => {
    expect(oldeFirstRowGhostCount(1, 5)).toBe(4)
    const ghosts = oldeFirstRowGhosts({
      ...grid,
      slots: [{ x: 0, y: 0, height: 80, span: 1 }],
    })
    expect(ghosts).toHaveLength(4)
    expect(ghosts[0].x).toBe(103)
    expect(ghosts[3].x).toBe(412)
  })

  it('leaves a full row alone and fills the short row under it', () => {
    expect(oldeFirstRowGhostCount(6, 5)).toBe(0)
    const slots = [0, 1, 2, 3, 4].map(col => ({
      x: col * 103,
      y: 0,
      height: 100,
      span: 1,
    }))
    slots.push(
      { x: 0, y: 103, height: 100, span: 1 },
      { x: 103, y: 103, height: 100, span: 1 },
    )
    const ghosts = oldeFirstRowGhosts({ ...grid, slots })
    expect(ghosts.map(slot => [slot.x, slot.y])).toEqual([
      [206, 103],
      [309, 103],
      [412, 103],
    ])
    expect(ghosts.every(slot => slot.width === 100 && slot.height === 100)).toBe(true)
  })

  it('does not cover a card that still hangs into the row', () => {
    const ghosts = oldeFirstRowGhosts({
      ...grid,
      slots: [
        { x: 0, y: 0, height: 203, span: 1 },
        { x: 103, y: 103, height: 100, span: 1 },
      ],
    })
    expect(ghosts.some(slot => slot.x === 0 && slot.y === 103)).toBe(false)
    expect(ghosts.some(slot => slot.x === 206 && slot.y === 103)).toBe(true)
  })
})
