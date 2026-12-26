import { randomBytes } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import {
  INTERVIEW_POST_GATE_COOKIE,
  interviewPostGateEnabled,
  interviewPostGateToken,
  isInterviewPostPassword,
} from '@/lib/interviewPostGate'
import { setMagazineActorCookie } from '@/lib/magazinePosts'
import { oldeProfileHandle } from '@/lib/oldeTechShared'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

const GATE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

/**
 * The front page's login: the invite code, typed straight onto the
 * page. The right code signs the visitor in. Someone already signed in
 * stays who they are; anyone else is given a new profile, under a
 * placeholder name and address they can change in Settings.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { code?: unknown }
  const code = typeof body.code === 'string' ? body.code.trim() : ''
  if (!interviewPostGateEnabled()) {
    return NextResponse.json({ error: 'No invite code is set.' }, { status: 500 })
  }
  if (!code || code.length > 200 || !isInterviewPostPassword(code)) {
    return NextResponse.json({ error: 'Wrong code.' }, { status: 401 })
  }

  const current = await getArtifactUser()
  let user = current?.email && current.profile ? current : null
  if (!user) {
    const slug = `new-${randomBytes(3).toString('hex')}`
    user = await prisma.user.create({
      data: {
        // No letter can reach this address: it only marks the account as a member's.
        email: `${slug}@invite.invalid`,
        profile: {
          create: { username: slug, slug, title: slug, color1: '#FAF9FA', color2: '#1F1E1E' },
        },
      },
      include: { profile: true },
    })
  }

  const response = NextResponse.json({ handle: oldeProfileHandle(user.profile), fresh: user !== current })
  response.cookies.set(INTERVIEW_POST_GATE_COOKIE, interviewPostGateToken(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: GATE_MAX_AGE_SECONDS,
  })
  if (user !== current) setMagazineActorCookie(response, user.id)
  return response
}
