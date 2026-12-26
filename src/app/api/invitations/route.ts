import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'
import { Resend } from 'resend'
import { PRODUCT_NAME, SAND_AUTH_EMAIL_FROM_DEFAULT } from '@/lib/siteHosts'

const INVITE_EMAIL_FROM = process.env.SAND_AUTH_EMAIL_FROM || SAND_AUTH_EMAIL_FROM_DEFAULT

async function requireInviteUser() {
  const user = await getArtifactUser()
  if (!user?.email) return null
  return user
}

export async function GET() {
  const actor = await requireInviteUser()
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { id: true, inviteCredits: true },
  })
  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  const invitations = await prisma.invitation.findMany({
    where: { inviterUserId: user.id },
    orderBy: { createdAt: 'desc' },
  })

  // Resolve accepted invites to a handle so the UI can show who they became.
  const acceptedIds = invitations
    .map(invite => invite.acceptedUserId)
    .filter((id): id is string => Boolean(id))
  const profiles = acceptedIds.length
    ? await prisma.userProfile.findMany({
        where: { userId: { in: acceptedIds } },
        select: { userId: true, slug: true, username: true },
      })
    : []
  const handleByUserId = new Map(
    profiles.map(profile => [profile.userId, profile.slug || profile.username]),
  )

  const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3010'
  const openLink = invitations.find(invite => invite.status === 'pending' && !invite.email)

  return NextResponse.json({
    credits: user.inviteCredits,
    shareUrl: openLink ? `${baseUrl}/invite/${openLink.token}` : null,
    invitations: invitations.map(invite => ({
      id: invite.id,
      email: invite.email,
      status: invite.status,
      createdAt: invite.createdAt,
      acceptedAt: invite.acceptedAt,
      acceptedHandle: invite.acceptedUserId
        ? handleByUserId.get(invite.acceptedUserId) || null
        : null,
    })),
  })
}

export async function POST(req: NextRequest) {
  const actor = await requireInviteUser()
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    include: { profile: { select: { username: true } } },
  })
  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  const body = await req.json()
  const { emails, message, link } = body as { emails?: string[]; message?: string; link?: boolean }

  if (link) {
    const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3010'
    const existing = await prisma.invitation.findFirst({
      where: { inviterUserId: user.id, status: 'pending', email: null },
      orderBy: { createdAt: 'desc' },
    })
    if (existing) {
      return NextResponse.json({
        shareUrl: `${baseUrl}/invite/${existing.token}`,
        credits: user.inviteCredits ?? 0,
        created: false,
      })
    }
    if ((user.inviteCredits ?? 0) <= 0) {
      return NextResponse.json(
        { error: 'No invitations at this time', code: 'no_credits' },
        { status: 403 },
      )
    }
    const spent = await prisma.user.updateMany({
      where: { id: user.id, inviteCredits: { gt: 0 } },
      data: { inviteCredits: { decrement: 1 } },
    })
    if (spent.count === 0) {
      return NextResponse.json(
        { error: 'No invitations at this time', code: 'no_credits' },
        { status: 403 },
      )
    }
    const invitation = await prisma.invitation.create({
      data: {
        inviterUserId: user.id,
        email: null,
        message: message || null,
        token: crypto.randomUUID(),
      },
    })
    const fresh = await prisma.user.findUnique({
      where: { id: user.id },
      select: { inviteCredits: true },
    })
    return NextResponse.json({
      shareUrl: `${baseUrl}/invite/${invitation.token}`,
      credits: fresh?.inviteCredits ?? 0,
      created: true,
      id: invitation.id,
    })
  }

  if (!emails?.length) {
    return NextResponse.json({ error: 'At least one email required' }, { status: 400 })
  }

  if ((user.inviteCredits ?? 0) <= 0) {
    return NextResponse.json(
      { error: 'No invitations at this time', code: 'no_credits' },
      { status: 403 },
    )
  }

  const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3010'
  const resendApiKey = process.env.RESEND_API_KEY
  const from = INVITE_EMAIL_FROM
  const username = user.profile?.username || 'someone'

  const results = await Promise.allSettled(
    emails.map(async (email: string) => {
      const normalized = email.trim().toLowerCase()

      const existing = await prisma.invitation.findFirst({
        where: { email: normalized, inviterUserId: user.id },
      })
      if (existing) {
        // Re-inviting the same address costs nothing.
        return { email: normalized, status: 'already_invited' as const }
      }

      // A credit is spent on send. The conditional decrement is the spend:
      // if credits are gone (raced away by a parallel request), no invite.
      const spent = await prisma.user.updateMany({
        where: { id: user.id, inviteCredits: { gt: 0 } },
        data: { inviteCredits: { decrement: 1 } },
      })
      if (spent.count === 0) {
        return { email: normalized, status: 'no_credits' as const }
      }

      const invitation = await prisma.invitation.create({
        data: {
          inviterUserId: user.id,
          email: normalized,
          message: message || null,
          token: crypto.randomUUID(),
        },
      })

      const inviteUrl = `${baseUrl}/invite/${invitation.token}`

      if (resendApiKey) {
        try {
          const resend = new Resend(resendApiKey)
          await resend.emails.send({
            from,
            to: normalized,
            subject: `You've been invited to ${PRODUCT_NAME}`,
            text: `You've been invited to ${PRODUCT_NAME} by @${username}.${message ? `\n\n"${message}"` : ''}\n\nAccept membership by clicking here:\n${inviteUrl}`,
            html: `<p>You've been invited to ${PRODUCT_NAME} by <strong>@${username}</strong>.</p>${message ? `<p style="color:#888;font-style:italic">"${message}"</p>` : ''}<p><a href="${inviteUrl}">Accept membership by clicking here</a></p>`,
          })
        } catch (e) {
          console.error('Failed to send invitation email:', e)
        }
      } else {
        console.log('Invitation link for', normalized, ':', inviteUrl)
      }

      return { email: normalized, status: 'sent' as const, id: invitation.id }
    })
  )

  type InvitationResult =
    | { email: string; status: 'already_invited' }
    | { email: string; status: 'no_credits' }
    | { email: string; status: 'sent'; id: number }
  const sent = results
    .filter((r): r is PromiseFulfilledResult<InvitationResult> => r.status === 'fulfilled')
    .map(r => r.value)

  const fresh = await prisma.user.findUnique({
    where: { id: user.id },
    select: { inviteCredits: true },
  })

  return NextResponse.json({ results: sent, credits: fresh?.inviteCredits ?? 0 })
}
