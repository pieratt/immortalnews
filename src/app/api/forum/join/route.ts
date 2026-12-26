import { NextRequest, NextResponse } from 'next/server'
import { applyMemberSession } from '@/lib/acceptInvitation'
import { joinForumWithInvite } from '@/lib/forumInvites'

/** Invite link + username + email → a new member, signed in. */
export async function POST(request: NextRequest) {
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return NextResponse.json({ error: 'Open this from the site.' }, { status: 403 })
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const result = await joinForumWithInvite({
    code: body.code,
    username: body.username,
    email: body.email,
  })
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  const response = NextResponse.json({ success: true })
  applyMemberSession(response, result.session)
  return response
}
