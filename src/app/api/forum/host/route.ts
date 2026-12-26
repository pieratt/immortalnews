import { NextResponse } from 'next/server'
import { FORUM_NAME } from '@/lib/siteHosts'
import { prisma } from '@/lib/prisma'
import type { UserProfileWithStats } from '@/types/api'

const HOST_CANDIDATES = ['pieratt', 'wvrld', 'srfcity', 'aenternet']

/** Forum masthead profile — first matching slug/username wins. */
export async function GET(): Promise<NextResponse<UserProfileWithStats | { error: string }>> {
  try {
    for (const handle of HOST_CANDIDATES) {
      const profile = await prisma.userProfile.findFirst({
        where: { OR: [{ slug: handle }, { username: handle }] },
        include: {
          user: {
            include: {
              urls: { select: { domain: true } },
            },
          },
        },
      })
      if (!profile) continue

      const totalURLs = profile.user.urls.length
      const uniqueDomains = new Set(profile.user.urls.map(u => u.domain).filter(Boolean)).size

      const result: UserProfileWithStats = {
        id: profile.id,
        userId: profile.userId,
        username: profile.username,
        slug: profile.slug,
        title: profile.title,
        description: profile.description,
        avatarUrl: profile.avatarUrl,
        avatarUrl2: profile.avatarUrl2,
        headerUrl: profile.headerUrl,
        imageHistory: (profile.imageHistory as unknown as UserProfileWithStats['imageHistory']) || [],
        website: profile.website,
        location: profile.location,
        generation: profile.generation,
        role: profile.user.role,
        color1: profile.color1,
        color2: profile.color2,
        nightColor1: profile.nightColor1,
        nightColor2: profile.nightColor2,
        createdAt: profile.createdAt.toISOString(),
        stats: { totalURLs, uniqueDomains },
      }
      return NextResponse.json(result)
    }

    const fallback = await prisma.userProfile.findFirst({
      orderBy: { id: 'asc' },
      include: {
        user: { include: { urls: { select: { domain: true } } } },
      },
    })
    if (!fallback) {
      return NextResponse.json({ error: 'No profiles in database' }, { status: 404 })
    }

    const totalURLs = fallback.user.urls.length
    const uniqueDomains = new Set(fallback.user.urls.map(u => u.domain).filter(Boolean)).size
    return NextResponse.json({
      id: fallback.id,
      userId: fallback.userId,
      username: fallback.username,
      slug: fallback.slug,
      title: fallback.title ?? FORUM_NAME,
      description: fallback.description ?? 'People building a new beautiful internet',
      avatarUrl: fallback.avatarUrl,
      avatarUrl2: fallback.avatarUrl2,
      headerUrl: fallback.headerUrl,
      imageHistory: [],
      website: fallback.website,
      location: fallback.location,
      generation: fallback.generation,
      role: fallback.user.role,
      color1: fallback.color1,
      color2: fallback.color2,
      nightColor1: fallback.nightColor1,
      nightColor2: fallback.nightColor2,
      createdAt: fallback.createdAt.toISOString(),
      stats: { totalURLs, uniqueDomains },
    })
  } catch (error) {
    console.error('[forum/host]', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
