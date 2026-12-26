import { NextRequest, NextResponse } from 'next/server'
import { ensureOldeWorkCover } from '@/lib/quoteImages'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * GET /api/quotes/work-cover?id= — durable Cloudinary still for a
 * QuoteWork cover. Mosaic used to hotlink Amazon / Open Library;
 * this remirrors through Cloudinary the same way Instagram stills do.
 */
export async function GET(request: NextRequest) {
  const workId = Number.parseInt(request.nextUrl.searchParams.get('id') || '', 10)
  if (!Number.isFinite(workId) || workId < 1) {
    return NextResponse.json({ imageUrl: null }, { status: 404 })
  }
  try {
    const imageUrl = await ensureOldeWorkCover(workId)
    if (!imageUrl) return NextResponse.json({ imageUrl: null }, { status: 404 })
    return NextResponse.json(
      { imageUrl },
      { headers: { 'Cache-Control': 'public, max-age=86400' } },
    )
  } catch {
    return NextResponse.json({ imageUrl: null }, { status: 502 })
  }
}
