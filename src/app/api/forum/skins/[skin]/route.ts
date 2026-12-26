import { NextRequest, NextResponse } from 'next/server'
import { publishedForumSkin, workshopSkin } from '@/lib/forumSkinStore'

export const dynamic = 'force-dynamic'

/**
 * The stylesheet members wearing a skin get, when its author has published
 * one from the workshop. `css` is null while the skin is still as built.
 * It is only a stylesheet, so anyone may read it, and the answer is kept at
 * the edge for a minute so a busy forum asks the database once, not per page.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ skin: string }> }) {
  const { skin: id } = await params
  const skin = workshopSkin(id)
  if (!skin) return NextResponse.json({ error: 'No such skin.' }, { status: 404 })
  try {
    const live = await publishedForumSkin(skin.id)
    return NextResponse.json(
      { version: live?.version ?? null, css: live?.css ?? null },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600' } },
    )
  } catch (error) {
    // The skin as built is always there to fall back on.
    console.error('published skin could not be read', error)
    return NextResponse.json({ version: null, css: null }, { headers: { 'Cache-Control': 'no-store' } })
  }
}
