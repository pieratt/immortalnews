import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { FORUM_KIND, FORUM_TOPICS } from '@/lib/forumVeil'
import { isImageUrl } from '@/lib/utils'

// POST /api/posts/edit - Edit a post (title/comment and owner)
export async function POST(request: NextRequest): Promise<NextResponse<{ success: boolean; error?: string }>> {
  try {
    const body = await request.json()
    const { postId, title, newOwnerUsername, topic, removeImage, detachLink } = body

    if (!postId || typeof postId !== 'number') {
      return NextResponse.json(
        { success: false, error: 'Post ID is required' },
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
      include: { profile: { select: { username: true } } },
    })

    if (!authUser) {
      return NextResponse.json(
        { success: false, error: 'User not found' },
        { status: 403 }
      )
    }

    // Fetch the post
    const post = await prisma.post.findUnique({
      where: { id: postId },
      include: {
        userProfile: true,
        url: { select: { url: true } },
      }
    })

    if (!post) {
      return NextResponse.json(
        { success: false, error: 'Post not found' },
        { status: 404 }
      )
    }

    // Check authorization: users can edit their own posts; @pieratt/admins can moderate forum-wide.
    const userRole = authUser.role
    const isPostOwner = post.userId === authUser.id
    const canModerateForum =
      post.kind === FORUM_KIND &&
      (userRole === 'owner' || userRole === 'admin' || authUser.profile?.username === 'pieratt')

    if (!isPostOwner && !canModerateForum) {
      return NextResponse.json(
        { success: false, error: 'Not authorized to edit this post' },
        { status: 403 }
      )
    }

    // Prepare update data
    const updateData: {
      comment?: string | null
      userProfileId?: number
      topic?: string
      urlId?: null
    } = {}

    if (removeImage === true && post.url?.url && isImageUrl(post.url.url)) {
      updateData.urlId = null
    }
    // Older posts carried their link as an attachment. Once the address is
    // back in the text, the attachment goes.
    if (detachLink === true && post.url?.url && !isImageUrl(post.url.url)) {
      updateData.urlId = null
    }

    // A thread has one topic. Replies stay filed with the root.
    let nextTopic: string | null = null
    if (topic !== undefined) {
      if (post.parentPostId != null || post.kind !== FORUM_KIND) {
        return NextResponse.json(
          { success: false, error: 'Only a thread can change topic' },
          { status: 400 }
        )
      }
      if (typeof topic !== 'string' || !(FORUM_TOPICS as readonly string[]).includes(topic)) {
        return NextResponse.json(
          { success: false, error: 'Unknown topic' },
          { status: 400 }
        )
      }
      nextTopic = topic
      if (nextTopic !== post.topic) updateData.topic = nextTopic
    }

    // Update comment (which is used as the post title for comment-only posts)
    if (title !== undefined) {
      updateData.comment = title
    }

    // Handle owner change
    if (newOwnerUsername && newOwnerUsername !== post.userProfile.username) {
      // Find the target profile
      const targetProfile = await prisma.userProfile.findFirst({
        where: {
          OR: [
            { username: newOwnerUsername },
            { slug: newOwnerUsername }
          ]
        }
      })

      if (!targetProfile) {
        return NextResponse.json(
          { success: false, error: 'Target profile not found' },
          { status: 404 }
        )
      }

      // Only owners/editors can move posts between profiles
      if (!canModerateForum) {
        return NextResponse.json(
          { success: false, error: 'Not authorized to move post to that profile' },
          { status: 403 }
        )
      }

      updateData.userProfileId = targetProfile.id
    }

    if (Object.keys(updateData).length > 0 || (nextTopic && nextTopic !== post.topic)) {
      await prisma.$transaction(async tx => {
        if (Object.keys(updateData).length > 0) {
          await tx.post.update({
            where: { id: postId },
            // An edit is not news: the post keeps its time, so a thread stays
            // where its last reply put it in the list.
            data: { ...updateData, updatedAt: post.updatedAt },
          })
        }
        if (nextTopic && nextTopic !== post.topic) {
          await tx.post.updateMany({
            where: {
              kind: FORUM_KIND,
              OR: [{ rootPostId: post.id }, { parentPostId: post.id }],
            },
            data: { topic: nextTopic },
          })
        }
      })
    }

    return NextResponse.json({ success: true })

  } catch (error) {
    console.error('Edit post API error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
