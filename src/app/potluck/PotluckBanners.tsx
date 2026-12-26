import type { ReactNode } from 'react'
import type { PotluckKind } from '@/lib/potluckShared'

/**
 * The banners on Potluck's front page, one a kind, drawn like the
 * shelves' banners (a sticker off a flight case: flat colour, heavy
 * type, a mark, a stripe). Books is the shelves' yellow label, copied
 * here so Potluck stands on its own.
 */

const SANS = 'Relative, "Arial Black", Arial, Helvetica, sans-serif'
const MONO = '"SFMono-Regular", Menlo, Consolas, "Courier New", monospace'
const SERIF = 'Georgia, "Times New Roman", serif'

/** Type set by the page's stylesheet, which reads these. */
function type(family: string, size: string, more: Record<string, string> = {}) {
  return { ['--bf' as string]: family, ['--bs' as string]: size, ...more } as React.CSSProperties
}

/** Bars of uneven width, like a price code. */
function Bars({ x, y, h, widths, fill }: { x: number; y: number; h: number; widths: number[]; fill: string }) {
  let at = x
  return (
    <g fill={fill}>
      {widths.map((wide, n) => {
        const bar = <rect key={n} x={at} y={y} width={wide} height={h} />
        at += wide + (n % 3 === 0 ? 5 : 3)
        return bar
      })}
    </g>
  )
}

/** Favorite books: a yellow warning label, a block of black at the left, the words stacked hard against it. */
const books = (
  <svg viewBox="0 0 900 300" role="img" aria-label="Favorite Books">
    <rect width="900" height="300" rx="30" fill="#ffc700" />
    <rect x="12" y="12" width="876" height="276" rx="20" fill="none" stroke="#141414" strokeWidth="4" />
    <Bars x={40} y={52} h={196} widths={[10, 4, 4, 14, 4, 8, 4, 4, 12, 4]} fill="#141414" />
    {/* A book, stood up and seen square on: a black block with pages cut out of it. */}
    <rect x="168" y="52" width="150" height="196" fill="#141414" />
    <path d="M190 78 h106 v144 h-106 z M204 78 v144 M216 104 h64 M216 124 h64 M216 144 h44" fill="none" stroke="#ffc700" strokeWidth="8" />
    <text x="342" y="150" fill="#141414" textLength="510" lengthAdjust="spacingAndGlyphs" style={type(SANS, '104px', { ['--bw' as string]: '700', ['--bl' as string]: '-6px' })}>FAVORITE</text>
    <text x="342" y="244" fill="#141414" textLength="330" lengthAdjust="spacingAndGlyphs" style={type(SANS, '104px', { ['--bw' as string]: '700', ['--bl' as string]: '-6px' })}>BOOKS</text>
    <text x="688" y="240" fill="#141414" style={type(SERIF, '23px', { ['--bw' as string]: '700', ['--bi' as string]: 'italic' })}>Read &amp; reread</text>
    <text x="344" y="74" fill="#141414" style={type(MONO, '14px', { ['--bl' as string]: '3px' })}>HARD COPY · KEEP DRY · THIS SIDE UP</text>
  </svg>
)

/** Oatmeal recipes: a cream label on a gingham cloth, a blue bowl heaped and steaming, brown type. */
const oatmeal = (
  <svg viewBox="0 0 900 300" role="img" aria-label="Oatmeal Recipes">
    <defs>
      <clipPath id="bn-oat-clip"><rect width="900" height="300" rx="30" /></clipPath>
      <pattern id="bn-oat-check" width="28" height="28" patternUnits="userSpaceOnUse">
        <rect width="28" height="28" fill="#f7ecd6" />
        <rect width="14" height="28" fill="#d8452b" opacity="0.55" />
        <rect width="28" height="14" fill="#d8452b" opacity="0.55" />
      </pattern>
    </defs>
    <g clipPath="url(#bn-oat-clip)">
      <rect width="900" height="300" fill="#f7ecd6" />
      {/* The cloth, along the foot. */}
      <rect x="0" y="262" width="900" height="38" fill="url(#bn-oat-check)" />
      <line x1="0" y1="262" x2="900" y2="262" stroke="#3a2414" strokeWidth="4" />

      {/* Steam, three curls. */}
      <g fill="none" stroke="#3a2414" strokeWidth="6" strokeLinecap="round" opacity="0.75">
        <path d="M128 92 c-14 -14 14 -26 0 -40 c-10 -10 6 -18 2 -26" />
        <path d="M168 84 c-14 -14 14 -26 0 -40 c-10 -10 6 -18 2 -26" />
        <path d="M208 92 c-14 -14 14 -26 0 -40 c-10 -10 6 -18 2 -26" />
      </g>
      {/* A spoon stood in it. */}
      <g transform="rotate(28 262 120)">
        <rect x="252" y="40" width="18" height="120" rx="9" fill="#3a2414" />
        <ellipse cx="261" cy="44" rx="22" ry="30" fill="#3a2414" />
      </g>
      {/* The oats, heaped above the rim, flecked. */}
      <path d="M58 152 C70 108, 120 100, 170 104 C222 100, 270 110, 282 152 Z" fill="#e8c98d" stroke="#3a2414" strokeWidth="5" strokeLinejoin="round" />
      <g fill="#c99a52">
        {[[96, 132, -20], [124, 120, 15], [150, 136, -5], [182, 118, 30], [210, 132, -25], [238, 126, 10], [112, 144, 5], [196, 144, -10], [254, 142, 20]].map(([x, y, r]) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="9" ry="4.5" transform={`rotate(${r} ${x} ${y})`} />
        ))}
      </g>
      {/* Berries on top. */}
      <g fill="#2b2a5c" stroke="#3a2414" strokeWidth="3">
        <circle cx="140" cy="112" r="9" />
        <circle cx="158" cy="106" r="8" />
        <circle cx="222" cy="114" r="9" />
      </g>
      {/* The bowl: blue, a white band, a foot. */}
      <path d="M48 152 H292 C292 214, 244 246, 170 246 C96 246, 48 214, 48 152 Z" fill="#2f6fb0" stroke="#3a2414" strokeWidth="5" strokeLinejoin="round" />
      <path d="M58 178 H282" stroke="#f7ecd6" strokeWidth="10" />
      <rect x="124" y="244" width="92" height="14" rx="5" fill="#2f6fb0" stroke="#3a2414" strokeWidth="5" />

      <text x="336" y="66" fill="#3a2414" style={type(MONO, '14px', { ['--bl' as string]: '3px' })}>SERVES ONE · STIR OFTEN · TOP WELL</text>
      <text x="332" y="160" fill="#3a2414" textLength="528" lengthAdjust="spacingAndGlyphs" style={type(SANS, '108px', { ['--bw' as string]: '700', ['--bl' as string]: '-6px' })}>OATMEAL</text>
      <text x="334" y="244" fill="#d8452b" textLength="356" lengthAdjust="spacingAndGlyphs" style={type(SANS, '88px', { ['--bw' as string]: '700', ['--bl' as string]: '-5px' })}>RECIPES</text>
      <text x="712" y="238" fill="#3a2414" style={type(SERIF, '23px', { ['--bw' as string]: '700', ['--bi' as string]: 'italic' })}>Hot &amp; hearty</text>
    </g>
  </svg>
)

export const POTLUCK_BANNERS: { kind: PotluckKind; art: ReactNode }[] = [
  { kind: 'books', art: books },
  { kind: 'oatmeal', art: oatmeal },
]
