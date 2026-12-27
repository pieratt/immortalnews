/**
 * The color of a picture, for sorting the queue by it. A picture is
 * given one color: the strongest hue in it, if enough of it has any
 * (a red coat in a grey street is red); otherwise a grey as light or
 * dark as the picture is. It is kept as six hex digits (`c8442b`), and
 * everything else here is read from those.
 *
 * Runs on the server and in the browser alike.
 */

/** How far apart a pixel's strongest and weakest channels must be (of 255) for it to have a hue. */
const HUED = 40
/** How much of a picture must have a hue for the picture to have one. */
const SHARE = 0.12
const BINS = 12

function hueOf(r: number, g: number, b: number) {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const spread = max - min
  if (!spread) return 0
  const raw = max === r ? ((g - b) / spread) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4
  return (raw * 60 + 360) % 360
}

const hex = (r: number, g: number, b: number) =>
  [r, g, b].map(each => Math.max(0, Math.min(255, Math.round(each))).toString(16).padStart(2, '0')).join('')

/** A picture's color, from its pixels as plain red, green, blue bytes (a small copy of it is plenty). */
export function immortalColorOf(pixels: ArrayLike<number>): string {
  const count = Math.floor(pixels.length / 3)
  if (!count) return '808080'
  const bins = Array.from({ length: BINS }, () => ({ weight: 0, r: 0, g: 0, b: 0 }))
  let hued = 0
  let light = 0
  for (let at = 0; at < count * 3; at += 3) {
    const r = pixels[at]
    const g = pixels[at + 1]
    const b = pixels[at + 2]
    light += 0.299 * r + 0.587 * g + 0.114 * b
    const spread = Math.max(r, g, b) - Math.min(r, g, b)
    if (spread < HUED) continue
    hued++
    const bin = bins[Math.floor(hueOf(r, g, b) / (360 / BINS)) % BINS]
    bin.weight += spread
    bin.r += r * spread
    bin.g += g * spread
    bin.b += b * spread
  }
  if (hued / count < SHARE) {
    const grey = light / count
    return hex(grey, grey, grey)
  }
  const most = bins.reduce((best, bin) => (bin.weight > best.weight ? bin : best))
  return hex(most.r / most.weight, most.g / most.weight, most.b / most.weight)
}

export function isImmortalColor(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{6}$/.test(value)
}

/** The colors the queue can be narrowed to, in the order they are offered. */
export const IMMORTAL_HUES = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'brown', 'black', 'grey', 'white'] as const
export type ImmortalHue = (typeof IMMORTAL_HUES)[number]

export function isImmortalHue(value: unknown): value is ImmortalHue {
  return (IMMORTAL_HUES as readonly unknown[]).includes(value)
}

/** A swatch to stand for each. */
export const IMMORTAL_SWATCHES: Record<ImmortalHue, string> = {
  red: 'c8332b', orange: 'e07b2a', yellow: 'e3c333', green: '4f8f46', blue: '3f6fb5', purple: '7a4fa3',
  pink: 'd9749f', brown: '7a5236', black: '161616', grey: '8a8a8a', white: 'f1f1ee',
}

function parts(color: string) {
  const r = parseInt(color.slice(0, 2), 16)
  const g = parseInt(color.slice(2, 4), 16)
  const b = parseInt(color.slice(4, 6), 16)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  return { hue: hueOf(r, g, b), spread: max - min, light: (max + min) / 510 }
}

/** Which of the named colors a color is. */
export function immortalHue(color: string): ImmortalHue {
  const { hue, spread, light } = parts(color)
  if (spread < 26) return light < 0.22 ? 'black' : light > 0.8 ? 'white' : 'grey'
  // A dark or dull red, orange or yellow is brown.
  if ((hue < 50 || hue >= 345) && (light < 0.3 || (light < 0.5 && spread < 90))) return 'brown'
  if (hue < 15 || hue >= 345) return 'red'
  if (hue < 42) return 'orange'
  if (hue < 70) return 'yellow'
  if (hue < 165) return 'green'
  if (hue < 255) return 'blue'
  if (hue < 290) return 'purple'
  return 'pink'
}

/**
 * A number to sort by, so that pictures run through the spectrum from
 * red round to pink, each hue from dark to light, and after them the
 * ones with no hue, black through to white.
 */
export function immortalColorOrder(color: string) {
  const { hue, spread, light } = parts(color)
  if (spread < 26) return 1000 + light
  // Fifteen-degree steps, the reds that sit past 345° brought round to the front.
  return Math.floor(((hue + 15) % 360) / 15) + light
}
