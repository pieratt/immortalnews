/**
 * Default member faces: a house portrait from `public/wvrld_avatars`,
 * seeded by handle, until they upload their own. The SVG creature
 * generator below still paints leftover pattern helpers (folder fills).
 */

/**
 * All four creature silhouettes were drawn seated in the same circle
 * (bottom edge = the circle's lower arc, radius ≈ 35.93 for every path),
 * so each just needs its bottom point translated onto the rim.
 */
const SIZE = 71.86
const RADIUS = SIZE / 2

type Silhouette = { d: string; tx: number; ty: number }

const SILHOUETTES: Silhouette[] = [
  {
    // Original hump (63.41 × 57.22, bottom point x 31.74).
    d: 'M48.87,30.69c-2.33-2.77-2.88-6.63-2.81-10.25s.66-7.25,.21-10.85c-.45-3.59-2.19-7.31-5.46-8.86-4.74-2.26-10.49,1.02-13.35,5.43-2.85,4.41-3.82,9.75-5.92,14.56-.67,1.53-1.49,3.06-2.79,4.11-1.22,.98-2.77,1.46-4.27,1.91-5.11,1.55-10.71,3.5-13.28,8.17-.56,1.01-.93,2.1-1.2,3.22,6.04,11.35,17.98,19.08,31.74,19.08s25.61-7.67,31.67-18.96c-.93-.62-1.92-1.15-2.91-1.56-4.08-1.69-8.78-2.63-11.63-6.01Z',
    tx: 4.19,
    ty: 14.64,
  },
  {
    // Broad dome (68.56 × 59.11, bottom point x 35.31).
    d: 'M35.31,59.11c15.02,0,27.87-9.22,33.24-22.3-1.57-2.58-5.27-3.25-8.17-4.53-3.94-1.73-6.96-5.2-8.73-9.11-1.78-3.92-2.4-8.28-2.47-12.58-.04-2.78,.03-5.88-1.85-7.94-1.76-1.93-4.64-2.24-7.25-2.43-6.43-.47-13.71-.65-18.34,3.84-3.2,3.1-4.3,7.69-5.58,11.96-1.28,4.26-3.19,8.8-7.14,10.84-2.43,1.26-5.3,1.37-7.84,2.39-.42,.17-.81,.34-1.18,.52,3.1,16.69,17.73,29.33,35.31,29.33Z',
    tx: 0.62,
    ty: 12.75,
  },
  {
    // Leaning peak (58.88 × 58.95, bottom point x 32.15).
    d: 'M32.15,58.95c10.61,0,20.15-4.61,26.73-11.92-1.17-1.31-2.47-2.48-3.9-3.49-1.86-1.32-3.93-2.37-5.59-3.94-3.63-3.44-4.69-8.73-5.56-13.66-.77-4.38-1.55-8.76-2.32-13.14-.73-4.14-1.71-8.69-5.1-11.18-3.93-2.88-9.78-1.66-13.43,1.57-3.65,3.23-5.57,7.95-7.09,12.58s-2.82,9.45-5.63,13.43c-2.73,3.87-6.64,6.53-10.09,9.69-.06,.06-.11,.11-.17,.17,5.89,11.79,18.07,19.89,32.15,19.89Z',
    tx: 3.78,
    ty: 12.91,
  },
  {
    // Tall crest (58.62 × 61.96, bottom point x 31.59).
    d: 'M31.59,61.96c10.78,0,20.44-4.75,27.03-12.27-1.21-.9-2.35-1.91-3.13-3.19-.95-1.55-1.33-3.39-1.54-5.2-.65-5.52,.06-11.11,.03-16.67s-.9-11.39-4.24-15.84c-3.02-4.02-7.73-6.44-12.52-7.95-1.58-.5-3.22-.92-4.88-.83-4.26,.23-7.7,3.83-9.24,7.8-1.54,3.97-1.62,8.33-2.01,12.58-.39,4.24-1.19,8.67-3.86,11.99-3.08,3.82-8.02,5.48-12.37,7.75-1.5,.78-3.27,1.83-4.85,3.04,6.09,11.19,17.95,18.79,31.59,18.79Z',
    tx: 4.34,
    ty: 9.9,
  },
]

