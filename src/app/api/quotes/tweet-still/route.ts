import { NextRequest, NextResponse } from 'next/server'
import { ensureOldeTweetPoster } from '@/lib/oldeTech'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * GET /api/quotes/tweet-still?id= — durable still for a quote's native
 * X clip. Old posts stored the mp4 and dropped the thumb; this writes
 * the poster back and returns it.
 */
export async function GET(request: NextRequest) {
  const quoteId = Number.parseInt(request.nextUrl.searchParams.get('id') || '', 10)
  if (!Number.isFinite(quoteId) || quoteId < 1) {
    return NextResponse.json({ poster: null }, { status: 404 })
  }
  try {
    const poster = await ensureOldeTweetPoster(quoteId)
    if (!poster) return NextResponse.json({ poster: null }, { status: 404 })
    return NextResponse.json(
      { poster },
      { headers: { 'Cache-Control': 'public, max-age=86400' } },
    )
  } catch {
    return NextResponse.json({ poster: null }, { status: 502 })
  }
}
