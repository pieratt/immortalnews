import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { forumEmbed } from '@/lib/forumUnfurl'

export const maxDuration = 30

/**
 * What to draw under a link in a post: a tweet, a video, or a card for the page.
 * Members only, since it makes the server read an address a member chose.
 * GET ?url=…
 */
export async function GET(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })

  const url = (request.nextUrl.searchParams.get('url') || '').trim()
  if (!url) return NextResponse.json({ error: 'No link.' }, { status: 400 })

  const data = await forumEmbed(url)
  return NextResponse.json(data, {
    headers: {
      // The reader's own browser keeps it too: a thread reread does not ask again.
      'Cache-Control': data.kind === 'none' ? 'private, max-age=300' : 'private, max-age=3600',
    },
  })
}
