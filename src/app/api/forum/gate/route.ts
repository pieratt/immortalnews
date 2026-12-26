import { NextRequest, NextResponse } from 'next/server'
import {
  FORUM_GATE_COOKIE,
  FORUM_GATE_MAX_AGE_SECONDS,
  forumGateEnabled,
  forumGateToken,
  isForumGatePassword,
} from '@/lib/forumGate'

export async function GET() {
  return NextResponse.json({ enabled: forumGateEnabled() })
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { password?: unknown }
  const password = typeof body.password === 'string' ? body.password.trim() : ''

  if (!forumGateEnabled()) {
    return NextResponse.json({ error: 'Site password is not configured.', enabled: false }, { status: 500 })
  }

  if (!password || !isForumGatePassword(password)) {
    return NextResponse.json({ error: 'Wrong password.' }, { status: 401 })
  }

  const response = NextResponse.json({ success: true, enabled: true })
  response.cookies.set(FORUM_GATE_COOKIE, await forumGateToken(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: FORUM_GATE_MAX_AGE_SECONDS,
  })
  return response
}
