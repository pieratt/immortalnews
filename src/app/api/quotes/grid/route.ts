import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import { loadOldeGridQuotes, orderOldeQuotesOnGrid } from '@/lib/oldeGridPlace'
import { OLDE_GRID_ORDER_MAX } from '@/lib/oldeGridOrder'

export const runtime = 'nodejs'

/** POST /api/quotes/grid — save a folder's dragged order. */
export async function POST(request: NextRequest) {
  const viewer = await getArtifactUser()
  if (!viewer?.email) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const ids = Array.isArray(body?.ids)
    ? body.ids.map((id: unknown) => Number(id)).filter((id: number) => Number.isInteger(id) && id > 0)
    : []
  if (ids.length < 2 || ids.length > OLDE_GRID_ORDER_MAX) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const quotes = await loadOldeGridQuotes(ids)
  if (quotes.some(quote => quote.userId !== viewer.id) && !isSiteAdmin(viewer)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  const placed = await orderOldeQuotesOnGrid(quotes, ids)
  if ('error' in placed) {
    const status = placed.error === 'not_found' ? 404 : placed.error === 'mixed_profile' ? 403 : 400
    return NextResponse.json({ error: placed.error }, { status })
  }
  return NextResponse.json({ ok: true, desk: placed.desk, ids: placed.ids })
}
