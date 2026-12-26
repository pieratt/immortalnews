import {
  BARE,
  CHOICES,
  CORNER,
  CURB,
  DOG,
  DUCK,
  FOUR,
  FUNERAL,
  INSIDER,
  JEEP,
  LISTED,
  linesOf,
  LOVED,
  OUTSIDER,
  PLAIN,
  pTaste,
  LAYERS,
  order,
  ROOMS,
  round2,
  STREET,
  STUDIES,
  study,
  THINGS,
  TUX,
  UNDUCKED,
  type Choice,
  type Line,
} from './scenes'

const p = (c: Pick<Choice, 'situation' | 'does'>) => round2(pTaste(linesOf(c))!)
const shares = (lines: { share: number }[]) => lines.reduce((sum, l) => sum + l.share, 0)

describe('p(taste)', () => {
  it('is each share times how well the choice does by that part, added up', () => {
    const lines: Line[] = [
      { share: 0.4, does: 0.5 },
      { share: 0.3, does: 0.7 },
      { share: 0.2, does: 0.6 },
      { share: 0.1, does: 0.4 },
    ]
    expect(pTaste(lines)).toBeCloseTo(0.2 + 0.21 + 0.12 + 0.04)
  })

  it('is 0 for a choice that does wrong by everything, and 1 for one that could not be better', () => {
    expect(pTaste(FUNERAL.parts.map((part) => ({ share: part.share, does: 0 })))).toBeCloseTo(0)
    expect(pTaste(FUNERAL.parts.map((part) => ({ share: part.share, does: 1 })))).toBeCloseTo(1)
  })

  it('counts shares as shares of their own total, so a half-edited table still answers', () => {
    const lines = linesOf(study(FUNERAL, DOG))
    expect(pTaste(lines.map((l) => ({ ...l, share: l.share * 3 })))).toBeCloseTo(pTaste(lines)!)
  })

  it('has no answer for a situation that is for nothing', () => {
    expect(pTaste([])).toBeNull()
    expect(pTaste([{ share: 0, does: 1 }])).toBeNull()
  })

  // Why the bigger situation wins: the number is the average of the near parts and the far ones.
  it('is the average of any parts and the rest, each counted by its share', () => {
    const lines = linesOf(CORNER)
    const came = lines.slice(0, 3)
    const arrived = lines.slice(3)
    const mixed = (shares(came) * pTaste(came)! + shares(arrived) * pTaste(arrived)!) / shares(lines)
    expect(pTaste(lines)).toBeCloseTo(mixed)
  })
})

describe('the nine tries', () => {
  it('splits every situation into shares that add up to 1', () => {
    for (const sit of [...LISTED, STREET]) expect(shares(sit.parts)).toBeCloseTo(1)
  })

  it('tries every thing in every situation, with a guess for every part', () => {
    expect(STUDIES).toHaveLength(ROOMS.length * THINGS.length)
    for (const room of ROOMS) for (const thing of THINGS) expect(study(room, thing)).toBeDefined()
    for (const c of CHOICES) {
      expect(c.does).toHaveLength(c.situation.parts.length)
      for (const v of c.does) {
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(1)
      }
    }
  })

  it('gives the numbers the page prints', () => {
    expect(ROOMS.map((room) => THINGS.map((thing) => p(study(room, thing))))).toEqual([
      [0.12, 0.57, 0.67],
      [0.84, 0.55, 0.36],
      [0.88, 0.28, 0.76],
    ])
  })

  it('puts the golden retriever above the tuxedo at a funeral, though tradition prefers the tuxedo', () => {
    const tradition = FUNERAL.parts.findIndex((part) => part.name === 'tradition')
    const tux = study(FUNERAL, TUX)
    const dog = study(FUNERAL, DOG)
    expect(tux.does[tradition]).toBeGreaterThan(dog.does[tradition])
    expect(p(dog)).toBeGreaterThan(p(tux))
  })

  it('never makes the tuxedo the best choice', () => {
    for (const room of ROOMS) {
      const best = Math.max(...THINGS.map((thing) => p(study(room, thing))))
      expect(p(study(room, TUX))).toBeLessThan(best)
    }
  })

  it('moves every thing by at least a quarter between its best situation and its worst', () => {
    for (const thing of THINGS) {
      const ps = ROOMS.map((room) => p(study(room, thing)))
      expect(Math.max(...ps) - Math.min(...ps)).toBeGreaterThanOrEqual(0.25)
    }
  })
})

describe('the Jeep, parked downtown', () => {
  const trail = study(JEEP, DUCK)
  const came = STREET.parts.filter((part) => JEEP.parts.some((was) => was.name === part.name))

  it('keeps the numbers of the parts that came along', () => {
    expect(came.map((part) => part.name)).toEqual(['the thing itself', 'the owner', 'Jeep culture'])
    for (const part of came) {
      const before = trail.does[JEEP.parts.findIndex((was) => was.name === part.name)]
      expect(CORNER.does[STREET.parts.indexOf(part)]).toBe(before)
    }
  })

  it('makes Jeep culture a smaller part, beside a bigger culture', () => {
    const share = (sit: typeof JEEP, name: string) => sit.parts.find((part) => part.name === name)!.share
    expect(share(STREET, 'Jeep culture')).toBeLessThan(share(JEEP, 'Jeep culture'))
    expect(share(STREET, 'city manners')).toBeGreaterThan(share(STREET, 'Jeep culture'))
  })

  it('takes the ducks from 0.88 to 0.47', () => {
    expect(p(trail)).toBe(0.88)
    expect(p(CORNER)).toBe(0.47)
  })

  it('gets them to 0.53 if strangers do not mind either way', () => {
    const strangers = STREET.parts.findIndex((part) => part.name === 'strangers')
    expect(p({ ...CORNER, does: CORNER.does.map((v, i) => (i === strangers ? 0.5 : v)) })).toBe(0.53)
  })
})

