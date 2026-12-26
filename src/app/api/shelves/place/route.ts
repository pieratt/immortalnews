import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { getArtifactUser } from '@/lib/artifactAuth'
import { prisma } from '@/lib/prisma'
import { placeOnShelves, shelvesSaved, withShelvesRows, SHELVES_ROWS_MAX } from '@/lib/shelvesOrder'

export const runtime = 'nodejs'

async function load() {
  const viewer = await getArtifactUser()
  if (!viewer?.email) return { error: NextResponse.json({ error: 'login_required' }, { status: 401 }) } as const
  const profile = await prisma.userProfile.findUnique({
    where: { userId: viewer.id },
    select: { id: true, imageHistory: true },
  })
  if (!profile) return { error: NextResponse.json({ error: 'not_found' }, { status: 404 }) } as const
  return { viewer, profile } as const
}

/**
 * GET /api/shelves/place — the signed-in member's shelves, for the Add
 * window to offer: each one's place, title, and how many things it holds.
 */
export async function GET() {
  const found = await load()
  if ('error' in found) return found.error
  const rows = shelvesSaved(found.profile).rows ?? []
  return NextResponse.json({
    shelves: rows.map((row, at) => ({
      at,
      title: row.title,
      count: row.items.filter(item => typeof item === 'number').length,
    })),
  })
}

/**
 * POST /api/shelves/place { id, at, titles } — stand one of the member's
 * own things at the front of the shelves at the places in `at`, and on a
 * new shelf for each title in `titles`. Called right after a thing is
 * added, with what was ticked in the Add window.
 */
export async function POST(request: NextRequest) {
  const found = await load()
  if ('error' in found) return found.error
  const body = await request.json().catch(() => null)
  const id = body?.id
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
  const saved = shelvesSaved(found.profile)
  const rows = saved.rows ?? []
  const at = (Array.isArray(body?.at) ? body.at : [])
    .filter((place: unknown): place is number => typeof place === 'number' && Number.isInteger(place) && place >= 0 && place < rows.length)
  const titles = (Array.isArray(body?.titles) ? body.titles : [])
    .filter((title: unknown): title is string => typeof title === 'string' && Boolean(title.trim()))
    .slice(0, Math.max(0, SHELVES_ROWS_MAX - rows.length))
  if (!at.length && !titles.length) return NextResponse.json({ ok: true, placed: 0 })

  const own = await prisma.quote.count({ where: { id, userId: found.viewer.id } })
  if (!own) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const next = placeOnShelves(rows, id, at, titles)
  await prisma.userProfile.update({
    where: { id: found.profile.id },
    data: {
      imageHistory: withShelvesRows(
        found.profile.imageHistory,
        next,
        // On a shelf, so no longer in the bin.
        saved.binned.filter(binned => binned !== id),
      ) as Prisma.InputJsonValue,
    },
  })
  return NextResponse.json({ ok: true, placed: at.length + titles.length })
}
