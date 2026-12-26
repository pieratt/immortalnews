import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

// GET - Get user's liked posts
export async function GET(): Promise<NextResponse> {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ likedPostIds: [] })
    }

    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
      include: {
        likes: {
          select: {
            postId: true
          }
        }
      }
    })

    if (!user) {
      return NextResponse.json({ likedPostIds: [] })
    }

    const likedPostIds = user.likes.map(l => l.postId)

    return NextResponse.json({ likedPostIds })
  } catch (error) {
    console.error('Error fetching likes:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// POST - Toggle like on a post
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }

    const body = await req.json()
    const postId = body.postId

    if (!postId) {
      return NextResponse.json(
        { error: 'postId is required' },
        { status: 400 }
      )
    }

    // Get authenticated user
    const user = await prisma.user.findUnique({
      where: { email: session.user.email }
    })

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    // Check if like already exists
    const existing = await prisma.like.findUnique({
      where: {
        userId_postId: {
          userId: user.id,
          postId: postId
        }
      }
    })

    if (existing) {
      // Delete the like (unlike)
      await prisma.like.delete({
        where: { id: existing.id }
      })

      // Get updated count
      const likeCount = await prisma.like.count({
        where: { postId }
      })

      return NextResponse.json({
        success: true,
        action: 'unliked',
        liked: false,
        likeCount
      })
    } else {
      // Create the like
      await prisma.like.create({
        data: {
          userId: user.id,
          postId: postId
        }
      })

      // Get updated count
      const likeCount = await prisma.like.count({
        where: { postId }
      })

      return NextResponse.json({
        success: true,
        action: 'liked',
        liked: true,
        likeCount
      })
    }
  } catch (error) {
    console.error('Error toggling like:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
