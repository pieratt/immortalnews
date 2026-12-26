import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const token = searchParams.get('token')

  if (!token) {
    return NextResponse.json({ error: 'Token required' }, { status: 400 })
  }

  const invitation = await prisma.invitation.findUnique({
    where: { token },
    include: {
      inviter: {
        include: {
          profile: {
            select: { username: true, slug: true, avatarUrl: true, color1: true, color2: true, generation: true },
          },
        },
      },
    },
  })

  if (!invitation) {
    return NextResponse.json({ error: 'Invitation not found' }, { status: 404 })
  }

  if (invitation.status === 'expired') {
    return NextResponse.json({ error: 'Invitation expired' }, { status: 410 })
  }

  return NextResponse.json({
    invitation: {
      id: invitation.id,
      email: invitation.email,
      message: invitation.message,
      status: invitation.status,
      createdAt: invitation.createdAt.toISOString(),
    },
    inviter: invitation.inviter.profile ? {
      username: invitation.inviter.profile.username,
      slug: invitation.inviter.profile.slug,
      avatarUrl: invitation.inviter.profile.avatarUrl,
      color1: invitation.inviter.profile.color1,
      color2: invitation.inviter.profile.color2,
    } : null,
  })
}
