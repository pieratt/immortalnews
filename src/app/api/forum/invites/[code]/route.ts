import { NextRequest, NextResponse } from 'next/server'
import { normalizeInviteCode, peekForumInvite } from '@/lib/forumInvites'

/** Is this link still good, and who is it from? Open to guests. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params
  const invite = await peekForumInvite(normalizeInviteCode(code))
  if (!invite) return NextResponse.json({ error: 'This invite link is not valid.' }, { status: 404 })
  return NextResponse.json(invite)
}
