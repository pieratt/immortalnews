import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import { loadOldeGridQuote, placeOldeQuoteOnGrid } from '@/lib/oldeGridPlace'

export const runtime = 'nodejs'

/** POST /api/quotes/[id]/back — send a post to the bottom of its own folder. */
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

  const quote = await loadOldeGridQuote(quoteId)
  if (!quote) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  if (quote.userId !== viewer.id && !isSiteAdmin(viewer)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  const placed = await placeOldeQuoteOnGrid(quote, 'back')
  if ('error' in placed) {
    return NextResponse.json({ error: placed.error }, { status: 400 })
  }
  return NextResponse.json({ ok: true, desk: placed.desk, at: placed.at.toISOString() })
}
