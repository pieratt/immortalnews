import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { forumEmoji } from '@/lib/forumReactions'
import { forumReactionsFor, ReactionRefused, toggleForumReaction } from '@/lib/forumReactionStore'
import { forumAnnouncementsFor, forumPointsFor } from '@/lib/forumPointStore'

/**
 * Reactions under forum posts. Members only.
 * GET ?posts=1,2,3 → { reactions: { [postId]: [{ emoji, count, mine, names }] }, points, announced }
 *   points: { [postId]: { count, mine } }, the +1s; announced: { [postId]: until }, the threads flagged.
 *   Everything that sits around a thread's posts comes in this one request.
 * POST { postId, emoji } → puts it there or takes it back; answers with that post's reactions.
 */
export async function GET(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })

  const ids = Array.from(new Set(
    (request.nextUrl.searchParams.get('posts') || '')
      .split(',')
      .map(Number)
      .filter(id => Number.isInteger(id) && id > 0),
  )).slice(0, 500)
  // A thread still reads without any one of them.
  const quietly = (what: string) => (error: unknown) => {
    console.error(`${what} could not be read`, error)
    return {}
  }
  const [reactions, points, announced] = await Promise.all([
    forumReactionsFor(ids, user.id).catch(quietly('reactions')),
    forumPointsFor(ids, user.id).catch(quietly('points')),
    forumAnnouncementsFor(ids).catch(quietly('announcements')),
  ])
  return NextResponse.json({ reactions, points, announced })
}

export async function POST(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const postId = Number(body?.postId)
  const emoji = forumEmoji(body?.emoji)
  if (!Number.isInteger(postId) || postId < 1) return NextResponse.json({ error: 'No post.' }, { status: 400 })
  if (!emoji) return NextResponse.json({ error: 'That is not an emoji.' }, { status: 400 })

  try {
    return NextResponse.json({ postId, reactions: await toggleForumReaction(postId, user.id, emoji) })
  } catch (error) {
    if (error instanceof ReactionRefused) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('reaction failed', error)
    // Say which kind of failure it was, so a missing table is not mistaken for a passing fault.
    const code = typeof (error as { code?: unknown })?.code === 'string' ? (error as { code: string }).code : ''
    const message = code === 'P2021' || code === 'P2022'
      ? 'Reactions are not set up in the database yet.'
      : `That did not work${code ? ` (${code})` : ''}. Try again.`
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
