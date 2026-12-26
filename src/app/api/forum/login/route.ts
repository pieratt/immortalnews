import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { normalizeForumUsername } from '@/lib/forumAllowlist'

/**
 * A member's name in place of their address: look up who that is and send the
 * sign-in link to the email on their account. The address never leaves the
 * server, so knowing a name does not tell you where its mail goes.
 */
export async function POST(request: NextRequest) {
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return NextResponse.json({ error: 'Open this from the site.' }, { status: 403 })
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const name = typeof body.name === 'string' ? normalizeForumUsername(body.name) : ''
  if (name.length < 2) {
    return NextResponse.json({ error: 'No member by that name.' }, { status: 404 })
  }

  const profile = await prisma.userProfile.findFirst({
    where: {
      OR: [
        { username: { equals: name, mode: 'insensitive' } },
        { slug: { equals: name, mode: 'insensitive' } },
      ],
    },
    select: { user: { select: { email: true } } },
  })
  const email = profile?.user?.email?.trim().toLowerCase()
  if (!email) {
    return NextResponse.json({ error: 'No member by that name.' }, { status: 404 })
  }

  // Go through the same door a typed address does, so the link, its expiry and
  // the mail it arrives in are exactly the ones next-auth already makes.
  const origin = request.nextUrl.origin
  try {
    const csrfResponse = await fetch(`${origin}/api/auth/csrf`, { cache: 'no-store' })
    const { csrfToken } = (await csrfResponse.json()) as { csrfToken?: string }
    const cookie = csrfResponse.headers
      .getSetCookie()
      .map(line => line.split(';')[0])
      .join('; ')
    if (!csrfToken || !cookie) throw new Error('No sign-in token')

    const sent = await fetch(`${origin}/api/auth/signin/email`, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookie },
      body: new URLSearchParams({
        email,
        csrfToken,
        callbackUrl: `${origin}/forum`,
        json: 'true',
      }),
    })
    const result = (await sent.json().catch(() => ({}))) as { url?: string }
    if (!sent.ok || !result.url || result.url.includes('error=')) throw new Error('Link not sent')
  } catch (error) {
    console.error('Forum name login failed:', error)
    return NextResponse.json({ error: 'Could not send a link.' }, { status: 502 })
  }

  return NextResponse.json({ success: true })
}
