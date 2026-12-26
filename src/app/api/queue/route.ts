import { NextRequest, NextResponse } from 'next/server'
import { getArtifactAdminActor } from '@/lib/artifactAuth'
import {
  QUEUE_SEED_BATCH,
  fillArchiveQueue,
  listQueueQuotes,
  pendingQueueCount,
  seedArchiveQueue,
  tickQueueRandom,
} from '@/lib/archiveQueue'

export const runtime = 'nodejs'
export const maxDuration = 180

async function requireQueueAdmin() {
  const admin = await getArtifactAdminActor()
  if (!admin?.email || !admin.profile) return null
  return admin
}

/** GET /api/queue — pending draft ids (Pieratt / site admin only). */
export async function GET() {
  if (!(await requireQueueAdmin())) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  const quotes = await listQueueQuotes()
  return NextResponse.json({
    ok: true,
    pending: quotes.length,
    ids: quotes.map(quote => quote.id),
  })
}

/** POST /api/queue — seed the opening dump, drip one, or a small bulk round. */
export async function POST(request: NextRequest) {
  if (!(await requireQueueAdmin())) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  let drip = false
  let seed = false
  let batch = QUEUE_SEED_BATCH
  try {
    const body = (await request.json()) as { drip?: unknown; seed?: unknown; batch?: unknown }
    drip = body?.drip === true
    seed = body?.seed === true
    if (typeof body?.batch === 'number' && Number.isFinite(body.batch)) {
      batch = Math.max(1, Math.min(QUEUE_SEED_BATCH, Math.round(body.batch)))
    }
  } catch {
    drip = false
  }
  const results = seed
    ? await seedArchiveQueue({ batch })
    : drip
      ? [await tickQueueRandom()]
      : await fillArchiveQueue({ perHandle: 2 })
  const pending = await pendingQueueCount()
  return NextResponse.json({ ok: true, pending, results })
}
