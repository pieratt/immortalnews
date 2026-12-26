import {
  BATH,
  CHOICES,
  CORNER,
  DOG,
  DUCK,
  FUNERAL,
  JEEP,
  judge,
  linesOf,
  roomOf,
  ROOMS,
  round2,
  STREET,
  study,
  surplusOf,
  TASTEFUL_AT,
  THINGS,
  TUX,
  type Choice,
  type Line,
} from './scenes'

const reading = (c: Choice) => judge(linesOf(c))
const unmetNames = (c: Choice) => reading(c).unmet.map((i) => c.situation.intentions[i].name)
/** The choice's lines with one floor moved. */
const withFloor = (c: Choice, i: number, f: number): Line[] => linesOf(c).map((l, j) => (j === i ? { ...l, f } : l))

describe('the measure', () => {
  it('is the weighted surplus over the floors, as a share of the room above them', () => {
    // Surplus 0.5 × 0.4 + 0.5 × 0.1 = 0.25, of a room of 0.5 × 0.5 + 0.5 × 0.8 = 0.65.
    const r = judge([
      { w: 0.5, f: 0.5, s: 0.9 },
      { w: 0.5, f: 0.2, s: 0.3 },
    ])
    expect(r.unmet).toEqual([])
    expect(r.T).toBeCloseTo(0.25 / 0.65)
  })

  it('gives 0 to a choice that only just meets every floor, and calls it appropriate', () => {
    const r = judge(FUNERAL.intentions.map((it) => ({ w: it.w, f: it.f, s: it.f })))
    expect(r.T).toBeCloseTo(0)
    expect(r.verdict).toBe('appropriate')
  })

  it('gives 1 to a choice that could not be better', () => {
    expect(judge(FUNERAL.intentions.map((it) => ({ w: it.w, f: it.f, s: 1 }))).T).toBeCloseTo(1)
  })

  it('does not let surplus on one line buy back a miss on another', () => {
    const r = judge([
      { w: 0.9, f: 0.1, s: 1 },
      { w: 0.1, f: 0.5, s: 0.4 },
    ])
    expect(r.unmet).toEqual([1])
    expect(r.T).toBeNull()
    expect(r.verdict).toBe('tasteless')
  })

  it('ignores the floor of a line with nothing at stake', () => {
    const r = judge([
      { w: 1, f: 0.5, s: 0.6 },
      { w: 0, f: 0.9, s: 0 },
    ])
    expect(r.verdict).toBe('appropriate')
  })

  it('does not care what the weights add up to', () => {
    const c = study(FUNERAL, DOG)
    const doubled = linesOf(c).map((l) => ({ ...l, w: l.w * 2 }))
    expect(judge(doubled).T).toBeCloseTo(reading(c).T!)
  })

  it('has no answer when nothing is at stake', () => {
    expect(judge([{ w: 0, f: 0.5, s: 1 }]).verdict).toBeNull()
  })

  it('starts calling a choice tasteful at a half', () => {
    expect(TASTEFUL_AT).toBe(0.5)
    expect(judge([{ w: 1, f: 0.5, s: 0.75 }]).verdict).toBe('tasteful')
    expect(judge([{ w: 1, f: 0.5, s: 0.7 }]).verdict).toBe('appropriate')
  })

  it('averages the parts of a list, each weighted by its room', () => {
    // The street corner with its custom's floor lowered, so that nothing is missed,
    // split into the lines that came with the Jeep and the lines that arrived.
    const lines = withFloor(CORNER, 2, 0.1)
    const came = [lines[0], lines[3], lines[4]]
    const arrived = [lines[1], lines[2]]
    const T1 = judge(came).T!
    const T2 = judge(arrived).T!
    const R1 = roomOf(came)
    const R2 = roomOf(arrived)
    expect(judge(lines).T).toBeCloseTo((R1 * T1 + R2 * T2) / (R1 + R2))
    expect(surplusOf(lines) / roomOf(lines)).toBeCloseTo(judge(lines).T!)
  })
})

