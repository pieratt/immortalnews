import { IMMORTAL_LOOK_SIDE, immortalAlike, immortalLookApart, immortalLookOf, isImmortalLook } from './immortalLook'
import { IMMORTAL_POST_LOOKS } from './immortalLooks'

const SIDE = IMMORTAL_LOOK_SIDE

/** A picture, painted a pixel at a time. */
function picture(paint: (x: number, y: number) => [number, number, number]) {
  const pixels = new Uint8Array(SIDE * SIDE * 3)
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) pixels.set(paint(x, y), (y * SIDE + x) * 3)
  return immortalLookOf(pixels)!
}

const white = picture(() => [255, 255, 255])
const black = picture(() => [0, 0, 0])
const red = picture(() => [200, 30, 30])
const redder = picture(() => [215, 40, 35])
const blue = picture(() => [30, 60, 200])
const leftDark = picture(x => (x < SIDE / 2 ? [20, 20, 20] : [235, 235, 235]))
const rightDark = picture(x => (x >= SIDE / 2 ? [20, 20, 20] : [235, 235, 235]))
const topDark = picture((_, y) => (y < SIDE / 2 ? [20, 20, 20] : [235, 235, 235]))
const grey = picture(() => [128, 128, 128])
const checks = picture((x, y) => ((x + y) % 2 ? [20, 20, 20] : [235, 235, 235]))

describe('a picture’s look', () => {
  it('is read only from a copy of the right size', () => {
    expect(isImmortalLook(white)).toBe(true)
    expect(immortalLookOf(new Uint8Array(12))).toBeNull()
    expect(isImmortalLook('abc')).toBe(false)
  })

  it('puts a picture nowhere from itself, and white as far from black as anything', () => {
    expect(immortalLookApart(red, red)).toBe(0)
    expect(immortalLookApart(white, black)).toBeGreaterThan(0.8)
    expect(immortalLookApart(white, black)).toBeLessThanOrEqual(1)
    expect(immortalLookApart(red, blue)).toBeCloseTo(immortalLookApart(blue, red), 10)
  })

  it('finds one red nearer another red than a blue', () => {
    expect(immortalLookApart(red, redder)).toBeLessThan(0.05)
    expect(immortalLookApart(red, redder)).toBeLessThan(immortalLookApart(red, blue))
  })

  it('takes a picture and its mirror image for one layout, but not one turned on its side', () => {
    expect(immortalLookApart(leftDark, rightDark)).toBe(0)
    expect(immortalLookApart(leftDark, topDark)).toBeGreaterThan(0.2)
  })

  it('tells a flat grey from a fine pattern that averages to it', () => {
    expect(immortalLookApart(grey, checks)).toBeGreaterThan(0.3)
  })

  it('has every look that was written down in the right shape', () => {
    const looks = Object.values(IMMORTAL_POST_LOOKS)
    expect(looks.length).toBeGreaterThan(700)
    expect(looks.every(isImmortalLook)).toBe(true)
  })
})

describe('how alike two pictures are', () => {
  const of = (look: string | null, themes: string[] = [], source = '') => ({ look, themes, source })

  it('draws closer what is about the same thing, and what is from the same place', () => {
    const plain = immortalAlike(of(red, ['pe']), of(blue, ['bu']))
    expect(immortalAlike(of(red, ['pe']), of(blue, ['pe', 'cl']))).toBeLessThan(plain)
    expect(immortalAlike(of(red, ['pe'], '@a'), of(blue, ['bu'], '@a'))).toBeLessThan(plain)
    // Half of what it is about counts for less than all of it.
    expect(immortalAlike(of(red, ['pe', 'gd']), of(blue, ['pe']))).toBeGreaterThan(immortalAlike(of(red, ['pe']), of(blue, ['pe'])))
  })

  it('still ranks a look-alike about something else ahead of a far one about the same', () => {
    expect(immortalAlike(of(red, ['pe']), of(redder, ['bu']))).toBeLessThan(immortalAlike(of(red, ['pe']), of(blue, ['pe'])))
  })

  it('stands a picture with no look behind those that have one', () => {
    expect(immortalAlike(of(red), of(null))).toBeGreaterThan(immortalAlike(of(red), of(black)))
  })
})
