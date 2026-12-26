import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { forumAnnounceSpan } from '@/lib/forumPoints'
import { PointRefused, setForumAnnouncement } from '@/lib/forumPointStore'

/**
 * Flag a thread as an announcement. Its author only.
 * POST { postId, span: 'day' | 'week' | 'month' | null } → { postId, until }; null takes the flag off.
 */
export async function POST(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const postId = Number(body?.postId)
  if (!Number.isInteger(postId) || postId < 1) return NextResponse.json({ error: 'Which thread?' }, { status: 400 })
  const span = body?.span == null ? null : forumAnnounceSpan(body.span)
  if (body?.span != null && !span) return NextResponse.json({ error: 'For how long?' }, { status: 400 })

  try {
    return NextResponse.json({ postId, until: await setForumAnnouncement(postId, user.id, span) })
  } catch (error) {
    if (error instanceof PointRefused) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('announcement failed', error)
    const code = typeof (error as { code?: unknown })?.code === 'string' ? (error as { code: string }).code : ''
    const message = code === 'P2021' || code === 'P2022'
      ? 'Announcements are not set up in the database yet.'
      : `That did not work${code ? ` (${code})` : ''}. Try again.`
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
