import { NextRequest, NextResponse } from 'next/server'

/**
 * Same-origin favicon proxy. Google's favicon CDN sends no
 * Access-Control-Allow-Origin header, so the sandboxed postcard documents
 * (opaque origin) can't canvas-sample icon pixels for sticker tinting — a
 * crossOrigin="anonymous" load straight from google simply fails. This hop
 * re-serves the same bytes with CORS open and a long cache.
 */
export async function GET(request: NextRequest) {
  const domain = (request.nextUrl.searchParams.get('domain') || '').trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9.-]{0,252}$/.test(domain)) {
    return new NextResponse(null, { status: 400 })
  }
  const sz = request.nextUrl.searchParams.get('sz') === '32' ? 32 : 128
  let upstream: Response
  try {
    upstream = await fetch(
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=${sz}`,
      { redirect: 'follow' },
    )
  } catch {
    return new NextResponse(null, { status: 502 })
  }
  if (!upstream.ok) return new NextResponse(null, { status: 404 })
  return new NextResponse(await upstream.arrayBuffer(), {
    headers: {
      'Content-Type': upstream.headers.get('content-type') || 'image/png',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800',
    },
  })
}
