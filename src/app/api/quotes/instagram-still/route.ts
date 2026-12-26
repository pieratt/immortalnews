import { NextRequest, NextResponse } from 'next/server'
import { ensureOldeInstagramStill } from '@/lib/oldeTech'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * GET /api/quotes/instagram-still?id= — durable still for a quote's
 * Instagram permalink. Mosaic used to hotlink `/media/?size=l`; those
 * CDN URLs 403 in the browser, so this remirrors through Cloudinary.
 */
export async function GET(request: NextRequest) {
  const quoteId = Number.parseInt(request.nextUrl.searchParams.get('id') || '', 10)
  if (!Number.isFinite(quoteId) || quoteId < 1) {
    return new NextResponse(null, { status: 404 })
  }
  try {
    const still = await ensureOldeInstagramStill(quoteId)
    if (!still) return new NextResponse(null, { status: 404 })
    return NextResponse.redirect(still, {
      headers: { 'Cache-Control': 'public, max-age=86400' },
    })
  } catch {
    return new NextResponse(null, { status: 502 })
  }
}