describe('the nine studies', () => {
  it('give every room weights that sum to 1', () => {
    for (const sit of [...ROOMS, STREET]) {
      expect(round2(sit.intentions.reduce((sum, it) => sum + it.w, 0))).toBe(1)
    }
  })

  it('take every thing into every room, and score every line', () => {
    for (const room of ROOMS) for (const thing of THINGS) expect(study(room, thing)).toBeDefined()
    for (const c of CHOICES) expect(c.s).toHaveLength(c.situation.intentions.length)
  })

  it('find, at a funeral, the duck tasteless, the tuxedo appropriate and the dog tasteful', () => {
    expect(unmetNames(study(FUNERAL, DUCK))).toEqual(['the bereaved', 'the dead', 'the custom'])
    expect(round2(reading(study(FUNERAL, TUX)).T!)).toBe(0.21)
    expect(reading(study(FUNERAL, TUX)).verdict).toBe('appropriate')
    expect(round2(reading(study(FUNERAL, DOG)).T!)).toBe(0.53)
    expect(reading(study(FUNERAL, DOG)).verdict).toBe('tasteful')
  })

  it('find, in a child’s bath, the duck tasteful, the tuxedo appropriate and the dog tasteless', () => {
    expect(round2(reading(study(BATH, DUCK)).T!)).toBe(0.73)
    expect(reading(study(BATH, DUCK)).verdict).toBe('tasteful')
    expect(round2(reading(study(BATH, TUX)).T!)).toBe(0.39)
    expect(reading(study(BATH, TUX)).verdict).toBe('appropriate')
    expect(unmetNames(study(BATH, DOG))).toEqual(['the parent', 'bedtime', 'the house'])
  })

  it('find, in a Jeep, the duck and the dog tasteful and the tuxedo tasteless', () => {
    expect(round2(reading(study(JEEP, DUCK)).T!)).toBe(0.79)
    expect(round2(reading(study(JEEP, DOG)).T!)).toBe(0.72)
    expect(reading(study(JEEP, DOG)).verdict).toBe('tasteful')
    expect(unmetNames(study(JEEP, TUX))).toEqual(['the trail'])
  })

  it('give every row and every column of Fig. 5 more than one verdict', () => {
    for (const thing of THINGS) {
      expect(new Set(ROOMS.map((room) => reading(study(room, thing)).verdict)).size).toBeGreaterThan(1)
    }
    for (const room of ROOMS) {
      expect(new Set(THINGS.map((thing) => reading(study(room, thing)).verdict)).size).toBeGreaterThan(1)
    }
  })

  it('make the dog and the tuxedo tasteless at a funeral whose custom’s floor is 0.7', () => {
    expect(judge(withFloor(study(FUNERAL, DOG), 2, 0.7)).verdict).toBe('tasteless')
    expect(judge(withFloor(study(FUNERAL, TUX), 2, 0.7)).verdict).toBe('tasteless')
  })
})

describe('the street corner', () => {
  it('keeps the floors of the lines that came with the Jeep', () => {
    for (const it of STREET.intentions) {
      const before = JEEP.intentions.find((j) => j.name === it.name)
      if (before) expect(it.f).toBe(before.f)
    }
  })

  it('gives the other owners less of the weight than the trail ride did', () => {
    const share = (sit: typeof JEEP) => sit.intentions.find((it) => it.name === 'other Jeep owners')!.w
    expect(share(STREET)).toBeLessThan(share(JEEP))
  })

  it('finds the same ducks tasteless, short of the custom’s floor', () => {
    expect(CORNER.thing).toBe(DUCK)
    expect(unmetNames(CORNER)).toEqual(['the custom'])
  })

  it('finds them merely appropriate, at 0.41, once that floor is lowered to 0.1', () => {
    const r = judge(withFloor(CORNER, 2, 0.1))
    expect(r.verdict).toBe('appropriate')
    expect(round2(r.T!)).toBe(0.41)
  })
})
