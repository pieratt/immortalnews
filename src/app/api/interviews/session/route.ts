import { NextRequest, NextResponse } from 'next/server'
import {
  clearMagazineActorCookie,
  ensureMagazineUser,
  getMagazineSessionUser,
  setMagazineActorCookie,
  updateMagazineUser,
} from '@/lib/magazinePosts'
import {
  clearInterviewPostGateCookie,
  hasInterviewPostGate,
  interviewPostGateEnabled,
} from '@/lib/interviewPostGate'
import { ARTIFACT_GUEST_COOKIE } from '@/lib/artifactAuth'
import { normalizeEmail, validateMakerHandle } from '@/lib/interviews'
import { prisma } from '@/lib/prisma'

function sessionJson(user: Awaited<ReturnType<typeof getMagazineSessionUser>>) {
  if (!user?.profile) return { authenticated: false }
  return {
    authenticated: true,
    user: {
      id: user.id,
      email: user.email || '',
      makerHandle: user.profile.slug || user.profile.username,
      username: user.profile.username,
      slug: user.profile.slug,
    },
  }
}

export async function GET(request: NextRequest) {
  const user = await getMagazineSessionUser(request)
  return NextResponse.json({
    ...sessionJson(user),
    gateEnabled: interviewPostGateEnabled(),
    canCreateUser: hasInterviewPostGate(request),
  })
}

export async function POST(request: NextRequest) {
  if (!interviewPostGateEnabled()) {
    return NextResponse.json(
      { error: 'Posting password is not configured.', code: 'post_password_not_configured' },
      { status: 500 }
    )
  }
  if (!hasInterviewPostGate(request)) {
    return NextResponse.json(
      { error: 'Password required.', code: 'post_password_required', enabled: true },
      { status: 401 }
    )
  }

  const body = (await request.json().catch(() => ({}))) as {
    email?: unknown
    makerHandle?: unknown
  }
  const handleError = validateMakerHandle(typeof body.makerHandle === 'string' ? body.makerHandle : '')
  if (handleError) return NextResponse.json({ error: handleError }, { status: 400 })

  try {
    // Upsert-by-email so "log in as pieratt" switches the actor cookie off a
    // stale wvrld/guest identity instead of trying to rename that identity.
    const identity = await ensureMagazineUser(body.email, body.makerHandle)
    const response = NextResponse.json(sessionJson({ ...identity.user, profile: identity.profile }))
    setMagazineActorCookie(response, identity.user.id)
    return response
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not create user.' },
      { status: 400 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  const current = await getMagazineSessionUser(request)
  if (!current) return NextResponse.json({ error: 'Login required.', code: 'login_required' }, { status: 401 })

  const body = (await request.json().catch(() => ({}))) as {
    email?: unknown
    makerHandle?: unknown
  }
  const nextEmail = normalizeEmail(body.email)
  // An unused address is a rename of this account. An address that
  // already belongs to someone else is a switch, and still needs the
  // site password.
  if (nextEmail && nextEmail !== (current.email || '').toLowerCase()) {
    const emailOwner = await prisma.user.findFirst({
      where: { email: nextEmail, id: { not: current.id } },
      select: { id: true },
    })
    if (emailOwner) {
      if (!hasInterviewPostGate(request) && interviewPostGateEnabled()) {
        return NextResponse.json(
          { error: 'Password required.', code: 'post_password_required', enabled: true },
          { status: 401 }
        )
      }
      const handleError = validateMakerHandle(typeof body.makerHandle === 'string' ? body.makerHandle : '')
      if (handleError) return NextResponse.json({ error: handleError }, { status: 400 })
      try {
        const identity = await ensureMagazineUser(body.email, body.makerHandle)
        const response = NextResponse.json(sessionJson({ ...identity.user, profile: identity.profile }))
        setMagazineActorCookie(response, identity.user.id)
        return response
      } catch (error) {
        return NextResponse.json(
          { error: error instanceof Error ? error.message : 'Could not switch user.' },
          { status: 400 }
        )
      }
    }
  }

  const handleError = validateMakerHandle(typeof body.makerHandle === 'string' ? body.makerHandle : '')
  if (handleError) return NextResponse.json({ error: handleError }, { status: 400 })

  try {
    const identity = await updateMagazineUser(current.id, body.email, body.makerHandle)
    const response = NextResponse.json(sessionJson({ ...identity.user, profile: identity.profile }))
    setMagazineActorCookie(response, identity.user.id)
    return response
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not update user.' },
      { status: 400 }
    )
  }
}

export async function DELETE() {
  const response = NextResponse.json({
    authenticated: false,
    canCreateUser: false,
    gateEnabled: interviewPostGateEnabled(),
  })
  clearMagazineActorCookie(response)
  clearInterviewPostGateCookie(response)
  response.cookies.set(ARTIFACT_GUEST_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
  return response
}
