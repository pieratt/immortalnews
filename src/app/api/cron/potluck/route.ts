import { NextRequest, NextResponse } from 'next/server'
import { syncLivePotlucks } from '@/lib/potluck'

export const runtime = 'nodejs'
export const maxDuration = 300

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  return (request.headers.get('authorization') || '') === `Bearer ${secret}`
}

/**
 * GET /api/cron/potluck — bring every listening potluck up to date, so
 * replies are gathered even while no one has the page open. Vercel's
 * timer calls it with `CRON_SECRET`. Looks that find nothing new cost
 * nothing at X.
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const result = await syncLivePotlucks(240_000)
  return NextResponse.json({ ok: true, ...result })
}
