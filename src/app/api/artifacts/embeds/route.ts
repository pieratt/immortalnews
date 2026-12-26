import { NextRequest, NextResponse } from 'next/server'
import { injectEmbeds } from '@/lib/embeds'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'

/** Resolve data-embed placeholders for the studio preview. */
export async function POST(request: NextRequest) {
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)
  const body = await request.json().catch(() => ({}))
  const html = typeof body.html === 'string' ? body.html : ''
  if (!html || html.length > 1_000_000) {
    return NextResponse.json({ error: 'Invalid html' }, { status: 400 })
  }
  return NextResponse.json({ html: await injectEmbeds(html) })
}
