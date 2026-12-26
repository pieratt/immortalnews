import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { FORUM_KIND, veilForumPost } from '@/lib/forumVeil'

const FORUM_MODERATOR_PROFILE_IDS = new Set([1, 2])

export interface PostWithReplies {
  id: number
  comment: string | null
  kind: string
  topic?: string | null
  createdAt: string
  updatedAt: string
  parentPostId: number | null
  rootPostId: number | null
  userProfile: {
    id: number
    username: string
    slug: string
    title: string | null
    description: string | null
    website: string | null
    generation: number | null
    avatarUrl: string | null
    color1: string
    color2: string
  }
  url: {
    id: number
    url: string
    domain: string | null
    title: string | null
    description: string | null
    image1: string | null
    metadataStatus: string
    saves: number
    clicks: number
  } | null
  replyCount: number
  likeCount: number
  replies: PostWithReplies[]
}

// GET /api/posts/[postId] - Get a single post with ALL posts in its thread
// The response includes the root post with all thread posts as "replies" (flattened, chronologically ordered)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ postId: string }> }
): Promise<NextResponse<PostWithReplies | { error: string }>> {
  try {
    const { postId } = await params
    const postIdNum = parseInt(postId, 10)

    if (isNaN(postIdNum)) {
      return NextResponse.json(
        { error: 'Invalid post ID' },
        { status: 400 }
      )
    }

    // First, find the requested post to determine the root
    const requestedPost = await prisma.post.findUnique({
      where: { id: postIdNum },
      select: { id: true, kind: true, rootPostId: true, parentPostId: true }
    })

    if (!requestedPost) {
      return NextResponse.json(
        { error: 'Post not found' },
        { status: 404 }
      )
    }

    if (requestedPost.kind !== FORUM_KIND) {
      return NextResponse.json(
        { error: 'Post not found' },
        { status: 404 }
      )
    }

    // Determine the root post ID (if this is a reply, find the root; otherwise it's the root)
    const rootId = requestedPost.rootPostId ?? (requestedPost.parentPostId ? null : requestedPost.id)
    
    // If this post is a reply but has no rootPostId set, we need to find it
    let actualRootId = rootId
    if (!actualRootId && requestedPost.parentPostId) {
      // Walk up the tree to find the root
      let currentId = requestedPost.parentPostId
      while (currentId) {
        const parent = await prisma.post.findUnique({
          where: { id: currentId },
          select: { id: true, kind: true, parentPostId: true, rootPostId: true }
        })
        if (!parent) break
        if (parent.kind !== FORUM_KIND) break
        if (!parent.parentPostId) {
          actualRootId = parent.id
          break
        }
        if (parent.rootPostId) {
          actualRootId = parent.rootPostId
          break
        }
        currentId = parent.parentPostId
      }
    }

    // If we still don't have a root, use the requested post itself
    if (!actualRootId) {
      actualRootId = postIdNum
    }

    // Fetch the root post
    const rootPost = await prisma.post.findFirst({
      where: { id: actualRootId, kind: FORUM_KIND },
      include: {
        userProfile: {
          select: {
            id: true,
            username: true,
            slug: true,
            title: true,
            description: true,
            website: true,
            generation: true,
            avatarUrl: true,
            color1: true,
            color2: true
          }
        },
        url: {
          select: {
            id: true,
            url: true,
            domain: true,
            title: true,
            description: true,
            image1: true,
            metadataStatus: true,
            saves: true,
            clicks: true
          }
        },
        _count: {
          select: {
            replies: true,
            likes: true
          }
        }
      }
    })

    if (!rootPost) {
      return NextResponse.json(
        { error: 'Root post not found' },
        { status: 404 }
      )
    }

    // Fetch ALL posts in this thread (where rootPostId matches, or parentPostId points to root)
    // This gets the entire tree flattened
    const allThreadPosts = await prisma.post.findMany({
      where: {
        kind: FORUM_KIND,
        OR: [
          { rootPostId: actualRootId },
          { parentPostId: actualRootId }
        ]
      },
      include: {
        userProfile: {
          select: {
            id: true,
            username: true,
            slug: true,
            title: true,
            description: true,
            website: true,
            generation: true,
            avatarUrl: true,
            color1: true,
            color2: true
          }
        },
        url: {
          select: {
            id: true,
            url: true,
            domain: true,
            title: true,
            description: true,
            image1: true,
            metadataStatus: true,
            saves: true,
            clicks: true
          }
        },
        _count: {
          select: {
            replies: true,
            likes: true
          }
        }
      },
      orderBy: { createdAt: 'asc' } // Chronological order - oldest first
    })

    // Build the response with root post and all replies (chronologically ordered)
    const response: PostWithReplies = {
      id: rootPost.id,
      comment: rootPost.comment,
      kind: rootPost.kind,
      topic: rootPost.topic,
      createdAt: rootPost.createdAt.toISOString(),
      updatedAt: rootPost.updatedAt.toISOString(),
      parentPostId: rootPost.parentPostId,
      rootPostId: rootPost.rootPostId,
      userProfile: rootPost.userProfile,
      url: rootPost.url,
      replyCount: allThreadPosts.length, // Total replies in thread
      likeCount: rootPost._count.likes,
      replies: allThreadPosts.map(reply => ({
        id: reply.id,
        comment: reply.comment,
        kind: reply.kind,
        topic: reply.topic,
        createdAt: reply.createdAt.toISOString(),
        updatedAt: reply.updatedAt.toISOString(),
        parentPostId: reply.parentPostId,
        rootPostId: reply.rootPostId,
        userProfile: reply.userProfile,
        url: reply.url,
        replyCount: reply._count.replies,
        likeCount: reply._count.likes,
        replies: [] // Flattened structure - no nested replies needed
      }))
    }

    const session = await getServerSession(authOptions)
    return NextResponse.json(session?.user?.email ? response : veilForumPost(response))
  } catch (error) {
    console.error('Get post API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// DELETE /api/posts/[postId] - Delete a post
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ postId: string }> }
): Promise<NextResponse<{ success: boolean; error?: string }>> {
  try {
    const { postId } = await params
    const postIdNum = parseInt(postId, 10)

    if (isNaN(postIdNum)) {
      return NextResponse.json(
        { success: false, error: 'Invalid post ID' },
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
      include: { profile: { select: { id: true } } },
    })
    
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: 'User not found' },
        { status: 403 }
      )
    }

    // Fetch the post
    const post = await prisma.post.findUnique({
      where: { id: postIdNum }
    })

    if (!post) {
      return NextResponse.json(
        { success: false, error: 'Post not found' },
        { status: 404 }
      )
    }

    // Check authorization: users can delete their own posts; profile IDs 1/2 can moderate forum-wide.
    const canModerateForum =
      post.kind === FORUM_KIND &&
      Boolean(authUser.profile?.id && FORUM_MODERATOR_PROFILE_IDS.has(authUser.profile.id))
    if (post.userId !== authUser.id && !canModerateForum) {
      return NextResponse.json(
        { success: false, error: 'Not authorized to delete this post' },
        { status: 403 }
      )
    }

    await prisma.$transaction(async tx => {
      if (!post.parentPostId) {
        await tx.post.deleteMany({
          where: {
            kind: FORUM_KIND,
            OR: [
              { rootPostId: post.id },
              { parentPostId: post.id },
            ],
          },
        })
      }

      await tx.post.delete({
        where: { id: postIdNum },
      })
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Delete post API error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