describe('the six layers', () => {
  const all = [...LISTED, STREET]

  it('are in every situation, listed from the thing itself outward', () => {
    for (const sit of all) {
      const layers = sit.parts.map((part) => part.layer)
      expect([...new Set(layers)]).toEqual(LAYERS.map((_, i) => i))
      expect(layers).toEqual([...layers].sort((a, b) => a - b))
    }
  })

  it('always get some share', () => {
    for (const sit of all) for (const part of sit.parts) expect(part.share).toBeGreaterThan(0)
  })

  it('can hold more than one part: a funeral has three humans', () => {
    expect(FUNERAL.parts.filter((part) => part.layer === 1).map((part) => part.name)).toEqual([
      'the family',
      'the dead',
      'you',
    ])
  })

  it('let a thing keep how good it is of its kind wherever it goes', () => {
    for (const thing of THINGS) {
      const own = CHOICES.filter((c) => c.thing === thing).map((c) => c.does[0])
      expect(new Set(own).size).toBe(1)
    }
  })

  it('keep the written-out sum in whole hundredths', () => {
    for (const l of linesOf(study(FUNERAL, TUX))) expect(l.share * l.does * 100).toBeCloseTo(Math.round(l.share * l.does * 100))
  })
})

describe('the order parts are drawn in', () => {
  const shares = FUNERAL.parts.map((part) => part.share)

  it('by weight, puts the biggest share first and never gets wider to the right', () => {
    const sorted = order(shares, 'weight').map((i) => shares[i])
    expect(FUNERAL.parts[order(shares, 'weight')[0]].name).toBe('the family')
    expect(sorted).toEqual([...sorted].sort((a, b) => b - a))
  })

  it('by weight, keeps equal shares in nesting order', () => {
    expect(order([0.1, 0.3, 0.1, 0.3], 'weight')).toEqual([1, 3, 0, 2])
  })

  it('by nesting, leaves them as listed', () => {
    expect(order(shares, 'nest')).toEqual(shares.map((_, i) => i))
  })
})

describe('one duck, four times', () => {
  const hundredths = (c: Choice) => linesOf(c).map((l) => l.share * l.does * 100)

  it('gives the four numbers of Fig. 1', () => {
    expect(FOUR.map(p)).toEqual([0.12, 0.61, 0.35, 0.71])
  })

  it('keeps the funeral, its split and the duck the same when the dead loved ducks', () => {
    expect(LOVED.situation).toBe(PLAIN.situation)
    expect(LOVED.does[0]).toBe(PLAIN.does[0])
    const dead = FUNERAL.parts.findIndex((part) => part.name === 'the dead')
    expect(LOVED.does[dead]).toBe(1)
  })

  it('splits your street into the six layers, with shares that add up to 1', () => {
    expect(round2(shares(CURB.parts))).toBe(1)
    expect([...new Set(CURB.parts.map((part) => part.layer))]).toEqual([0, 1, 2, 3, 4, 5])
    for (const part of CURB.parts) expect(part.share).toBeGreaterThan(0)
  })

  it('makes you the biggest part of your street, and a small part of a funeral', () => {
    const you = (parts: typeof CURB.parts) => parts.find((part) => part.name === 'you')!.share
    expect(you(CURB.parts)).toBe(Math.max(...CURB.parts.map((part) => part.share)))
    expect(you(FUNERAL.parts)).toBe(Math.min(...FUNERAL.parts.map((part) => part.share)))
  })

  it('changes only your own number between the two judges', () => {
    const you = CURB.parts.findIndex((part) => part.name === 'you')
    INSIDER.does.forEach((does, i) => {
      if (i !== you) expect(does).toBe(OUTSIDER.does[i])
    })
    expect(OUTSIDER.does[you]).toBeLessThan(INSIDER.does[you])
  })

  it('gets a judge who learns what the duck means, and half likes it, to 0.51', () => {
    const you = CURB.parts.findIndex((part) => part.name === 'you')
    expect(p({ situation: CURB, does: OUTSIDER.does.map((does, i) => (i === you ? 0.5 : does)) })).toBe(0.51)
  })

  it('gives no duck at all a middling number in both places', () => {
    expect([BARE, UNDUCKED].map(p)).toEqual([0.52, 0.56])
  })

  it('puts the duck below no duck when its reason is not seen, and above it when it is', () => {
    expect(p(PLAIN)).toBeLessThan(p(BARE))
    expect(p(LOVED)).toBeGreaterThan(p(BARE))
    expect(p(OUTSIDER)).toBeLessThan(p(UNDUCKED))
    expect(p(INSIDER)).toBeGreaterThan(p(UNDUCKED))
  })

  it('keeps every written-out sum in whole hundredths', () => {
    for (const c of [...FOUR, BARE, UNDUCKED]) for (const n of hundredths(c)) expect(Math.abs(n - Math.round(n))).toBeLessThan(1e-9)
  })
})
