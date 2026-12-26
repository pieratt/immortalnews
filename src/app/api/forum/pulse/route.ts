import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { prisma } from '@/lib/prisma'
import { FORUM_KIND } from '@/lib/forumVeil'
import { readForumPulse, recordForumView, touchForumPresence } from '@/lib/forumPulse'

/** View counts, what this member has read, and who was last around. Members only. */
export async function GET() {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  await touchForumPresence(user.id)
  return NextResponse.json(await readForumPulse(user.id))
}

/** A member opened a thread: count the view and remember they have read this far. */
export async function POST(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const body = (await request.json().catch(() => ({}))) as { postId?: unknown }
  const postId = Number(body.postId)
  if (!Number.isInteger(postId) || postId <= 0) {
    return NextResponse.json({ error: 'Which thread?' }, { status: 400 })
  }
  const thread = await prisma.post.findFirst({
    where: { id: postId, kind: FORUM_KIND, parentPostId: null },
    select: { id: true },
  })
  if (!thread) return NextResponse.json({ error: 'No such thread.' }, { status: 404 })
  await Promise.all([recordForumView(user.id, postId), touchForumPresence(user.id)])
  return NextResponse.json({ ok: true })
}
