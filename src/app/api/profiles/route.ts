import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// This endpoint handles UserProfile queries only
// For playlists, use /api/playlists instead
export async function GET() {
  try {
    // Fetch all user profiles
    const userProfiles = await prisma.userProfile.findMany({
      select: {
        id: true,
        userId: true,
        username: true,
        slug: true,
        title: true,
        description: true,
        avatarUrl: true,
        color1: true,
        color2: true,
      },
      orderBy: {
        id: 'asc'
      }
    })

    return NextResponse.json(userProfiles)
  } catch (error) {
    console.error('Error fetching user profiles:', error)
    return NextResponse.json({ error: 'Failed to fetch user profiles' }, { status: 500 })
  }
}
