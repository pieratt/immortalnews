import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'

export const runtime = 'nodejs'

/**
 * GET /api/quotes/status?token= — did a submit land? The utility
 * bar polls this to re-attach to an in-flight post after a reload, and to
 * chase-delete a stopped one that the server finished anyway. Only the
 * poster can see their own token.
 */
export async function GET(request: NextRequest) {
  const viewer = await getArtifactUser()
  if (!viewer?.email) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  const token = (request.nextUrl.searchParams.get('token') || '').trim()
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(token)) {
    return NextResponse.json({ quote: null })
  }

  const quote = await prisma.quote.findUnique({
    where: { clientToken: token },
    select: { id: true, userId: true },
  })
  if (!quote || quote.userId !== viewer.id) {
    return NextResponse.json({ quote: null })
  }
  return NextResponse.json({ quote: { id: quote.id } })
}
