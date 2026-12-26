import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

// GET /api/users/memberships/[userId] - Get profiles a user can post as
// Role-based access:
// - owner: can post as any profile
// - editor: can post as self + anon
// - member: can only post as self
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
): Promise<NextResponse> {
  try {
    const { userId } = await params
    
    // Check authentication
    const session = await getServerSession(authOptions)
    if (!session || !session.user?.email) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Get the authenticated user
    const authUser = await prisma.user.findUnique({
      where: { email: session.user.email }
    })

    if (!authUser) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    // Only allow users to fetch their own memberships, unless they're an owner
    if (authUser.id !== userId && authUser.role !== 'owner') {
      return NextResponse.json(
        { error: 'Forbidden' },
        { status: 403 }
      )
    }

    const profiles: Array<{
      id: number
      username: string
      slug: string
      title: string | null
      avatarUrl: string | null
      color1: string
      color2: string
    }> = []

    // Get the user's own profile
    const userProfile = await prisma.userProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        username: true,
        slug: true,
        title: true,
        avatarUrl: true,
        color1: true,
        color2: true
      }
    })

    if (userProfile) {
      profiles.push(userProfile)
    }

    // Role-based additional profiles
    if (authUser.role === 'owner') {
      // Owners can post as any profile - fetch all
      const allProfiles = await prisma.userProfile.findMany({
        where: {
          NOT: { id: userProfile?.id } // Exclude own profile (already added)
        },
        select: {
          id: true,
          username: true,
          slug: true,
          title: true,
          avatarUrl: true,
          color1: true,
          color2: true
        },
        orderBy: { username: 'asc' }
      })
      profiles.push(...allProfiles)
    } else if (authUser.role === 'editor') {
      // Editors can also post as 'anon'
      const anonProfile = await prisma.userProfile.findFirst({
        where: { username: 'anon' },
        select: {
          id: true,
          username: true,
          slug: true,
          title: true,
          avatarUrl: true,
          color1: true,
          color2: true
        }
      })
      if (anonProfile) {
        profiles.push(anonProfile)
      }
    }
    // Members can only post as themselves (already handled above)

    return NextResponse.json({
      profiles,
      role: authUser.role
    })

  } catch (error) {
    console.error('Memberships API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

