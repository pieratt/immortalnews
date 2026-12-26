import { NextRequest, NextResponse } from 'next/server'
import { archiveBotForHandle, runArchiveBots } from '@/lib/archiveBot'

export const runtime = 'nodejs'
export const maxDuration = 300

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const header = request.headers.get('authorization') || ''
  return header === `Bearer ${secret}`
}

/** GET/POST /api/cron/archive-bots — each radio pastes one note (or ?seed=1 for 3 each).
 *  Paused unless ARCHIVE_BOTS_ENABLED=1. Authorized ?slot=grid is a one-shot
 *  multi-image test and is allowed while the cadence is paused. */
export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  const slot = request.nextUrl.searchParams.get('slot') === 'grid' ? 'grid' as const : undefined
  if (process.env.ARCHIVE_BOTS_ENABLED !== '1' && slot !== 'grid') {
    return NextResponse.json({ ok: true, paused: true })
  }
  const seed = request.nextUrl.searchParams.get('seed') === '1'
  const sizeRaw = Number(request.nextUrl.searchParams.get('size'))
  const handleRaw = request.nextUrl.searchParams.get('handle')
  const handle = archiveBotForHandle(handleRaw || '')?.handle
  const results = await runArchiveBots({
    seed,
    slot,
    gridSize: Number.isFinite(sizeRaw) ? sizeRaw : undefined,
    handle,
  })
  return NextResponse.json({ ok: true, seed, slot, results })
}

export const POST = GET
