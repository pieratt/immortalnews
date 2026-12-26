import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'

export const runtime = 'nodejs'

/** POST /api/quotes/[id]/rating — the post's owner sets or clears a 1–5 rating. */
export async function POST(
  request: NextRequest,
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

  let body: { rating?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const rating = body.rating === null
    ? null
    : typeof body.rating === 'number' && Number.isInteger(body.rating) && body.rating >= 1 && body.rating <= 5
      ? body.rating
      : undefined
  if (rating === undefined) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    select: { id: true, userId: true },
  })
  if (!quote) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (quote.userId !== viewer.id) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  await prisma.quote.update({
    where: { id: quoteId },
    data: { rating },
  })
  return NextResponse.json({ ok: true, rating })
}
