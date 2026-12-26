import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// This endpoint handles UserProfile queries only
// For playlists, use /api/playlists/[id] instead
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const userProfileId = parseInt(id)

    if (isNaN(userProfileId)) {
      return NextResponse.json(
        { error: 'Invalid user profile ID' },
        { status: 400 }
      )
    }

    const userProfile = await prisma.userProfile.findUnique({
      where: { id: userProfileId },
      include: {
        user: {
          include: {
            urls: true
          }
        }
      }
    })

    if (!userProfile) {
      return NextResponse.json(
        { error: 'User profile not found' },
        { status: 404 }
      )
    }

    const totalURLs = userProfile.user.urls.length
    const uniqueDomains = new Set(userProfile.user.urls.map(u => u.domain).filter(Boolean)).size

    const userProfileWithStats = {
      id: userProfile.id,
      username: userProfile.username,
      slug: userProfile.slug,
      title: userProfile.title,
      description: userProfile.description,
      avatarUrl: userProfile.avatarUrl,
      website: userProfile.website,
      color1: userProfile.color1,
      color2: userProfile.color2,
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
