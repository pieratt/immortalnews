import { NextResponse } from 'next/server'
import { loadOldeMemberCatalog, loadOldeSourceCatalog } from '@/lib/oldeSourceCatalog'

export const dynamic = 'force-dynamic'

/** Public sources (including one- and two-post accounts) and the Members tab.
 *  The picker hides sparse X / Latest faces until you search. */
export async function GET() {
  const [sources, members] = await Promise.all([
    loadOldeSourceCatalog(),
    loadOldeMemberCatalog(),
  ])
  return NextResponse.json({ sources, members })
}
