import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { getArtifactAdminActor } from '@/lib/artifactAuth'
import { IMMORTAL_HOUSE } from '@/lib/immortal'
import { immortalSaved, withImmortal } from '@/lib/immortalShared'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'

/** The post named in the request, and the page's list as it stands. Editors only. */
async function load(request: NextRequest) {
  const editor = await getArtifactAdminActor()
  if (!editor) return { error: NextResponse.json({ error: 'forbidden' }, { status: 403 }) } as const
  const body = await request.json().catch(() => null)
  const id = body?.id
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
    return { error: NextResponse.json({ error: 'bad_request' }, { status: 400 }) } as const
  }
  const house = await prisma.userProfile.findUnique({
    where: { id: IMMORTAL_HOUSE },
    select: { imageHistory: true },
  })
  if (!house) return { error: NextResponse.json({ error: 'not_found' }, { status: 404 }) } as const
  return { id, house } as const
}

function save(history: unknown, items: number[]) {
  return prisma.userProfile.update({
    where: { id: IMMORTAL_HOUSE },
    data: { imageHistory: withImmortal(history, items) as Prisma.InputJsonValue },
  })
}

/** POST /api/immortal { id } — put a public post at the top of the page. */
export async function POST(request: NextRequest) {
  const found = await load(request)
  if ('error' in found) return found.error
  const post = await prisma.quote.count({ where: { id: found.id, visibility: 'public' } })
  if (!post) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  const items = immortalSaved(found.house)
  await save(found.house.imageHistory, [found.id, ...items.filter(id => id !== found.id)])
  return NextResponse.json({ ok: true })
}

/** DELETE /api/immortal { id } — take a post off the page. The post itself is untouched. */
export async function DELETE(request: NextRequest) {
  const found = await load(request)
  if ('error' in found) return found.error
  const items = immortalSaved(found.house)
  if (items.includes(found.id)) {
    await save(found.house.imageHistory, items.filter(id => id !== found.id))
  }
  return NextResponse.json({ ok: true })
}
