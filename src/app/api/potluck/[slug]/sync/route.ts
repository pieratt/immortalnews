import { NextResponse } from 'next/server'
import { loadPotluckViewer, potluckView, syncPotluck } from '@/lib/potluck'

export const runtime = 'nodejs'
// Fetching a thread, reading it and finding covers can take a while.
export const maxDuration = 60

type Context = { params: Promise<{ slug: string }> }

/**
 * POST /api/potluck/{slug}/sync — bring the potluck up to date and answer
 * with it. An open potluck page calls this on a timer. The work is paced on
 * the server, so calling it often costs nothing more; and because it is
 * a POST made by the page's script, crawlers and link previews never
 * set it off.
 */
export async function POST(_request: Request, { params }: Context) {
  const { slug } = await params
  const potluck = await syncPotluck(slug)
  if (!potluck) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  return NextResponse.json(await potluckView(potluck, await loadPotluckViewer()))
}
