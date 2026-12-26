import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'
import { OLDE_UNFOLLOW_STATUS, oldeIsFollowing } from '@/lib/oldeFollow'

export const runtime = 'nodejs'

/**
 * POST /api/follow/[handle] — toggle follow.
 * Following is the default; this only writes a muted row when someone
 * unfollows, and deletes (or restores) it when they follow again.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const viewer = await getArtifactUser()
  if (!viewer?.email || !viewer.profile) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  const { handle: raw } = await params
  const handle = decodeURIComponent(raw).toLowerCase()
  const target = await prisma.userProfile.findFirst({
    where: { OR: [{ slug: handle }, { username: handle }] },
    select: { id: true, userId: true },
  })
  if (!target) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }
  if (target.userId === viewer.id) {
    return NextResponse.json({ error: 'self' }, { status: 400 })
  }

  const existing = await prisma.relationship.findUnique({
    where: { followerId_userProfileId: { followerId: viewer.id, userProfileId: target.id } },
  })

  if (oldeIsFollowing(existing)) {
    if (existing) {
      await prisma.relationship.update({
        where: { id: existing.id },
        data: { status: OLDE_UNFOLLOW_STATUS },
      })
    } else {
      await prisma.relationship.create({
        data: {
          followerId: viewer.id,
          userProfileId: target.id,
          type: 'following',
          status: OLDE_UNFOLLOW_STATUS,
        },
      })
    }
    return NextResponse.json({ ok: true, following: false })
  }

  if (existing?.type === 'neighbor') {
    await prisma.relationship.update({
      where: { id: existing.id },
      data: { status: 'active' },
    })
  } else if (existing) {
    await prisma.relationship.delete({ where: { id: existing.id } })
  }
  return NextResponse.json({ ok: true, following: true })
}
