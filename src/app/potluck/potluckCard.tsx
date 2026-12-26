import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { POTLUCK_KIND, type PotluckKind } from '@/lib/potluckShared'

/**
 * The picture X shows under a potluck's link. It is drawn when the link
 * is first posted, before anyone has answered, so it says only what kind
 * of potluck it is and what to do: the banner's colours and drawing,
 * the words set large, and an invitation to reply.
 *
 * The drawings are the banners' shapes without their words; the words
 * are set here in the site's own face, which a drawing cannot carry.
 */

export const CARD_SIZE = { width: 1200, height: 630 }

const INK = '#141414'

function svg(viewBox: string, body: string, width: number, height: number) {
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${width}" height="${height}">${body}</svg>`
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`data:image/svg+xml;utf8,${encodeURIComponent(source)}`} width={width} height={height} alt="" />
}

/** The yellow label's barcode and book, standing. */
function booksArt(width: number) {
  let at = 40
  const bars = [10, 4, 4, 14, 4, 8, 4, 4, 12, 4].map((wide, n) => {
    const bar = `<rect x="${at}" y="52" width="${wide}" height="196" fill="${INK}"/>`
    at += wide + (n % 3 === 0 ? 5 : 3)
    return bar
  }).join('')
  const book = `<rect x="168" y="52" width="150" height="196" fill="${INK}"/><path d="M190 78 h106 v144 h-106 z M204 78 v144 M216 104 h64 M216 124 h64 M216 144 h44" fill="none" stroke="#ffc700" stroke-width="8"/>`
  return svg('36 48 286 204', bars + book, width, Math.round(width * 204 / 286))
}

