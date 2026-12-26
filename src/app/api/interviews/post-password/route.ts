import { NextRequest, NextResponse } from 'next/server'
import {
  INTERVIEW_POST_GATE_COOKIE,
  interviewPostGateEnabled,
  interviewPostGateToken,
  isInterviewPostPassword,
} from '@/lib/interviewPostGate'

const POST_GATE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

export async function GET() {
  return NextResponse.json({ enabled: interviewPostGateEnabled() })
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { password?: unknown }
  const password = typeof body.password === 'string' ? body.password.trim() : ''

  if (!interviewPostGateEnabled()) {
    return NextResponse.json({ error: 'Posting password is not configured.', enabled: false }, { status: 500 })
  }

  if (!password || !isInterviewPostPassword(password)) {
    return NextResponse.json({ error: 'Wrong password.' }, { status: 401 })
  }

  const response = NextResponse.json({ success: true, enabled: true })
  response.cookies.set(INTERVIEW_POST_GATE_COOKIE, interviewPostGateToken(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: POST_GATE_MAX_AGE_SECONDS,
  })
  return response
}
