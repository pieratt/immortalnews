import { NextRequest, NextResponse } from 'next/server'
import { createPotluck, loadPotluckViewer } from '@/lib/potluck'
import { isPotluckKind, potluckPath } from '@/lib/potluckShared'

export const runtime = 'nodejs'

/**
 * POST /api/potluck — start a potluck. `{ kind: 'books' | 'oatmeal' }` from a signed-in
 * member gives back the potluck's slug and path: the address they paste
 * into a post on X.
 */
export async function POST(request: NextRequest) {
  const viewer = await loadPotluckViewer()
  if (!viewer) return NextResponse.json({ error: 'login_required' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const kind = body?.kind
  if (!isPotluckKind(kind)) return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  const potluck = await createPotluck(viewer.id, kind)
  return NextResponse.json({ slug: potluck.slug, path: potluckPath(potluck.slug) })
}
