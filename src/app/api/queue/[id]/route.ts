import { NextRequest, NextResponse } from 'next/server'
import { getArtifactAdminActor } from '@/lib/artifactAuth'
import { approveQueueDraft, recallQuoteToQueue, rejectQueueQuote, replaceQueueDraft } from '@/lib/archiveQueue'
import { oldeProfileHandle } from '@/lib/oldeTechShared'

export const runtime = 'nodejs'
export const maxDuration = 60

async function requireQueueAdmin() {
  const admin = await getArtifactAdminActor()
  if (!admin?.email || !admin.profile) return null
  return admin
}

function quoteIdFrom(raw: string) {
  const id = Number.parseInt(raw, 10)
  return Number.isFinite(id) && id > 0 ? id : null
}

/** POST /api/queue/[id] — publish, then file another in that mosaic hole. */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await requireQueueAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  const { id: raw } = await params
  const id = quoteIdFrom(raw)
  if (!id) return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  const result = await approveQueueDraft(id, oldeProfileHandle(admin.profile))
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  return NextResponse.json({
    ok: true,
    id: result.id,
    as: result.as,
    replaced: result.replaced,
  })
}

/** PUT /api/queue/[id] — move a live public post back onto the desk. */
export async function PUT(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await requireQueueAdmin())) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  const { id: raw } = await params
  const id = quoteIdFrom(raw)
  if (!id) return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  const result = await recallQuoteToQueue(id)
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  return NextResponse.json({ ok: true, id: result.id, queueFrom: result.queueFrom })
}

/** DELETE /api/queue/[id] — reject. `?replace=1` files another in its place. */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await requireQueueAdmin())) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  const { id: raw } = await params
  const id = quoteIdFrom(raw)
  if (!id) return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  const replace = request.nextUrl.searchParams.get('replace') === '1'
  const result = replace ? await replaceQueueDraft(id) : await rejectQueueQuote(id)
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  return NextResponse.json({
    ok: true,
    ...('replaced' in result ? { replaced: result.replaced } : {}),
  })
}
