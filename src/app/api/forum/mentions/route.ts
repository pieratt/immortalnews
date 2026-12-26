import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { prisma } from '@/lib/prisma'

const NAME = /^[a-z0-9][a-z0-9_-]{1,23}$/

/**
 * Which of these names belong to a member. A post that says "@someone" asks
 * here, so a name becomes a link only when there is a page behind it.
 * Members only. One query, and only for threads that name someone.
 */
export async function GET(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })

  const names = Array.from(new Set(
    (request.nextUrl.searchParams.get('names') || '')
      .toLowerCase()
      .split(',')
      .map(name => name.trim())
      .filter(name => NAME.test(name)),
  )).slice(0, 60)
  if (!names.length) return NextResponse.json({ members: {} })

  const found = await prisma.userProfile.findMany({
    where: { OR: [{ slug: { in: names } }, { username: { in: names } }] },
    select: { slug: true, username: true },
  })
  const members: Record<string, string> = {}
  for (const profile of found) {
    if (!profile.slug) continue
    for (const name of [profile.slug.toLowerCase(), profile.username.toLowerCase()]) {
      if (names.includes(name)) members[name] = profile.slug
    }
  }
  return NextResponse.json({ members })
}
