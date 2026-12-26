import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'
import { invalidateOldeFeedCatalog } from '@/lib/oldeFeedLoad'

export const runtime = 'nodejs'

/**
 * POST /api/quotes/[id]/repost — toggle a repost.
 * A repost is an empty-text Quote row pointing at the original; reposting a
 * repost lands on the original. One repost per member per entry.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const viewer = await getArtifactUser()
  if (!viewer?.email || !viewer.profile) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  const { id: rawId } = await params
  const id = Number.parseInt(rawId, 10)
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const target = await prisma.quote.findUnique({
    where: { id },
    select: { id: true, visibility: true, repostOfId: true },
  })
  if (!target || target.visibility !== 'public') {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }
  const originalId = target.repostOfId ?? target.id

  const existing = await prisma.quote.findFirst({
    where: { userId: viewer.id, repostOfId: originalId },
    select: { id: true },
  })

  let reposted: boolean
  if (existing) {
    await prisma.quote.delete({ where: { id: existing.id } })
    reposted = false
  } else {
    await prisma.quote.create({
      data: {
        userId: viewer.id,
        userProfileId: viewer.profile.id,
        text: '',
        repostOfId: originalId,
      },
    })
    reposted = true
  }

  const count = await prisma.quote.count({ where: { repostOfId: originalId } })
  invalidateOldeFeedCatalog()
  return NextResponse.json({ ok: true, reposted, count })
}
