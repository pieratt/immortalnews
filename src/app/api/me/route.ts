// GET /api/me
// Returns the current user's profile slug + a few headline counts.
// Lightweight helper for the /onboard page and any header chrome that
// needs "where do I link my own avatar?" without a full user fetch.

import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { ensureMemberProfile } from '@/lib/memberProfiles'

export const dynamic = 'force-dynamic'

export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const userId = (session?.user as any)?.id as string | undefined
  if (!userId) return NextResponse.json({ authenticated: false }, { status: 401 })

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      profile: {
        select: {
          id: true,
          slug: true,
          username: true,
          avatarUrl: true,
          description: true,
        },
      },
    },
  })
  if (!user) return NextResponse.json({ authenticated: false }, { status: 401 })

  let profile = user.profile
  if (!profile) {
    const createdProfile = await ensureMemberProfile(user)
    profile = await prisma.userProfile.findUnique({
      where: { id: createdProfile.id },
      select: {
        id: true,
        slug: true,
        username: true,
        avatarUrl: true,
        description: true,
      },
    })
  }

  if (!profile) return NextResponse.json({ authenticated: true, slug: null })

  const [imageCount, clusterCount] = await Promise.all([
    prisma.image.count({ where: { userId } }),
    prisma.userCluster.count({ where: { userId } }),
  ])

  return NextResponse.json({
    authenticated: true,
    slug: profile.slug,
    username: profile.username,
    avatarUrl: profile.avatarUrl,
    description: profile.description,
    imageCount,
    clusterCount,
  })
}