export function seedFrom(handle: string) {
  let hash = 2166136261
  for (let i = 0; i < handle.length; i += 1) {
    hash ^= handle.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/** mulberry32 — tiny deterministic PRNG. */
export function rng(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hsl(h: number, s: number, l: number) {
  return `hsl(${Math.round(((h % 360) + 360) % 360)} ${Math.round(Math.max(0, Math.min(100, s)))}% ${Math.round(Math.max(0, Math.min(100, l)))}%)`
}

/**
 * Desert-mountain earth tones: rusts, clays, sand, ochre, sage, olive,
 * dusky plum and mountain-shadow slate. Every fill draws from these; the
 * single non-earth color in the whole system is the lime highlighter,
 * which at most one slot per avatar may use.
 */
export type Anchor = { h: number; s: number; l: number }

export const EARTH_ANCHORS: Anchor[] = [
  { h: 14, s: 62, l: 44 }, // rust
  { h: 19, s: 56, l: 52 }, // terracotta
  { h: 26, s: 46, l: 58 }, // adobe clay
  { h: 36, s: 48, l: 68 }, // sand
  { h: 41, s: 66, l: 54 }, // ochre
  { h: 28, s: 58, l: 38 }, // sienna
  { h: 92, s: 22, l: 54 }, // sage
  { h: 72, s: 30, l: 42 }, // dusty olive
  { h: 345, s: 22, l: 44 }, // dusky plum
  { h: 215, s: 20, l: 46 }, // mountain-shadow slate
]

export const LIME = 'hsl(78 96% 58%)'

/** A fill is defs markup plus the paint that references it. */
type Fill = { defs: string; paint: string }

type FillArgs = {
  id: string
  random: () => number
  base: Anchor
  /** When set, replaces the fill's accent slot (gradient end / pattern mark). */
  accent?: string
}

function jitterHue(random: () => number, anchor: Anchor, spread: number) {
  return anchor.h + (random() - 0.5) * spread
}

function gradientFill({ id, random, base, accent }: FillArgs): Fill {
  const drift = 6 + random() * 10
  const angle = random() * 360
  const radians = (angle * Math.PI) / 180
  const x = Math.cos(radians) / 2
  const y = Math.sin(radians) / 2
  const stops = [
    { offset: 0, color: hsl(base.h - drift, base.s - 6, base.l + 9) },
    { offset: 0.55, color: hsl(base.h, base.s, base.l) },
    { offset: 1, color: accent || hsl(base.h + drift, base.s + 4, base.l - 9) },
  ]
    .map(stop => `<stop offset="${stop.offset}" stop-color="${stop.color}"/>`)
    .join('')
  return {
    defs: `<linearGradient id="${id}" x1="${(0.5 - x).toFixed(3)}" y1="${(0.5 - y).toFixed(3)}" x2="${(0.5 + x).toFixed(3)}" y2="${(0.5 + y).toFixed(3)}">${stops}</linearGradient>`,
    paint: `url(#${id})`,
  }
}

function checkerboardFill({ id, random, base, accent }: FillArgs): Fill {
  const cell = 7 + random() * 6
  const angle = Math.round(random() * 90)
  const ground = hsl(jitterHue(random, base, 10), base.s, base.l + 7)
  const mark = accent || hsl(jitterHue(random, base, 14), base.s + 4, base.l - 9)
  return {
    defs: `<pattern id="${id}" width="${(cell * 2).toFixed(2)}" height="${(cell * 2).toFixed(2)}" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle} ${RADIUS} ${RADIUS})">`
      + `<rect width="${(cell * 2).toFixed(2)}" height="${(cell * 2).toFixed(2)}" fill="${ground}"/>`
      + `<rect width="${cell.toFixed(2)}" height="${cell.toFixed(2)}" fill="${mark}"/>`
      + `<rect x="${cell.toFixed(2)}" y="${cell.toFixed(2)}" width="${cell.toFixed(2)}" height="${cell.toFixed(2)}" fill="${mark}"/>`
      + `</pattern>`,
    paint: `url(#${id})`,
  }
}

function polkaDotFill({ id, random, base, accent }: FillArgs): Fill {
  const tile = 10 + random() * 7
  const dot = tile * (0.22 + random() * 0.12)
  const angle = Math.round(random() * 90)
  const ground = hsl(jitterHue(random, base, 10), base.s, base.l + 7)
  const mark = accent || hsl(jitterHue(random, base, 14), base.s + 4, base.l - 9)
  // Staggered rows: one dot mid-tile plus quarter dots on the corners.
  const corners = [[0, 0], [tile, 0], [0, tile], [tile, tile]]
    .map(([cx, cy]) => `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${dot.toFixed(2)}" fill="${mark}"/>`)
    .join('')
  return {
    defs: `<pattern id="${id}" width="${tile.toFixed(2)}" height="${tile.toFixed(2)}" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle} ${RADIUS} ${RADIUS})">`
      + `<rect width="${tile.toFixed(2)}" height="${tile.toFixed(2)}" fill="${ground}"/>`
      + `<circle cx="${(tile / 2).toFixed(2)}" cy="${(tile / 2).toFixed(2)}" r="${dot.toFixed(2)}" fill="${mark}"/>`
      + corners
      + `</pattern>`,
    paint: `url(#${id})`,
  }
}

const PATTERN_KINDS = [checkerboardFill, polkaDotFill]

export function defaultAvatarSvg(handle: string): string {
  const random = rng(seedFrom(handle || 'sand-guest'))

  // Two distinct earth anchors; the background rides lighter and the
  // foreground darker so the creature always reads against its sky.
  const backgroundIndex = Math.floor(random() * EARTH_ANCHORS.length)
  const foregroundIndex = (backgroundIndex
    + 1 + Math.floor(random() * (EARTH_ANCHORS.length - 1))) % EARTH_ANCHORS.length
  const backgroundAnchor = EARTH_ANCHORS[backgroundIndex]
  const foregroundAnchor = EARTH_ANCHORS[foregroundIndex]
  const backgroundBase: Anchor = {
    ...backgroundAnchor,
    l: Math.min(backgroundAnchor.l + 12, 72),
  }
  const foregroundBase: Anchor = {
    ...foregroundAnchor,
    l: Math.max(foregroundAnchor.l - 8, 28),
  }

  const silhouette = SILHOUETTES[Math.floor(random() * SILHOUETTES.length)]
  const flipped = random() < 0.5

  // At most one geometric pattern per avatar (in the foreground OR the
  // background) — the other shape stays a gradient so the pair never fights.
  const roll = random()
  const pattern = PATTERN_KINDS[Math.floor(random() * PATTERN_KINDS.length)]
  const backgroundKind = roll < 1 / 3 ? pattern : gradientFill
  const foregroundKind = roll >= 2 / 3 ? pattern : gradientFill

  // The lone lime highlighter: some avatars get it in exactly one slot.
  const limeRoll = random()
  const backgroundAccent = limeRoll < 0.2 ? LIME : undefined
  const foregroundAccent = limeRoll >= 0.2 && limeRoll < 0.4 ? LIME : undefined

  const background = backgroundKind({ id: 'b', random, base: backgroundBase, accent: backgroundAccent })
  const foreground = foregroundKind({ id: 'f', random, base: foregroundBase, accent: foregroundAccent })

  // Mirroring around the vertical axis keeps the bottom point on the rim
  // (tx + bottomX = RADIUS on every silhouette).
  const placement = `translate(${silhouette.tx} ${silhouette.ty})`
  const transform = flipped
    ? `translate(${SIZE} 0) scale(-1 1) ${placement}`
    : placement

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">`
    + `<defs>${background.defs}${foreground.defs}`
    + `<clipPath id="c"><circle cx="${RADIUS}" cy="${RADIUS}" r="${RADIUS}"/></clipPath></defs>`
    + `<g clip-path="url(#c)">`
    + `<rect width="${SIZE}" height="${SIZE}" fill="${background.paint}"/>`
    + `<path d="${silhouette.d}" transform="${transform}" fill="${foreground.paint}"/>`
    + `</g></svg>`
}

/** House default faces in `public/wvrld_avatars` — used until a member
    uploads their own. Seeded by handle so the pick is stable. */
const WVRLD_DEFAULT_AVATAR_FILES = [
  'Asset 2-8.png',
  'Asset 3-8.png',
  'Asset 4-8.png',
  'Asset 5-8.png',
  'Asset 7-8.png',
  'Asset 8-8.png',
  'Asset 9-8.png',
  'Asset 10-8.png',
  'Asset 11-8.png',
  'Asset 12-8.png',
  'Asset 13-8.png',
  'Asset 14-8.png',
  'Asset 15-8.png',
  'Asset 16-8.png',
  'Asset 17-8.png',
  'Asset 18-8.png',
] as const

export function defaultAvatarSrc(handle: string): string {
  const files = WVRLD_DEFAULT_AVATAR_FILES
  const index = seedFrom(handle || 'anon') % files.length
  return `/wvrld_avatars/${encodeURIComponent(files[index])}`
}

/** @deprecated name kept for call sites; now a public PNG, not a data URI. */
export function defaultAvatarDataUri(handle: string): string {
  return defaultAvatarSrc(handle)
}
