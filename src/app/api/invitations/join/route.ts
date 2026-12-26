import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import {
  applyMemberSession,
  completeInvitationAcceptance,
  pendingInviteInclude,
  type PendingInvite,
} from '@/lib/acceptInvitation'
import { normalizeWaitlistEmail } from '@/lib/waitlist'

const WAITLIST_COOKIE = 'wvrld-waitlist'
const WAITLIST_MAX_AGE = 60 * 60 * 24 * 30

function sameOrigin(req: NextRequest) {
  const fetchSite = req.headers.get('sec-fetch-site')
  return !fetchSite || fetchSite === 'same-origin' || fetchSite === 'none'
}

function waitlistCookie(response: NextResponse, email: string) {
  const secure = (process.env.NEXTAUTH_URL || '').startsWith('https://')
  response.cookies.set(WAITLIST_COOKIE, email, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: WAITLIST_MAX_AGE,
  })
}

function clearWaitlistCookie(response: NextResponse) {
  const secure = (process.env.NEXTAUTH_URL || '').startsWith('https://')
  response.cookies.set(WAITLIST_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: 0,
  })
}

async function inviteForEmail(email: string, token: string) {
  const named = await prisma.invitation.findFirst({
    where: { email, status: 'pending' },
    include: pendingInviteInclude,
    orderBy: { createdAt: 'desc' },
  })
  if (named) return named
  if (!token) return null
  const linked = await prisma.invitation.findUnique({
    where: { token },
    include: pendingInviteInclude,
  })
  if (!linked || linked.status !== 'pending') return null
  if (linked.email && linked.email.trim().toLowerCase() !== email) return null
  return linked
}

async function acceptOrWaitlist(invitation: PendingInvite | null, email: string) {
  if (invitation) {
    const result = await completeInvitationAcceptance(invitation, email)
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status })
    }
    const response = NextResponse.json({ ok: true, invited: true, fresh: result.accepted.fresh })
    applyMemberSession(response, result.accepted)
    return response
  }

  const user = await prisma.user.findUnique({ where: { email } })
  if (user) {
    return NextResponse.json(
      { error: 'This email already has an account. Sign in instead.' },
      { status: 409 },
    )
  }

  await prisma.waitlistEntry.upsert({
    where: { email },
    update: {},
    create: { email, name: '' },
  })
  const response = NextResponse.json({ ok: true, waitlisted: true })
  waitlistCookie(response, email)
  return response
}

/** Email on a pending invitation joins. Any other address is waitlisted. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) {
    return NextResponse.json({ error: 'Open this from the site.' }, { status: 403 })
  }

  const body = await req.json().catch(() => ({}))
  const email = normalizeWaitlistEmail(body?.email)
  if (!email) {
    return NextResponse.json({ error: 'Enter an email address.' }, { status: 400 })
  }
  const token = typeof body?.token === 'string' ? body.token.trim() : ''
  const invitation = await inviteForEmail(email, token)
  return acceptOrWaitlist(invitation, email)
}

/** Drops the address this browser just added to the waitlist. */
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) {
    return NextResponse.json({ error: 'Open this from the site.' }, { status: 403 })
  }

  const email = normalizeWaitlistEmail(req.cookies.get(WAITLIST_COOKIE)?.value)
  if (!email) {
    return NextResponse.json({ error: 'Nothing to remove.' }, { status: 400 })
  }

  await prisma.waitlistEntry.deleteMany({
    where: { email, status: 'waiting' },
  })
  const response = NextResponse.json({ ok: true, removed: true })
  clearWaitlistCookie(response)
  return response
}
