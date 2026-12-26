import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { forumLineage } from '@/lib/forumInvites'

/** Who invited a member and who they invited. Members only; Anon seats never appear. */
export async function GET(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const lineage = await forumLineage(request.nextUrl.searchParams.get('profile') || '')
  if (!lineage) return NextResponse.json({ error: 'No member by that name.' }, { status: 404 })
  return NextResponse.json(lineage)
}
