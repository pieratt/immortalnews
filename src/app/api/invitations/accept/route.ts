import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import {
  applyMemberSession,
  completeInvitationAcceptance,
  pendingInviteInclude,
} from '@/lib/acceptInvitation'

/**
 * The invite link is the acceptance. The page posts the token once it
 * opens in a browser; the email's own prefetch must not land here.
 */
export async function POST(req: NextRequest) {
  const fetchSite = req.headers.get('sec-fetch-site')
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return NextResponse.json({ error: 'Open the invitation from the email.' }, { status: 403 })
  }

  const body = await req.json().catch(() => ({}))
  const token = typeof body?.token === 'string' ? body.token.trim() : ''
  if (!token) {
    return NextResponse.json({ error: 'Token required' }, { status: 400 })
  }

  const invitation = await prisma.invitation.findUnique({
    where: { token },
    include: pendingInviteInclude,
  })

  if (!invitation) {
    return NextResponse.json({ error: 'This invitation is no longer valid.' }, { status: 400 })
  }

  const claimedEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const result = await completeInvitationAcceptance(invitation, claimedEmail)
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }

  const response = NextResponse.json({ ok: true, fresh: result.accepted.fresh })
  applyMemberSession(response, result.accepted)
  return response
}
