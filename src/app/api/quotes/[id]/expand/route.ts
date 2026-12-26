import { NextResponse } from 'next/server'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import { expandQuoteGallery } from '@/lib/archiveExpand'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * POST /api/quotes/[id]/expand — append CLIP-similar library pictures.
 * Owner or admin. Queue drafts are the first home for the button.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const viewer = await getArtifactUser()
  if (!viewer?.email) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  const { id } = await params
  const quoteId = Number.parseInt(id, 10)
  if (!Number.isFinite(quoteId) || quoteId < 1) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    select: { userId: true },
  })
  if (!quote) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (quote.userId !== viewer.id && !isSiteAdmin(viewer)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  const result = await expandQuoteGallery(quoteId)
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  return NextResponse.json({ ok: true, imageUrls: result.imageUrls })
}
