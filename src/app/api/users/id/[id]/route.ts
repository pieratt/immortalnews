import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import type { UserProfileWithStats } from '@/types/api'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse<UserProfileWithStats | { error: string }>> {
  try {
    const { id } = await params
    const userId = parseInt(id, 10)

    if (isNaN(userId)) {
      return NextResponse.json(
        { error: 'Invalid user ID' },
        { status: 400 }
      )
    }

    const userProfile = await prisma.userProfile.findUnique({
      where: { id: userId },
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

    if (!userProfile) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    // Calculate stats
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
      imageHistory: (userProfile.imageHistory as any) || [],
      website: userProfile.website,
      location: userProfile.location,
      generation: userProfile.generation,
      role: userProfile.user.role,
      color1: userProfile.color1,
      color2: userProfile.color2,
      nightColor1: userProfile.nightColor1,
      nightColor2: userProfile.nightColor2,
      createdAt: userProfile.createdAt.toISOString(),
      stats: {
        totalURLs,
        uniqueDomains
      }
    }

    return NextResponse.json(userProfileWithStats)
  } catch (error) {
    console.error('User API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse<{ success: boolean } | { error: string }>> {
  try {
    const { id } = await params
    const userId = parseInt(id, 10)

    if (isNaN(userId)) {
      return NextResponse.json(
        { error: 'Invalid user ID' },
        { status: 400 }
      )
    }

    // Require authentication
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    // Get authenticated user
    const authUser = await prisma.user.findUnique({
      where: { email: session.user.email },
      include: { profile: true }
    })

    if (!authUser || !authUser.profile) {
      return NextResponse.json({ error: 'User not found' }, { status: 403 })
    }

    // Get the profile being edited
    const targetProfile = await prisma.userProfile.findUnique({
      where: { id: userId }
    })

    if (!targetProfile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    // Authorization: must be the profile owner or have owner role
    if (targetProfile.userId !== authUser.id && authUser.role !== 'owner') {
      return NextResponse.json({ error: 'Not authorized to edit this profile' }, { status: 403 })
    }

    const body = await request.json()
    const { color1, color2, avatarPublicId, avatarUrl, avatarPublicId2, avatarUrl2, headerPublicId, headerUrl, username, title, description, website, location, imageHistory, swapAvatars } = body

    // Validate hex colors
    const hexColorRegex = /^#[0-9A-F]{6}$/i
    if (color1 && !hexColorRegex.test(color1)) {
      return NextResponse.json(
        { error: 'Invalid color1 format. Must be hex format like #FF0000' },
        { status: 400 }
      )
    }
    if (color2 && !hexColorRegex.test(color2)) {
      return NextResponse.json(
        { error: 'Invalid color2 format. Must be hex format like #FF0000' },
        { status: 400 }
      )
    }

    // Update user profile
    const updateData: { 
      color1?: string; 
      color2?: string; 
      avatarPublicId?: string | null; 
      avatarUrl?: string | null;
      avatarPublicId2?: string | null;
      avatarUrl2?: string | null;
      headerPublicId?: string | null;
      headerUrl?: string | null;
      imageHistory?: any;
      username?: string;
      title?: string | null;
      description?: string | null;
      website?: string | null;
      location?: string | null;
    } = {}
    
    // Handle avatar swap request (swap primary and secondary avatars)
    if (swapAvatars === true) {
      const tempUrl = targetProfile.avatarUrl
      const tempPublicId = targetProfile.avatarPublicId
      updateData.avatarUrl = targetProfile.avatarUrl2 || null
      updateData.avatarPublicId = targetProfile.avatarPublicId2 || null
      updateData.avatarUrl2 = tempUrl || null
      updateData.avatarPublicId2 = tempPublicId || null
    } else {
      if (color1) updateData.color1 = color1
      if (color2) updateData.color2 = color2
      if (avatarPublicId) updateData.avatarPublicId = avatarPublicId
      if (avatarUrl) updateData.avatarUrl = avatarUrl
      if (avatarPublicId2 !== undefined) updateData.avatarPublicId2 = avatarPublicId2 || null
      if (avatarUrl2 !== undefined) updateData.avatarUrl2 = avatarUrl2 || null
      if (headerPublicId !== undefined) updateData.headerPublicId = headerPublicId || null
      if (headerUrl !== undefined) updateData.headerUrl = headerUrl || null
      if (imageHistory !== undefined) updateData.imageHistory = imageHistory
      if (typeof username === 'string' && username.trim()) updateData.username = username.trim()
      if (typeof title === 'string' || title === null) updateData.title = title ?? null
      if (typeof description === 'string' || description === null) updateData.description = description ?? null
      if (typeof website === 'string' && website.trim()) updateData.website = website.trim()
      if (typeof location === 'string' || location === null) updateData.location = location ?? null
    }

    // If no fields were provided, treat as no-op
    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ success: true })
    }

    let updatedUserProfile
    try {
      updatedUserProfile = await prisma.userProfile.update({
        where: { id: userId },
        data: updateData
      })
    } catch (err: any) {
      if (err?.code === 'P2002') {
        return NextResponse.json({ error: 'Username already taken' }, { status: 409 })
      }
      throw err
    }

    if (!updatedUserProfile) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('User profile update error:', error)
    const message = typeof error?.message === 'string' ? error.message : 'Internal server error'
    return NextResponse.json(
      { error: message },
      { status: 500 }
    )
  }
}
