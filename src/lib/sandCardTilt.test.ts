import {
  nextSandCardTilt,
  randomSandCardTilt,
  SAND_CARD_TILT_BANDS,
  SAND_CARD_TILT_MAX_DEG,
  SAND_CARD_TILT_MIN_DEG,
} from './sandCardTilt'

describe('randomSandCardTilt', () => {
  it('picks from distinct magnitude bands in either direction', () => {
    const values = SAND_CARD_TILT_BANDS.flatMap((_, bandIndex) => (
      [0.1, 0.9].map((signRoll) => {
        const rolls = [bandIndex / SAND_CARD_TILT_BANDS.length, 0.5, signRoll]
        let cursor = 0
        return randomSandCardTilt(() => rolls[cursor++] ?? 0)
      })
    ))
    expect(new Set(values.map((tilt) => Math.abs(tilt).toFixed(1))).size).toBeGreaterThan(3)
    for (const tilt of values) {
      expect(Math.abs(tilt)).toBeGreaterThanOrEqual(SAND_CARD_TILT_MIN_DEG - 0.4)
      expect(Math.abs(tilt)).toBeLessThanOrEqual(SAND_CARD_TILT_MAX_DEG + 0.4)
    }
    expect(values.some((tilt) => tilt < 0)).toBe(true)
    expect(values.some((tilt) => tilt > 0)).toBe(true)
  })
})

describe('nextSandCardTilt', () => {
  it('lands visibly away from the current pose', () => {
    for (let i = 0; i < 200; i += 1) {
      const current = randomSandCardTilt()
      expect(Math.abs(nextSandCardTilt(current) - current)).toBeGreaterThanOrEqual(1.8)
    }
  })

  it('stays inside the band range', () => {
    for (let i = 0; i < 50; i += 1) {
      const next = Math.abs(nextSandCardTilt(0))
      expect(next).toBeGreaterThanOrEqual(SAND_CARD_TILT_MIN_DEG - 0.4)
      expect(next).toBeLessThanOrEqual(SAND_CARD_TILT_MAX_DEG + 0.4)
    }
  })
})
