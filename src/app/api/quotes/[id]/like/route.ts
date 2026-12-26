import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'

export const runtime = 'nodejs'

/** POST /api/quotes/[id]/like — toggle a like on a quote. */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const viewer = await getArtifactUser()
  if (!viewer?.email) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  const { id } = await params
  const quoteId = Number.parseInt(id, 10)
  if (!Number.isFinite(quoteId)) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const existing = await prisma.quoteLike.findUnique({
    where: { userId_quoteId: { userId: viewer.id, quoteId } },
  })

  if (existing) {
    await prisma.quoteLike.delete({ where: { id: existing.id } })
  } else {
    try {
      await prisma.quoteLike.create({ data: { userId: viewer.id, quoteId } })
    } catch {
      // Quote deleted mid-flight or duplicate race; either way nothing to do.
      return NextResponse.json({ error: 'not_found' }, { status: 404 })
    }
  }

  const count = await prisma.quoteLike.count({ where: { quoteId } })
  return NextResponse.json({ ok: true, liked: !existing, count })
}
