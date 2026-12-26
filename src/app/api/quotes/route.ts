import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import { createQuoteFromNote } from '@/lib/createQuote'
import { quoteInclude } from '@/lib/oldeTechShared'

export const runtime = 'nodejs'
export const maxDuration = 60

/** POST /api/quotes — post a new quote. Members only (guests get 401). */
export async function POST(request: NextRequest) {
  const viewer = await getArtifactUser()
  if (!viewer?.email || !viewer.profile) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const result = await createQuoteFromNote(
    { id: viewer.id, profile: { id: viewer.profile.id } },
    body,
    { allowPrivateParent: isSiteAdmin(viewer) },
  )
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  const quote = await prisma.quote.findUnique({
    where: { id: result.id },
    include: quoteInclude,
  })
  return NextResponse.json({ ok: true, id: result.id, quote })
}

/** GET /api/quotes?author= — author name suggestions for the composer. */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get('author') || '').trim()
  if (!q) return NextResponse.json({ authors: [] })

  const authors = await prisma.quoteAuthor.findMany({
    where: { name: { contains: q, mode: 'insensitive' } },
    orderBy: { quotes: { _count: 'desc' } },
    take: 8,
    select: { name: true, slug: true },
  })

  return NextResponse.json({ authors })
}
