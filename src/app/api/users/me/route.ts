import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { ensureMemberProfile } from '@/lib/memberProfiles'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    include: {
      profile: {
        select: {
          id: true,
          username: true,
          slug: true,
          title: true,
          avatarUrl: true,
          avatarUrl2: true,
          color1: true,
          color2: true,
        }
      }
    }
  })

  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  let profile = user.profile
  if (!profile) {
    const createdProfile = await ensureMemberProfile(user)
    profile = await prisma.userProfile.findUnique({
      where: { id: createdProfile.id },
      select: {
        id: true,
        username: true,
        slug: true,
        title: true,
        avatarUrl: true,
        avatarUrl2: true,
        color1: true,
        color2: true,
      },
    })
  }

  if (!profile) {
    return NextResponse.json({ error: 'No profile' }, { status: 404 })
  }

  return NextResponse.json({ profile, role: user.role })
}
