import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

interface EditURLRequest {
  urlId: number
  postId?: number  // The post associated with this URL edit
  url?: string
  title?: string | null
  comment?: string | null  // Comment is stored on the Post, not the URL
  description?: string | null
  domain?: string | null
  createdAt?: string
  newOwnerUsername?: string
}

interface EditURLResponse {
  success: boolean
  data?: {
    urlId: number
  }
  error?: string
}

export async function POST(request: NextRequest): Promise<NextResponse<EditURLResponse>> {
  try {
    const body: EditURLRequest = await request.json()
    
    if (!body.urlId) {
      return NextResponse.json(
        { success: false, error: 'Missing required field: urlId' },
        { status: 400 }
      )
    }

    // Require authentication
    const session = await getServerSession(authOptions)
    if (!session || !session.user?.email) {
      return NextResponse.json(
        { success: false, error: 'Sign in required' },
        { status: 401 }
      )
    }

    // Get authenticated user
    const authUser = await prisma.user.findUnique({ 
      where: { email: session.user.email.trim().toLowerCase() },
      include: { profile: true }
    })
    
    if (!authUser || !authUser.profile) {
      return NextResponse.json(
        { success: false, error: 'User not found' },
        { status: 403 }
      )
    }

    // Fetch the URL record
    const urlRecord = await prisma.uRL.findUnique({
      where: { id: body.urlId }
    })

    if (!urlRecord) {
      return NextResponse.json(
        { success: false, error: 'URL not found' },
        { status: 404 }
      )
    }

    // Check authorization: user must own the URL, or be a forum-wide moderator.
    const canModerateForum = authUser.role === 'owner' || authUser.role === 'admin' || authUser.profile.username === 'pieratt'
    const isUrlOwner = urlRecord.userId === authUser.id
    
    if (!canModerateForum && !isUrlOwner) {
      return NextResponse.json(
        { success: false, error: 'Not authorized to edit this URL' },
        { status: 403 }
      )
    }

    // Check if URL changed
    const urlChanged = body.url && body.url.trim() !== urlRecord.url

    // If changing owner, validate new owner exists
    let newOwnerId: string | undefined
    if (body.newOwnerUsername) {
      const newOwnerProfile = await prisma.userProfile.findFirst({
        where: {
          OR: [
            { username: body.newOwnerUsername },
            { slug: body.newOwnerUsername }
          ]
        }
      })

      if (!newOwnerProfile) {
        return NextResponse.json(
          { success: false, error: 'New owner profile not found' },
          { status: 404 }
        )
      }

      // Check authorization for new owner - regular users can only transfer to their own profile.
      if (!canModerateForum && newOwnerProfile.userId !== authUser.id) {
        return NextResponse.json(
          { success: false, error: 'Can only transfer to your own profile' },
          { status: 403 }
        )
      }

      newOwnerId = newOwnerProfile.userId
    }

    // Update URL record (note: comment is on Post, not URL)
    const urlUpdateData: {
      url?: string
      domain?: string | null
      title?: string | null
      description?: string | null
      createdAt?: Date
      metadataStatus?: string
      userId?: string
    } = {}
    
    if (body.url !== undefined && body.url.trim()) {
      urlUpdateData.url = body.url.trim()
      urlUpdateData.domain = body.domain?.trim() || extractDomain(body.url.trim())
    }
    if (body.title !== undefined) {
      urlUpdateData.title = body.title?.trim() || null
    }
    if (body.description !== undefined) {
      urlUpdateData.description = body.description?.trim() || null
    }
    if (body.domain !== undefined) {
      urlUpdateData.domain = body.domain?.trim() || null
    }
    if (body.createdAt !== undefined) {
      urlUpdateData.createdAt = new Date(body.createdAt)
    }
    if (newOwnerId !== undefined) {
      urlUpdateData.userId = newOwnerId
    }
    
    // If URL changed, mark metadata as PENDING for re-processing
    if (urlChanged) {
      urlUpdateData.metadataStatus = 'PENDING'
    }

    if (Object.keys(urlUpdateData).length > 0) {
      await prisma.uRL.update({
        where: { id: body.urlId },
        data: urlUpdateData
      })
    }

    // Update the Post's comment if postId and comment are provided
    if (body.postId !== undefined && body.comment !== undefined) {
      await prisma.post.update({
        where: { id: body.postId },
        data: { comment: body.comment?.trim() || null }
      })
    }

    // If URL changed, trigger metadata processing
    if (urlChanged) {
      triggerMetadataProcessing().catch(error => {
        console.error('Failed to trigger metadata processing:', error)
      })
    }

    return NextResponse.json({
      success: true,
      data: {
        urlId: body.urlId
      }
    })

  } catch (error) {
    console.error('Edit URL API error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// Helper function to trigger metadata processing
async function triggerMetadataProcessing(): Promise<void> {
  try {
    const baseUrl = process.env.NEXTAUTH_URL || process.env.VERCEL_URL || 'http://localhost:3000'
    await fetch(`${baseUrl}/api/metadata`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    })
  } catch (error) {
    console.error('Failed to trigger metadata processing:', error)
  }
}

function extractDomain(url: string): string {
  try {
    const parsed = new URL(url)
    return parsed.hostname
  } catch {
    return 'unknown'
  }
}
