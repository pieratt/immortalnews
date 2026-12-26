import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { getArtifactUser } from '@/lib/artifactAuth'
import { prisma } from '@/lib/prisma'
import { cleanShelvesBinned, cleanShelvesRows, withShelvesRows } from '@/lib/shelvesOrder'

export const runtime = 'nodejs'

/**
 * POST /api/shelves/order — save the signed-in member's shelves on
 * their own Shelves page: which things stand on which shelf, and each
 * shelf's title, and which things are in the bin (`binned`: left off
 * the page, never deleted). `{ shelves: [] }` with no bin puts the page
 * back to newest first.
 */
export async function POST(request: NextRequest) {
  const viewer = await getArtifactUser()
  if (!viewer?.email) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }
  const body = await request.json().catch(() => null)
  if (!Array.isArray(body?.shelves)) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
  const rows = cleanShelvesRows(body.shelves)

  const profile = await prisma.userProfile.findUnique({
    where: { userId: viewer.id },
    select: { id: true, imageHistory: true },
  })
  if (!profile) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  // Only the member's own things can be placed.
  const placed = rows.flatMap(row => row.items.filter((item): item is number => typeof item === 'number'))
  const binned = cleanShelvesBinned(body.binned, new Set(placed))
  // A thing copied onto two shelves is listed twice and owned once.
  const ids = [...new Set([...placed, ...binned])]
  if (ids.length) {
    const own = await prisma.quote.count({ where: { id: { in: ids }, userId: viewer.id } })
    if (own !== ids.length) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  await prisma.userProfile.update({
    where: { id: profile.id },
    data: { imageHistory: withShelvesRows(profile.imageHistory, rows, binned) as Prisma.InputJsonValue },
  })
  return NextResponse.json({ ok: true, shelves: rows, binned })
}
