import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { PointRefused, toggleForumPoint } from '@/lib/forumPointStore'

/**
 * +1 on a forum post. Members only, and never on one's own post.
 * POST { postId } → gives it or takes it back; answers { postId, point: { count, mine } }.
 * The tallies themselves are read with a thread's reactions, in the same request.
 */
export async function POST(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const postId = Number(body?.postId)
  if (!Number.isInteger(postId) || postId < 1) return NextResponse.json({ error: 'No post.' }, { status: 400 })

  try {
    return NextResponse.json({ postId, point: await toggleForumPoint(postId, user.id) })
  } catch (error) {
    if (error instanceof PointRefused) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('point failed', error)
    const code = typeof (error as { code?: unknown })?.code === 'string' ? (error as { code: string }).code : ''
    const message = code === 'P2021' || code === 'P2022'
      ? 'Points are not set up in the database yet.'
      : `That did not work${code ? ` (${code})` : ''}. Try again.`
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
