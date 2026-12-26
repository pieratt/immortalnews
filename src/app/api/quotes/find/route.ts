import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { oldeFindLinks } from '@/lib/oldeFind'
import { isOldeFindScope } from '@/lib/oldeFindShared'

export const runtime = 'nodejs'

/** GET /api/quotes/find?desk=amazon&q=… (or desk=all) — links for a name typed into Add. */
export async function GET(request: NextRequest) {
  const viewer = await getArtifactUser()
  if (!viewer?.email) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  const desk = request.nextUrl.searchParams.get('desk')
  const q = (request.nextUrl.searchParams.get('q') || '').trim()
  if (!isOldeFindScope(desk) || !q) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const results = await oldeFindLinks(desk, q)
  return NextResponse.json({ results })
}
