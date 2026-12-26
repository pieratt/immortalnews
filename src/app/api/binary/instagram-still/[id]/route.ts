import { NextResponse } from 'next/server'
import { ensureBinaryInstagramStill } from '@/lib/binaryIngest'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * GET /api/binary/instagram-still/:id — durable still for a classified
 * Instagram library row. Existing CDN hotlinks 403 in the browser; this
 * remirrors through Iframely / Cloudinary and redirects there.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: raw } = await params
  const id = Number.parseInt(raw, 10)
  if (!Number.isFinite(id) || id < 1) {
    return new NextResponse(null, { status: 404 })
  }
  try {
    const still = await ensureBinaryInstagramStill(id)
    if (!still) return new NextResponse(null, { status: 404 })
    return NextResponse.redirect(still, {
      headers: { 'Cache-Control': 'public, max-age=86400' },
    })
  } catch {
    return new NextResponse(null, { status: 502 })
  }
}
