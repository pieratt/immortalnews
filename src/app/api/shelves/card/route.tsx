import { readFile } from 'fs/promises'
import path from 'path'
import { ImageResponse } from 'next/og'
import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST /api/shelves/card { title, by, items } — a picture of one shelf,
 * to pass around: its title in a black bar, its covers in a row, then
 * its things by name in a numbered list. The page sends what it is
 * showing; this draws it.
 *
 * Covers are fetched here, and only from the hosts covers come from.
 */

const WIDE = 1080
const PAD = 44
const COVER = 190
const GAP = 14
const MAX_ITEMS = 40
const INK = '#141414'
const MUTE = '#8c8c8c'
const LINE = '#dedede'

const COVER_HOSTS = [
  'images-na.ssl-images-amazon.com',
  'm.media-amazon.com',
  'images-amazon.com',
  'res.cloudinary.com',
  'covers.openlibrary.org',
  'i.scdn.co',
  'mosaic.scdn.co',
  'spotifycdn.com',
  'i.ytimg.com',
  'img.youtube.com',
  'mzstatic.com',
  'bcbits.com',
]

type Item = { title: string; creator: string; image: string | null; ratio: number }

const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '')

function allowed(raw: string): boolean {
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' && COVER_HOSTS.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`))
  } catch {
    return false
  }
}

/** A cover, fetched and held as a data address the drawing can use. Null when it cannot be had. */
async function held(raw: string | null): Promise<string | null> {
  if (!raw || !allowed(raw)) return null
  try {
    const res = await fetch(raw, { signal: AbortSignal.timeout(5000), headers: { Accept: 'image/jpeg,image/png' } })
    const type = (res.headers.get('content-type') || '').split(';')[0]
    if (!res.ok || !/^image\/(jpeg|png)$/.test(type)) return null
    const bytes = Buffer.from(await res.arrayBuffer())
    // Amazon answers a missing cover with a 1x1 picture.
    if (bytes.length < 400 || bytes.length > 3_000_000) return null
    return `data:${type};base64,${bytes.toString('base64')}`
  } catch {
    return null
  }
}

const font = (folder: string, file: string) => readFile(path.join(process.cwd(), 'public', folder, file))

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const title = clean(body?.title, 80)
  const by = clean(body?.by, 40)
  const items: Item[] = (Array.isArray(body?.items) ? body.items : []).slice(0, MAX_ITEMS).map((item: Record<string, unknown>) => ({
    title: clean(item?.title, 140),
    creator: clean(item?.creator, 100),
    image: typeof item?.image === 'string' ? item.image : null,
    ratio: typeof item?.ratio === 'number' && item.ratio > 0.3 && item.ratio < 3 ? item.ratio : 0.66,
  })).filter((item: Item) => item.title)
  if (!title || !items.length) return NextResponse.json({ error: 'bad_request' }, { status: 400 })

  const [book, bold, covers] = await Promise.all([
    font('Relative Book', 'relative-book.otf'),
    font('Relative Bold', 'Relative-Bold.otf'),
    Promise.all(items.map(item => held(item.image))),
  ])

  // How many rows the covers wrap to, to know how tall the picture is.
  const inner = WIDE - PAD * 2
  let rows = 1
  let run = 0
  for (const item of items) {
    const wide = Math.round(COVER * item.ratio)
    if (run && run + GAP + wide > inner) {
      rows++
      run = 0
    }
    run += (run ? GAP : 0) + wide
  }
  const BAR = 96
  const lineOf = (item: Item) => (item.creator ? 82 : 58)
  const tall = PAD + BAR + 26 + rows * COVER + (rows - 1) * GAP + 30 + items.reduce((sum, item) => sum + lineOf(item), 0) + 2 + 30 + 26 + PAD

  return new ImageResponse(
    (
      <div style={{ width: WIDE, height: tall, display: 'flex', flexDirection: 'column', padding: PAD, background: '#fdfdfd', fontFamily: 'Relative', color: INK }}>
        <div style={{ height: BAR, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px', background: INK, color: '#fdfdfd' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', fontSize: 50, fontWeight: 700, letterSpacing: -2, textTransform: 'uppercase' }}>
            <span style={{ maxWidth: inner - 150, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{title}</span>
            <span style={{ marginLeft: 6, fontSize: 24, color: '#bdbdbd' }}>{items.length}</span>
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: GAP, marginTop: 26, width: inner }}>
          {items.map((item, at) => {
            const wide = Math.round(COVER * item.ratio)
            return covers[at] ? (
              // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
              <img key={at} src={covers[at]!} width={wide} height={COVER} style={{ objectFit: 'cover', borderRadius: 3 }} />
            ) : (
              <div key={at} style={{ width: wide, height: COVER, borderRadius: 3, background: '#ececec', display: 'flex' }} />
            )
          })}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 30, borderTop: `2px solid ${LINE}` }}>
          {items.map((item, at) => (
            <div key={at} style={{ height: lineOf(item), display: 'flex', alignItems: 'center', borderBottom: `2px solid ${LINE}` }}>
              <span style={{ width: 62, fontSize: 28, color: MUTE }}>{at + 1}.</span>
              <div style={{ display: 'flex', flexDirection: 'column', width: inner - 62 }}>
                <span style={{ fontSize: 30, lineHeight: 1.15, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{item.title}</span>
                {item.creator ? <span style={{ fontSize: 21, lineHeight: 1.2, color: MUTE, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{item.creator}</span> : null}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 30, fontSize: 22, fontWeight: 700, letterSpacing: -0.5, textTransform: 'uppercase', color: MUTE }}>
          <span>wvrld.com{by ? `/${by}` : ''}</span>
        </div>
      </div>
    ),
    {
      width: WIDE,
      height: tall,
      fonts: [
        { name: 'Relative', data: book, weight: 400, style: 'normal' },
        { name: 'Relative', data: bold, weight: 700, style: 'normal' },
      ],
    },
  )
}
