/**
 * How a picture looks, written down small enough to compare with every
 * other one: so the queue can show, for any picture, the ones most like
 * it. A look is read from a 32 by 32 copy of the picture and kept as
 * 116 hex digits, which hold three things:
 *
 *   - its layout: the average color of each cell of a 4 by 4 grid, so a
 *     dark figure on a pale ground is unlike a pale one on a dark;
 *   - its palette: how much of it is each of six hues, and how much has
 *     no hue and is dark, middling or light, wherever in the picture;
 *   - how busy it is: flat shapes and type at one end, photographs of
 *     foliage at the other.
 *
 * No two of these make pictures alike on their own; together they find
 * the posters among the posters and the grey photographs among the
 * grey photographs. What a picture is of is not in it: that is the
 * themes' business, and `immortalAlike` weighs the two together.
 *
 * Runs on the server and in the browser alike.
 */

/** The side, in pixels, of the copy a look is read from. */
export const IMMORTAL_LOOK_SIDE = 32
const GRID = 4
const HUES = 6
/** Six hues, then no hue: dark, middling, light. */
const SHARES = HUES + 3
const BYTES = GRID * GRID * 3 + SHARES + 1
/** How far apart a pixel's strongest and weakest channels must be (of 255) for it to have a hue. */
const HUED = 40

const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b

function hueOf(r: number, g: number, b: number) {
  const max = Math.max(r, g, b)
  const spread = max - Math.min(r, g, b)
  if (!spread) return 0
  const raw = max === r ? ((g - b) / spread) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4
  return (raw * 60 + 360) % 360
}

const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')

/** A picture's look, from a 32 by 32 copy of it as plain red, green, blue bytes. Null if that is not what it was given. */
export function immortalLookOf(pixels: ArrayLike<number>): string | null {
  const side = IMMORTAL_LOOK_SIDE
  if (pixels.length !== side * side * 3) return null
  const cell = side / GRID
  const grid = new Float64Array(GRID * GRID * 3)
  const shares = new Float64Array(SHARES)
  const light = new Float64Array(side * side)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const at = (y * side + x) * 3
      const r = pixels[at]
      const g = pixels[at + 1]
      const b = pixels[at + 2]
      const into = (Math.floor(y / cell) * GRID + Math.floor(x / cell)) * 3
      grid[into] += r
      grid[into + 1] += g
      grid[into + 2] += b
      const l = luma(r, g, b)
      light[y * side + x] = l
      if (Math.max(r, g, b) - Math.min(r, g, b) >= HUED) shares[Math.floor(((hueOf(r, g, b) + 30) % 360) / 60)]++
      else shares[HUES + (l < 85 ? 0 : l < 170 ? 1 : 2)]++
    }
  }
  // Busy: how much each pixel differs from the one beside it and the one below.
  let change = 0
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      if (x + 1 < side) change += Math.abs(light[y * side + x] - light[y * side + x + 1])
      if (y + 1 < side) change += Math.abs(light[y * side + x] - light[(y + 1) * side + x])
    }
  }
  const busy = change / (2 * side * (side - 1))
  let look = ''
  for (const sum of grid) look += byte(sum / (cell * cell))
  for (const count of shares) look += byte((count / (side * side)) * 255)
  return look + byte(busy * 4)
}

export function isImmortalLook(value: unknown): value is string {
  return typeof value === 'string' && value.length === BYTES * 2 && /^[0-9a-f]+$/.test(value)
}

function read(look: string) {
  const bytes = new Uint8Array(BYTES)
  for (let at = 0; at < BYTES; at++) bytes[at] = parseInt(look.slice(at * 2, at * 2 + 2), 16)
  return bytes
}

/** How far apart two layouts are, cell for cell; `mirrored` compares the second one reflected left to right. */
function layoutApart(a: Uint8Array, b: Uint8Array, mirrored: boolean) {
  let sum = 0
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const mine = (y * GRID + x) * 3
      const theirs = (y * GRID + (mirrored ? GRID - 1 - x : x)) * 3
      sum += Math.hypot(a[mine] - b[theirs], a[mine + 1] - b[theirs + 1], a[mine + 2] - b[theirs + 2])
    }
  }
  return sum / (GRID * GRID) / (255 * Math.sqrt(3))
}

/**
 * How unlike two looks are: 0 for the same picture, towards 1 for a
 * white page against a black one. A picture and its mirror image count
 * as the same layout.
 */
export function immortalLookApart(one: string, other: string) {
  const a = read(one)
  const b = read(other)
  const layout = Math.min(layoutApart(a, b, false), layoutApart(a, b, true))
  let palette = 0
  const from = GRID * GRID * 3
  for (let at = from; at < from + SHARES; at++) palette += Math.abs(a[at] - b[at])
  palette /= 2 * 255
  const busy = Math.min(1, Math.abs(a[BYTES - 1] - b[BYTES - 1]) / 120)
  return 0.5 * layout + 0.35 * palette + 0.15 * busy
}

/** What is known of a picture, for comparing it with another. */
export type ImmortalLikeness = { look: string | null; themes: readonly string[]; source: string }

/**
 * How unlike another picture is to this one, everything weighed: how
 * they look, drawn closer by as much as the other is about what this
 * one is about, and a little for coming from the same place. So a
 * portrait finds the portraits that look like it first, then the other
 * portraits and the other pictures in its colors. One whose look is not
 * known is judged by the rest alone, and stands behind those that are.
 */
export function immortalAlike(one: ImmortalLikeness, other: ImmortalLikeness) {
  const shared = one.themes.filter(theme => other.themes.includes(theme)).length
  const about = one.themes.length ? shared / one.themes.length : 0
  const apart = one.look && other.look ? immortalLookApart(one.look, other.look) : 1
  return apart * (1 - 0.45 * about) - (one.source && one.source === other.source ? 0.03 : 0)
}
