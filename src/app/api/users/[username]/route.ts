import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import type { UserProfileWithStats, DesktopLayout, WindowLayoutEntry } from '@/types/api'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ username: string }> }
): Promise<NextResponse<UserProfileWithStats | { error: string }>> {
  try {
    const { username } = await params

    // Try to find by slug first (new), then by username (backwards compatibility)
    let userProfile = await prisma.userProfile.findUnique({
      where: { slug: username },
      include: {
        user: {
          include: {
            urls: {
              select: {
                domain: true
              }
            }
          }
        }
      }
    })

    // If not found by slug, try username
    if (!userProfile) {
      userProfile = await prisma.userProfile.findUnique({
        where: { username },
        include: {
          user: {
            include: {
              urls: {
                select: {
                  domain: true
                }
              }
            }
          }
        }
      })
    }

    if (!userProfile) {
      return NextResponse.json(
        { error: 'User profile not found' },
        { status: 404 }
      )
    }

    // Determine if requester is the profile owner
    const session = await getServerSession(authOptions)
    const isOwner = session?.user?.email
      ? (await prisma.user.findUnique({ where: { email: session.user.email }, select: { id: true } }))?.id === userProfile.userId
      : false

    // Build layout: owner gets everything, visitors get only public windows
    let layout: DesktopLayout | null = (userProfile.layout as unknown as DesktopLayout) || null
    if (layout && !isOwner) {
      const publicWindows: Record<string, WindowLayoutEntry> = {}
      for (const [id, entry] of Object.entries(layout.windows || {})) {
        if ((entry as WindowLayoutEntry).visibility === 'public') {
          publicWindows[id] = entry as WindowLayoutEntry
        }
      }
      layout = { ...layout, windows: publicWindows }
    }

    // Calculate stats based on URL ownership
    const totalURLs = userProfile.user.urls.length
    const uniqueDomains = new Set(userProfile.user.urls.map(url => url.domain).filter(Boolean)).size

    const userProfileWithStats: UserProfileWithStats = {
      id: userProfile.id,
      userId: userProfile.userId,
      username: userProfile.username,
      slug: userProfile.slug,
      title: userProfile.title,
      description: userProfile.description,
      avatarUrl: userProfile.avatarUrl,
      avatarUrl2: userProfile.avatarUrl2,
      headerUrl: userProfile.headerUrl,
      website: userProfile.website,
      location: userProfile.location,
      generation: userProfile.generation,
      role: userProfile.user.role,
      color1: userProfile.color1,
      color2: userProfile.color2,
      nightColor1: userProfile.nightColor1 || null,
      nightColor2: userProfile.nightColor2 || null,
      imageHistory: (userProfile.imageHistory as any) || [],
      layout: layout as any,
      createdAt: userProfile.createdAt.toISOString(),
      stats: {
        totalURLs,
        uniqueDomains
      }
    }

    return NextResponse.json(userProfileWithStats)
  } catch (error) {
    console.error('User profile API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
