import { NextRequest, NextResponse } from 'next/server'
import { fetchOldeTweetVideo } from '@/lib/oldeTech'
import { isOldeTweetVideoUrl, oldeTweetId } from '@/lib/oldeLinks'

export const runtime = 'nodejs'

/**
 * GET /api/quotes/tweet-video?url= — native mp4 on an X status.
 * `play=1` streams the file (X 403s hotlinks that send our Referer).
 */
export async function GET(request: NextRequest) {
  const url = (request.nextUrl.searchParams.get('url') || '').trim()
  if (!oldeTweetId(url)) {
    return NextResponse.json({ video: null })
  }
  const play = request.nextUrl.searchParams.get('play') === '1'
  try {
    const video = await fetchOldeTweetVideo(url)
    if (!play) return NextResponse.json({ video })
    if (!video || !isOldeTweetVideoUrl(video)) {
      return new NextResponse(null, { status: 404 })
    }
    const range = request.headers.get('range')
    const upstream = await fetch(video, {
      headers: {
        'User-Agent': 'Wvrld/1.0 (tweet video)',
        ...(range ? { Range: range } : {}),
      },
      redirect: 'follow',
    })
    if (!upstream.ok || !upstream.body) {
      return new NextResponse(null, { status: upstream.status || 502 })
    }
    const headers = new Headers()
    headers.set('Content-Type', upstream.headers.get('content-type') || 'video/mp4')
    headers.set('Cache-Control', 'public, max-age=86400')
    const length = upstream.headers.get('content-length')
    if (length) headers.set('Content-Length', length)
    const contentRange = upstream.headers.get('content-range')
    if (contentRange) headers.set('Content-Range', contentRange)
    if (upstream.headers.get('accept-ranges')) {
      headers.set('Accept-Ranges', upstream.headers.get('accept-ranges')!)
    } else {
      headers.set('Accept-Ranges', 'bytes')
    }
    return new NextResponse(upstream.body, { status: upstream.status, headers })
  } catch {
    return play ? new NextResponse(null, { status: 502 }) : NextResponse.json({ video: null })
  }
}
