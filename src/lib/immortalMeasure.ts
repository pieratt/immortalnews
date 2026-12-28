import 'server-only'
import { unstable_cache } from 'next/cache'
import sharp from 'sharp'
import { immortalColorOf } from '@/lib/immortalColor'
import { IMMORTAL_LOOK_SIDE, immortalLookOf } from '@/lib/immortalLook'

/** Read a picture's shape from its first bytes; from the whole of it where the start is not enough. */
async function measure(url: string): Promise<number> {
  const read = async (headers?: Record<string, string>) => {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(4000), cache: 'no-store' })
    if (!res.ok) throw new Error(`picture ${res.status}`)
    const bytes = Buffer.from(await res.arrayBuffer())
    if (bytes.length > 12_000_000) throw new Error('picture too large')
    const { width, height, orientation } = await sharp(bytes, { failOn: 'none' }).metadata()
    if (!width || !height) throw new Error('no shape')
    // A picture stored on its side is shown upright.
    const turned = (orientation ?? 1) >= 5
    return Math.round(((turned ? width : height) / (turned ? height : width)) * 1000) / 1000
  }
  try {
    return await read({ Range: 'bytes=0-65535' })
  } catch {
    return read()
  }
}

const measured = unstable_cache(measure, ['immortal-ratio'], { revalidate: false })

/**
 * A picture's height over its width, for one whose shape was never
 * written down. Measured once and kept; null if it cannot be reached,
 * which is not kept, so it is tried again next time.
 */
export async function immortalRatio(url: string): Promise<number | null> {
  try {
    return await measured(url)
  } catch {
    return null
  }
}

/** Read a picture's color from a small copy of it. */
async function colorOf(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000), cache: 'no-store' })
  if (!res.ok) throw new Error(`picture ${res.status}`)
  const bytes = Buffer.from(await res.arrayBuffer())
  if (bytes.length > 12_000_000) throw new Error('picture too large')
  const pixels = await sharp(bytes, { failOn: 'none' })
    .rotate().flatten({ background: '#ffffff' }).resize(32, 32, { fit: 'fill' }).removeAlpha().raw().toBuffer()
  return immortalColorOf(pixels)
}

const colored = unstable_cache(colorOf, ['immortal-color'], { revalidate: false })

/**
 * A picture's color (`immortalColor.ts`), for one posted since the
 * colors were written down. Measured once and kept; null if it cannot
 * be reached, which is not kept.
 */
export async function immortalColor(url: string): Promise<string | null> {
  try {
    return await colored(url)
  } catch {
    return null
  }
}

/** Read a picture's look from a small copy of it. */
async function lookOf(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000), cache: 'no-store' })
  if (!res.ok) throw new Error(`picture ${res.status}`)
  const bytes = Buffer.from(await res.arrayBuffer())
  if (bytes.length > 12_000_000) throw new Error('picture too large')
  const pixels = await sharp(bytes, { failOn: 'none' })
    .rotate().flatten({ background: '#ffffff' }).resize(IMMORTAL_LOOK_SIDE, IMMORTAL_LOOK_SIDE, { fit: 'fill' }).removeAlpha().raw().toBuffer()
  const look = immortalLookOf(pixels)
  if (!look) throw new Error('no look')
  return look
}

const looked = unstable_cache(lookOf, ['immortal-look'], { revalidate: false })

/**
 * How a picture looks (`immortalLook.ts`), for one posted since the
 * looks were written down. Read once and kept; null if it cannot be
 * reached, which is not kept.
 */
export async function immortalLook(url: string): Promise<string | null> {
  try {
    return await looked(url)
  } catch {
    return null
  }
}
