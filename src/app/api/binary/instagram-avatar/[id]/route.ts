import { NextResponse } from 'next/server'
import { ensureBinaryInstagramAvatar } from '@/lib/binaryIngest'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * GET /api/binary/instagram-avatar/:id — durable account face for a
 * classified Instagram library row. Profile CDNs 403 in the browser.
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
    const avatar = await ensureBinaryInstagramAvatar(id)
    if (!avatar) return new NextResponse(null, { status: 404 })
    return NextResponse.redirect(avatar, {
      headers: { 'Cache-Control': 'public, max-age=86400' },
    })
  } catch {
    return new NextResponse(null, { status: 502 })
  }
}