/** The blue bowl, heaped and steaming, with its spoon. */
function oatmealArt(width: number) {
  const flecks = [[96, 132, -20], [124, 120, 15], [150, 136, -5], [182, 118, 30], [210, 132, -25], [238, 126, 10], [112, 144, 5], [196, 144, -10], [254, 142, 20]]
    .map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="4.5" transform="rotate(${r} ${x} ${y})" fill="#c99a52"/>`).join('')
  const body = `
    <g fill="none" stroke="#3a2414" stroke-width="6" stroke-linecap="round" opacity="0.75">
      <path d="M128 92 c-14 -14 14 -26 0 -40 c-10 -10 6 -18 2 -26"/>
      <path d="M168 84 c-14 -14 14 -26 0 -40 c-10 -10 6 -18 2 -26"/>
      <path d="M208 92 c-14 -14 14 -26 0 -40 c-10 -10 6 -18 2 -26"/>
    </g>
    <g transform="rotate(28 262 120)"><rect x="252" y="40" width="18" height="120" rx="9" fill="#3a2414"/><ellipse cx="261" cy="44" rx="22" ry="30" fill="#3a2414"/></g>
    <path d="M58 152 C70 108, 120 100, 170 104 C222 100, 270 110, 282 152 Z" fill="#e8c98d" stroke="#3a2414" stroke-width="5" stroke-linejoin="round"/>
    ${flecks}
    <g fill="#2b2a5c" stroke="#3a2414" stroke-width="3"><circle cx="140" cy="112" r="9"/><circle cx="158" cy="106" r="8"/><circle cx="222" cy="114" r="9"/></g>
    <path d="M48 152 H292 C292 214, 244 246, 170 246 C96 246, 48 214, 48 152 Z" fill="#2f6fb0" stroke="#3a2414" stroke-width="5" stroke-linejoin="round"/>
    <path d="M58 178 H282" stroke="#f7ecd6" stroke-width="10"/>
    <rect x="124" y="244" width="92" height="14" rx="5" fill="#2f6fb0" stroke="#3a2414" stroke-width="5"/>`
  return svg('40 0 266 264', body, width, Math.round(width * 264 / 266))
}

/** A strip of gingham, for the foot of the oatmeal card. */
function gingham(width: number, height: number) {
  const body = `<defs><pattern id="g" width="36" height="36" patternUnits="userSpaceOnUse"><rect width="36" height="36" fill="#f7ecd6"/><rect width="18" height="36" fill="#d8452b" opacity="0.55"/><rect width="36" height="18" fill="#d8452b" opacity="0.55"/></pattern></defs><rect width="${width}" height="${height}" fill="url(#g)"/><rect width="${width}" height="6" fill="#3a2414"/>`
  return svg(`0 0 ${width} ${height}`, body, width, height)
}

type Look = {
  ground: string
  ink: string
  accent: string
  art: (width: number) => React.ReactElement
  lines: [string, string]
  note: string
  foot?: React.ReactElement
}

const LOOKS: Record<PotluckKind, Look> = {
  books: {
    ground: '#ffc700',
    ink: INK,
    accent: INK,
    art: booksArt,
    lines: ['FAVORITE', 'BOOKS'],
    note: 'Read & reread',
  },
  oatmeal: {
    ground: '#f7ecd6',
    ink: '#3a2414',
    accent: '#d8452b',
    art: oatmealArt,
    lines: ['OATMEAL', 'RECIPES'],
    note: 'Hot & hearty',
    foot: gingham(1200, 66),
  },
}

async function fonts() {
  const [bold, book] = await Promise.all([
    readFile(join(process.cwd(), 'public', 'Relative Bold', 'Relative-Bold.otf')),
    readFile(join(process.cwd(), 'public', 'Relative Book', 'relative-book.otf')),
  ])
  return [
    { name: 'Relative', data: bold, weight: 700 as const, style: 'normal' as const },
    { name: 'Relative', data: book, weight: 400 as const, style: 'normal' as const },
  ]
}

/** The card for one kind of potluck. */
export async function potluckCardImage(kind: PotluckKind) {
  const look = LOOKS[kind]
  const info = POTLUCK_KIND[kind]
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: look.ground, fontFamily: 'Relative', color: look.ink }}>
        <div
          style={{
            position: 'absolute',
            top: 26,
            left: 26,
            right: 26,
            bottom: look.foot ? 92 : 26,
            border: `7px solid ${look.ink}`,
            borderRadius: 34,
            display: 'flex',
            alignItems: 'center',
            padding: '0 56px 0 48px',
          }}
        >
          <div style={{ display: 'flex', width: 330, flexShrink: 0 }}>{look.art(330)}</div>
          <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 44 }}>
            <div style={{ fontSize: 132, fontWeight: 700, letterSpacing: -7, lineHeight: 0.9 }}>{look.lines[0]}</div>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <div style={{ fontSize: 132, fontWeight: 700, letterSpacing: -7, lineHeight: 0.95, color: look.accent }}>{look.lines[1]}</div>
              <div style={{ fontSize: 30, fontWeight: 700, marginLeft: 22, marginBottom: 14 }}>{look.note}</div>
            </div>
            <div style={{ fontSize: 34, fontWeight: 400, marginTop: 34, letterSpacing: -1 }}>{`${info.invite} Reply on X.`}</div>
            <div style={{ fontSize: 24, fontWeight: 400, marginTop: 10, opacity: 0.7, letterSpacing: 1 }}>A POTLUCK ON WVRLD.COM</div>
          </div>
        </div>
        {look.foot && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, display: 'flex' }}>{look.foot}</div>}
      </div>
    ),
    { ...CARD_SIZE, fonts: await fonts() },
  )
}

/** The card for Potluck's front page: both drawings, and what it is. */
export async function potluckHomeCardImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 80px', background: '#f2f2f0', fontFamily: 'Relative', color: INK }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div style={{ display: 'flex', background: '#ffc700', borderRadius: 24, padding: 22, border: `5px solid ${INK}` }}>{booksArt(170)}</div>
          <div style={{ display: 'flex', background: '#f7ecd6', borderRadius: 24, padding: 22, marginLeft: 24, border: '5px solid #3a2414' }}>{oatmealArt(150)}</div>
        </div>
        <div style={{ fontSize: 120, fontWeight: 700, letterSpacing: -6, marginTop: 44, lineHeight: 1 }}>Potluck</div>
        <div style={{ fontSize: 40, fontWeight: 400, letterSpacing: -1, marginTop: 14, color: '#5c5c5c' }}>Ask for favorites on X. Everyone brings one.</div>
      </div>
    ),
    { ...CARD_SIZE, fonts: await fonts() },
  )
}
