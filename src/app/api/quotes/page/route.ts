import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { loadOldeFeedPage } from '@/lib/oldeFeedLoad'
import type { OldeFeedQuery, OldeFeedScope } from '@/lib/oldeFeedPage'
import type { OldePageView, OldeTabId } from '@/lib/oldeTechShared'
import { oldeParseTab } from '@/lib/oldeTechShared'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function list(value: string | null, max = 12) {
  if (!value) return []
  return value.split(',').map(part => part.trim()).filter(Boolean).slice(0, max)
}

function scopeOf(value: string | null): OldeFeedScope | null {
  if (value === 'home' || value === 'profile' || value === 'latest') return value
  return null
}

function viewOf(value: string | null): OldePageView {
  if (value === 'feed' || value === 'grid' || value === 'mosaic') return value
  return 'mosaic'
}

/** GET /api/quotes/page — the next screen of a feed, not the whole record. */
export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams
  const scope = scopeOf(search.get('scope'))
  if (!scope) return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  const profileRaw = Number(search.get('profileId'))
  const profileId = Number.isInteger(profileRaw) && profileRaw > 0 ? profileRaw : null
  if (scope === 'profile' && !profileId) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
  const mode = search.get('mode') === 'rows' ? 'rows' : 'threads'
  const pageSize = Math.min(80, Math.max(1, Number(search.get('pageSize')) || 16))
  const offset = Math.min(10_000, Math.max(0, Number(search.get('offset')) || 0))
  const seed = Number(search.get('seed'))
  const tab = oldeParseTab(search.get('tab') ?? undefined) ?? null
  const query: OldeFeedQuery = {
    scope,
    profileId,
    view: viewOf(search.get('view')),
    mix: search.get('mix') === '1',
    mode,
    desk: (search.get('desk') || 'tweets').slice(0, 32),
    kind: list(search.get('kind')),
    src: list(search.get('src')),
    member: list(search.get('member')),
    era: list(search.get('era')),
    tab: tab as OldeTabId | null,
    threadSrc: search.get('threadSrc')?.slice(0, 80) || null,
    threadMember: search.get('threadMember')?.slice(0, 80) || null,
    sort: search.get('sort') === 'random' ? 'random' : 'recent',
    pageSize,
    offset,
    seed: Number.isFinite(seed) ? seed : 0,
  }
  const viewer = await getArtifactUser()
  const userId = viewer?.email ? viewer.id : null
  const page = await loadOldeFeedPage(query, userId)
  return NextResponse.json(
    {
      groups: page.groups,
      hasMore: page.hasMore,
      likedIds: page.likedIds,
      repostedIds: page.repostedIds,
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}
