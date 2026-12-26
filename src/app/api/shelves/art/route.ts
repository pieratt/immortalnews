import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'
import { withShelvesArt } from '@/lib/shelvesOrder'

export const runtime = 'nodejs'

/**
 * POST /api/shelves/art { id } — list one of the viewer's own posts as
 * art on their shelves. Called right after a picture is added from the
 * Add window's Art tab. Their other picture posts stay off the shelves.
 */
export async function POST(request: NextRequest) {
  const viewer = await getArtifactUser()
  if (!viewer?.email) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }
  const body = await request.json().catch(() => null)
  const id = body?.id
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
  const own = await prisma.quote.count({ where: { id, userId: viewer.id } })
  if (!own) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const profile = await prisma.userProfile.findUnique({
    where: { userId: viewer.id },
    select: { id: true, imageHistory: true },
  })
  if (!profile) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  await prisma.userProfile.update({
    where: { id: profile.id },
    data: { imageHistory: withShelvesArt(profile.imageHistory, id) as Prisma.InputJsonValue },
  })
  return NextResponse.json({ ok: true })
}
