import 'server-only'
import { unstable_cache } from 'next/cache'
import sharp from 'sharp'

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
