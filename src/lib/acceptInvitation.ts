import { randomUUID } from 'crypto'
import { NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { ensureMemberProfile } from '@/lib/memberProfiles'
import { setMagazineActorCookie } from '@/lib/magazinePosts'

/** Browser cookie cap is 400 days. Visits inside that window extend it again. */
export const MEMBER_SESSION_MAX_AGE_SECONDS = 400 * 24 * 60 * 60

export const pendingInviteInclude = {
  inviter: {
    include: {
      profile: { select: { id: true, generation: true } },
    },
  },
} as const

export type PendingInvite = Prisma.InvitationGetPayload<{ include: typeof pendingInviteInclude }>

export type AcceptedInvite = {
  fresh: boolean
  userId: string
  sessionToken: string
  expires: Date
}

function sessionCookieName() {
  const secure = (process.env.NEXTAUTH_URL || '').startsWith('https://')
  return {
    secure,
    name: secure ? '__Secure-next-auth.session-token' : 'next-auth.session-token',
  }
}

export function applyMemberSession(response: NextResponse, accepted: AcceptedInvite) {
  const cookie = sessionCookieName()
  response.cookies.set(cookie.name, accepted.sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cookie.secure,
    path: '/',
    maxAge: MEMBER_SESSION_MAX_AGE_SECONDS,
    expires: accepted.expires,
  })
  setMagazineActorCookie(response, accepted.userId)
}

/**
 * Turn a pending invitation into a member session.
 * Open links take the email the guest typed. Named invites keep theirs.
 */
export async function completeInvitationAcceptance(
  invitation: PendingInvite,
  claimedEmail: string,
): Promise<{ ok: true; accepted: AcceptedInvite } | { ok: false; status: number; error: string }> {
  if (invitation.status === 'expired') {
    return { ok: false, status: 400, error: 'This invitation is no longer valid.' }
  }
  if (invitation.status !== 'pending') {
    return { ok: false, status: 400, error: 'This invitation has already been used.' }
  }

  const openLink = !invitation.email
  if (openLink && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claimedEmail)) {
    return { ok: false, status: 400, error: 'Enter an email address.' }
  }
  const email = openLink ? claimedEmail : invitation.email!.trim().toLowerCase()

  let user = await prisma.user.findUnique({
    where: { email },
    include: { profile: true },
  })
  if (openLink && user) {
    return {
      ok: false,
      status: 409,
      error: 'This email already has an account. Sign in instead.',
    }
  }
  if (!user) {
    user = await prisma.user.create({
      data: { email, emailVerified: new Date() },
      include: { profile: true },
    })
  } else if (!user.emailVerified) {
    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: new Date() },
    })
  }

  const member = user
  const hadProfile = Boolean(member.profile)
  const profile = await ensureMemberProfile(member)
  if (!hadProfile) {
    const generation = (invitation.inviter.profile?.generation || 1) + 1
    await prisma.userProfile.update({
      where: { id: profile.id },
      data: { generation },
    })
  }

  const inviterProfileId = invitation.inviter.profile?.id
  const claimed = await prisma.$transaction(async tx => {
    const updated = await tx.invitation.updateMany({
      where: { id: invitation.id, status: 'pending' },
      data: {
        status: 'accepted',
        acceptedAt: new Date(),
        acceptedUserId: member.id,
        ...(openLink ? { email } : {}),
      },
    })
    if (updated.count === 0) return false
    if (!inviterProfileId) return true

    await tx.relationship.upsert({
      where: {
        followerId_userProfileId: {
          followerId: invitation.inviterUserId,
          userProfileId: profile.id,
        },
      },
      update: { type: 'neighbor', status: 'active' },
      create: {
        followerId: invitation.inviterUserId,
        userProfileId: profile.id,
        type: 'neighbor',
        status: 'active',
      },
    })
    await tx.relationship.upsert({
      where: {
        followerId_userProfileId: {
          followerId: member.id,
          userProfileId: inviterProfileId,
        },
      },
      update: { type: 'neighbor', status: 'active' },
      create: {
        followerId: member.id,
        userProfileId: inviterProfileId,
        type: 'neighbor',
        status: 'active',
      },
    })
    return true
  })

  if (!claimed) {
    return { ok: false, status: 400, error: 'This invitation has already been used.' }
  }

  const sessionToken = randomUUID()
  const expires = new Date(Date.now() + MEMBER_SESSION_MAX_AGE_SECONDS * 1000)
  await prisma.session.create({
    data: { sessionToken, userId: member.id, expires },
  })

  return {
    ok: true,
    accepted: { fresh: !hadProfile, userId: member.id, sessionToken, expires },
  }
}
