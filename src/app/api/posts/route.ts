import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { parsePrompt } from '@/lib/parsePrompt'
import { ensureMemberProfile } from '@/lib/memberProfiles'
import { FORUM_KIND, forumTopic, veilForumPost } from '@/lib/forumVeil'
import { forumQuoteMark, forumQuoteWords, stripForumQuote } from '@/lib/forumRows'

export interface PostData {
  id: number
  comment: string | null
  urlFirst: boolean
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
    avatarUrl: string | null
    color1: string
    color2: string
    role: string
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
    tags?: Array<{ slug: string; label: string; category: string }>
  } | null
  replyCount: number
  likeCount: number
  replies?: PostData[]
  lastReply?: {
    id: number
    createdAt: string
    userProfile: PostData['userProfile']
  } | null
  /** Thread participants, most recently active first. */
  participants?: PostData['userProfile'][]
  participantCount?: number
  /** Forum front page: the pictures posted in the thread, newest first. */
  images?: string[]
  /** Forum front page: the thread is an announcement until then. */
  announcedUntil?: string | null
  parent?: {
    id: number
    comment: string | null
  } | null
}

// GET /api/posts - List posts
export async function GET(request: NextRequest): Promise<NextResponse<PostData[] | { error: string }>> {
  try {
    const { searchParams } = new URL(request.url)
    const bucket = searchParams.get('bucket')
    const rootOnly = searchParams.get('rootOnly') === 'true'
    const parentId = searchParams.get('parentId')
    const editorsOnly = searchParams.get('editorsOnly') === 'true' // Filter to only owner/editor posts
    const forum = searchParams.get('forum') === 'true' // Ænternet forum feed — all member posts when signed in
    console.log(`[Posts API] bucket=${bucket}, rootOnly=${rootOnly}, parentId=${parentId}, editorsOnly=${editorsOnly}, forum=${forum}`)

    // Build where clause
    const whereClause: Record<string, any> = {}

    if (parentId) {
      // Get replies to a specific post
      whereClause.parentPostId = parseInt(parentId)
    } else if (rootOnly) {
      // Only get root posts (not replies)
      whereClause.parentPostId = null
    }

    if (bucket) {
      // Filter by user profile
      const userProfile = await prisma.userProfile.findFirst({
        where: {
          OR: [
            { username: bucket },
            { slug: bucket }
          ]
        }
      })

      if (userProfile) {
        whereClause.userProfileId = userProfile.id
      } else {
        // Bucket not found
        return NextResponse.json([])
      }
    }

    // Filter by role if editorsOnly is set (only show owner/editor posts)
    if (editorsOnly) {
      whereClause.userProfile = {
        user: {
          role: { in: ['owner', 'editor', 'admin'] }
        }
      }
    }

    // Forum is human-authored conversation only. Bulk/library URL rows stay
    // in URL/Image APIs and should never flood the forum feed.
    // Reading is open; creating a post still requires a session.
    if (forum && searchParams.get('discussions') === 'true') {
      const { listForumDiscussions } = await import('@/lib/forumDiscussions')
      const posts = await listForumDiscussions()
      const session = await getServerSession(authOptions)
      return NextResponse.json(session?.user?.email ? posts : posts.map(veilForumPost))
    }
    if (forum) {
      whereClause.kind = FORUM_KIND
    }

    const posts = await prisma.post.findMany({
      where: whereClause,
      include: {
        userProfile: {
          select: {
            id: true,
            username: true,
            slug: true,
            title: true,
            avatarUrl: true,
            color1: true,
            color2: true,
            user: {
              select: {
                role: true
              }
            }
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
            clicks: true,
            tags: {
              include: {
                tag: {
                  select: {
                    slug: true,
                    label: true,
                    category: true
                  }
                }
              }
            }
          }
        },
        _count: {
          select: {
            replies: true,
            likes: true
          }
        }
      },
      orderBy: { updatedAt: 'desc' }, // Use updatedAt so edited posts jump to top
      take: forum && bucket ? 400 : 100
    })

    const result: PostData[] = posts.map(post => {
      const urlTags = post.url?.tags?.map(t => ({
        slug: t.tag.slug,
        label: t.tag.label,
        category: t.tag.category
      })) || []

      return {
        id: post.id,
        comment: post.comment,
        urlFirst: post.urlFirst,
        kind: post.kind,
        topic: post.topic,
        createdAt: post.createdAt.toISOString(),
        updatedAt: post.updatedAt.toISOString(),
        parentPostId: post.parentPostId,
        rootPostId: post.rootPostId,
        userProfile: {
          id: post.userProfile.id,
          username: post.userProfile.username,
          slug: post.userProfile.slug,
          title: post.userProfile.title,
          avatarUrl: post.userProfile.avatarUrl,
          color1: post.userProfile.color1,
          color2: post.userProfile.color2,
          role: post.userProfile.user?.role || 'member'
        },
        url: post.url ? {
          id: post.url.id,
          url: post.url.url,
          domain: post.url.domain,
          title: post.url.title,
          description: post.url.description,
          image1: post.url.image1,
          metadataStatus: post.url.metadataStatus,
          saves: post.url.saves,
          clicks: post.url.clicks,
          tags: urlTags
        } : null,
        replyCount: post._count.replies,
        likeCount: post._count.likes
      }
    })

    if (forum) {
      const parentIds = [...new Set(result.flatMap(post => post.parentPostId == null ? [] : [post.parentPostId]))]
      if (parentIds.length) {
        const parents = await prisma.post.findMany({
          where: { id: { in: parentIds } },
          select: { id: true, comment: true },
        })
        const byId = new Map(parents.map(parent => [parent.id, parent]))
        for (const post of result) {
          const parent = post.parentPostId == null ? null : byId.get(post.parentPostId)
          post.parent = parent ? { id: parent.id, comment: parent.comment } : null
        }
      }
      const session = await getServerSession(authOptions)
      if (!session?.user?.email) {
        return NextResponse.json(result.map(veilForumPost))
      }
    }

    return NextResponse.json(result)

  } catch (error) {
    console.error('Posts API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// POST /api/posts - Create a new post
export async function POST(request: NextRequest): Promise<NextResponse<{ success: boolean; post?: PostData; error?: string }>> {
  try {
    const body = await request.json()
    const { rawText, parentPostId, topic: requestedTopic, quotePostId: requestedQuote, quoteWords: requestedWords } = body

    if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
      return NextResponse.json(
        { success: false, error: 'Post content is required' },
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

    if (!authUser) {
      return NextResponse.json(
        { success: false, error: 'User not found' },
        { status: 403 }
      )
    }
    const authProfile = await ensureMemberProfile(authUser)

    // Parse the input
    const parsed = parsePrompt(rawText)

    // The forum keeps what was typed: links stay in the text where they were
    // written, and nothing is pulled out into a preview.
    const typed = rawText
      .replace(/\r\n/g, '\n')
      .replace(/[^\S\n]+$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
    parsed.urls = []
    parsed.urlFirst = false

    if (!typed) {
      return NextResponse.json(
        { success: false, error: 'Post must contain text or a URL' },
        { status: 400 }
      )
    }

    // Handle parent post (for replies)
    let rootPostId: number | null = null
    let rootToBumpId: number | null = null
    let parentPost: { topic: string | null; rootPostId: number | null; id: number; kind: string } | null = null
    if (parentPostId) {
      parentPost = await prisma.post.findUnique({
        where: { id: parentPostId }
      })
      if (!parentPost) {
        return NextResponse.json(
          { success: false, error: 'Parent post not found' },
          { status: 404 }
        )
      }
      if (parentPost.kind !== FORUM_KIND) {
        return NextResponse.json(
          { success: false, error: 'Cannot reply to library content' },
          { status: 400 }
        )
      }
      // rootPostId is the top of the thread
      rootPostId = parentPost.rootPostId || parentPost.id
      rootToBumpId = rootPostId
    }

    const topic = parentPostId
      ? forumTopic(parentPost?.topic)
      : forumTopic(typeof requestedTopic === 'string' ? requestedTopic : null)

    let comment: string | null = typed
    const quoteId = Number(requestedQuote)
    if (parentPostId && Number.isInteger(quoteId) && quoteId > 0) {
      const quoted = await prisma.post.findUnique({
        where: { id: quoteId },
        select: { id: true, kind: true, rootPostId: true, parentPostId: true, comment: true },
      })
      const inThread = Boolean(
        quoted
        && quoted.kind === FORUM_KIND
        && (quoted.id === rootPostId || quoted.rootPostId === rootPostId || quoted.parentPostId === rootPostId)
      )
      if (inThread && quoted) {
        const mark = forumQuoteMark(quoted.id, forumQuoteWords(requestedWords, stripForumQuote(quoted.comment).text))
        comment = comment ? `${mark}\n${comment}` : mark
      }
    }

    // Handle URL if present (only use first URL for now)
    let urlId: number | null = null
    if (parsed.urls.length > 0) {
      const urlString = parsed.urls[0]
      
      // Normalize and create/get URL
      let url = await prisma.uRL.findUnique({
        where: { url: urlString }
      })

      if (!url) {
        let domain: string | null = null
        try {
          domain = new URL(urlString).hostname
        } catch {}

        url = await prisma.uRL.create({
          data: {
            url: urlString,
            domain,
            userId: authUser.id,
            metadataStatus: 'PENDING'
          }
        })

        // Trigger immediate metadata processing (non-blocking)
        const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000'
        fetch(`${baseUrl}/api/cron/metadata`, {
          method: 'GET',
          headers: { 'x-internal-trigger': 'true' }
        }).catch(() => {
          // Ignore errors - cron job will pick it up later
        })
      }
      urlId = url.id
    }

    // Create the post
    const post = await prisma.$transaction(async tx => {
      const created = await tx.post.create({
        data: {
          userId: authUser.id,
          userProfileId: authProfile.id,
          comment,
          urlId,
          urlFirst: parsed.urlFirst,
          kind: FORUM_KIND,
          topic,
          parentPostId: parentPostId || null,
          rootPostId,
          visibility: 'public',
        },
        include: {
          userProfile: {
            select: {
              id: true,
              username: true,
              slug: true,
              title: true,
              avatarUrl: true,
              color1: true,
              color2: true,
              user: {
                select: {
                  role: true
                }
              }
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

      if (rootToBumpId) {
        await tx.post.update({
          where: { id: rootToBumpId },
          data: { updatedAt: new Date() },
        })
      }

      return created
    })

    const result: PostData = {
      id: post.id,
      comment: post.comment,
      urlFirst: post.urlFirst,
      kind: post.kind,
      topic: post.topic,
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt.toISOString(),
      parentPostId: post.parentPostId,
      rootPostId: post.rootPostId,
      userProfile: {
        id: post.userProfile.id,
        username: post.userProfile.username,
        slug: post.userProfile.slug,
        title: post.userProfile.title,
        avatarUrl: post.userProfile.avatarUrl,
        color1: post.userProfile.color1,
        color2: post.userProfile.color2,
        role: (post.userProfile as any).user?.role || 'member'
      },
      url: post.url,
      replyCount: post._count.replies,
      likeCount: post._count.likes
    }

    return NextResponse.json({ success: true, post: result })

  } catch (error) {
    console.error('Create post error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
