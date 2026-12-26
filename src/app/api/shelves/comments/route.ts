import { NextRequest, NextResponse } from 'next/server'
import { oldeAvatarCropStyle, oldeAvatarSrc, oldeProfileHandle } from '@/lib/oldeTechShared'
import { prisma } from '@/lib/prisma'
import { shelfDisplayName } from '@/lib/shelfShared'

export const dynamic = 'force-dynamic'

/**
 * GET /api/shelves/comments?id= — what has been said about a thing on a
 * shelf, oldest first. A comment is a reply to the member's post, so
 * anyone signed in can leave one and everyone can read them.
 */
export async function GET(request: NextRequest) {
  const id = Number.parseInt(request.nextUrl.searchParams.get('id') || '', 10)
  if (!Number.isFinite(id) || id <= 0) return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  const replies = await prisma.quote.findMany({
    where: { replyToId: id, visibility: 'public' },
    orderBy: { createdAt: 'asc' },
    take: 200,
    select: {
      id: true,
      text: true,
      comment: true,
      imageUrl: true,
      createdAt: true,
      author: { select: { name: true } },
      userProfile: { select: { slug: true, username: true, title: true, avatarUrl: true, imageHistory: true } },
    },
  })
  return NextResponse.json({
    comments: replies.map(reply => {
      const handle = oldeProfileHandle(reply.userProfile)
      return {
        id: reply.id,
        // Their own words first; a passage they quoted, and whose it is, after.
        text: [reply.comment, reply.text].map(part => (part || '').trim()).filter(Boolean).join('\n\n'),
        cite: reply.author?.name ?? null,
        image: reply.imageUrl,
        at: reply.createdAt.getTime(),
        handle,
        name: shelfDisplayName(reply.userProfile.title, handle),
        avatar: oldeAvatarSrc(reply.userProfile),
        crop: oldeAvatarCropStyle(reply.userProfile),
      }
    }),
  })
}
