import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getArtifactAdminActor, SAND_INHABIT_COOKIE } from '@/lib/artifactAuth'
import { canonicalOldeAiHandle } from '@/lib/oldeTechShared'

export const runtime = 'nodejs'

/**
 * POST /api/inhabit { handle } — the admin body-swap. Sets the
 * inhabit cookie to the chosen member's user id; picking your own handle
 * takes the costume off. Authorization rides the REAL identity
 * (getArtifactAdminActor), so an admin mid-swap can always swap again.
 */
export async function POST(request: NextRequest) {
  const admin = await getArtifactAdminActor()
  if (!admin) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = (await request.json().catch(() => ({}))) as { handle?: unknown }
  const requested = typeof body.handle === 'string' ? body.handle.trim().toLowerCase() : ''
  const handle = canonicalOldeAiHandle(requested) ?? requested
  if (!handle) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const profile = await prisma.userProfile.findFirst({
    where: { OR: [{ slug: handle }, { username: handle }] },
    select: { userId: true, slug: true, username: true },
  })
  if (!profile) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  const response = NextResponse.json({ ok: true, handle: profile.slug || profile.username })
  const cookie = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  }
  if (profile.userId === admin.id) {
    response.cookies.set(SAND_INHABIT_COOKIE, '', { ...cookie, maxAge: 0 })
  } else {
    response.cookies.set(SAND_INHABIT_COOKIE, profile.userId, {
      ...cookie,
      maxAge: 60 * 60 * 24,
    })
  }
  return response
}
