import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { forumInviteGuide, readyForumInvites, setForumInviteAnon } from '@/lib/forumInvites'

/**
 * A member's invitations: one link for each, made ready the first time they
 * look. With them comes where the post explaining invitations and anons lives.
 */
export async function GET() {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const [list, guide] = await Promise.all([
    readyForumInvites(user.id),
    forumInviteGuide().catch(() => null),
  ])
  return NextResponse.json({ ...list, guide })
}

/** PATCH { id, anon }: mark one of your own invitations traceless, or not. */
export async function PATCH(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const body = (await request.json().catch(() => ({}))) as { id?: unknown; anon?: unknown }
  if (typeof body.id !== 'number' || !Number.isInteger(body.id) || typeof body.anon !== 'boolean') {
    return NextResponse.json({ error: 'Not a valid change.' }, { status: 400 })
  }
  if (!(await setForumInviteAnon(user.id, body.id, body.anon))) {
    return NextResponse.json({ error: 'Not one of your invitations.' }, { status: 404 })
  }
  return NextResponse.json({ id: body.id, anon: body.anon })
}
