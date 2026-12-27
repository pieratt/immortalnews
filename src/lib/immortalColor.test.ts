import { IMMORTAL_HUES, immortalColorOf, immortalColorOrder, immortalHue, isImmortalColor, isImmortalHue } from './immortalColor'
import { IMMORTAL_POST_COLORS } from './immortalTags'

/** So many pixels of one color, as plain bytes. */
const pixels = (...runs: [number, [number, number, number]][]) => runs.flatMap(([many, rgb]) => Array.from({ length: many }, () => rgb).flat())

describe('a picture\'s color', () => {
  it('is its strongest hue where enough of it has one', () => {
    // A red coat in a grey street.
    expect(immortalHue(immortalColorOf(pixels([80, [128, 128, 128]], [20, [200, 30, 30]])))).toBe('red')
    // Mostly blue, with a little orange.
    expect(immortalHue(immortalColorOf(pixels([70, [40, 80, 200]], [30, [230, 140, 40]])))).toBe('blue')
  })

  it('is a grey as light as the picture where hardly any of it has a hue', () => {
    expect(immortalColorOf(pixels([95, [20, 20, 20]], [5, [200, 30, 30]]))).toMatch(/^([0-9a-f]{2})\1\1$/)
    expect(immortalHue(immortalColorOf(pixels([100, [12, 12, 14]])))).toBe('black')
    expect(immortalHue(immortalColorOf(pixels([100, [245, 244, 240]])))).toBe('white')
    expect(immortalHue(immortalColorOf(pixels([100, [120, 124, 122]])))).toBe('grey')
    expect(immortalColorOf([])).toBe('808080')
  })

  it('names the colors', () => {
    expect(immortalHue('c8332b')).toBe('red')
    expect(immortalHue('e07b2a')).toBe('orange')
    expect(immortalHue('e3c333')).toBe('yellow')
    expect(immortalHue('4f8f46')).toBe('green')
    expect(immortalHue('3f6fb5')).toBe('blue')
    expect(immortalHue('7a4fa3')).toBe('purple')
    expect(immortalHue('d9749f')).toBe('pink')
    expect(immortalHue('5a3a22')).toBe('brown')
    expect(isImmortalHue('teal')).toBe(false)
    expect(isImmortalColor('c8332b')).toBe(true)
    expect(isImmortalColor('#c8332b')).toBe(false)
  })

  it('orders them through the spectrum, then black to white', () => {
    const order = ['d02020', 'e08020', 'e0d020', '30a040', '3060c0', '8040b0', 'e060a0', '101010', '808080', 'f8f8f8']
    const sorted = [...order].reverse().sort((a, b) => immortalColorOrder(a) - immortalColorOrder(b))
    expect(sorted).toEqual(order)
    // A red just short of the top of the wheel sits with the reds, not at the far end.
    expect(immortalColorOrder('d02040')).toBeLessThan(immortalColorOrder('e08020'))
  })

  it('has a real color written down for every picture measured', () => {
    const colors = Object.values(IMMORTAL_POST_COLORS)
    expect(colors.length).toBeGreaterThan(700)
    expect(colors.every(isImmortalColor)).toBe(true)
    expect(colors.every(color => IMMORTAL_HUES.includes(immortalHue(color)))).toBe(true)
  })
})
