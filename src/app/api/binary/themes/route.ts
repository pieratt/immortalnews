import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { getArtifactAdminActor } from '@/lib/artifactAuth'
import {
  BINARY_ALL_SIMS,
  binarySimThemes,
  type BinarySimId,
} from '@/lib/binaryLab'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'

function color(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : ''
  const hex = raw.startsWith('#') ? raw : `#${raw}`
  if (/^#[0-9a-f]{6}$/.test(hex)) return hex
  if (/^#[0-9a-f]{3}$/.test(hex)) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
  }
  return ''
}

export async function PATCH(request: NextRequest) {
  const admin = await getArtifactAdminActor()
  if (!admin?.email || !admin.profile) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await request.json().catch(() => ({}))) as {
    id?: unknown
    bg?: unknown
    ink?: unknown
  }
  const id = typeof body.id === 'string' ? body.id : ''
  if (!BINARY_ALL_SIMS.some(sim => sim.id === id)) {
    return NextResponse.json({ error: 'unknown_sim' }, { status: 400 })
  }
  const bg = color(body.bg)
  const ink = color(body.ink)
  if (!bg || !ink) {
    return NextResponse.json({ error: 'invalid_color' }, { status: 400 })
  }

  const house = await prisma.userProfile.findUnique({
    where: { id: 1 },
    select: { id: true, imageHistory: true },
  })
  if (!house) return NextResponse.json({ error: 'house_not_found' }, { status: 404 })

  const history = Array.isArray(house.imageHistory)
    ? [...(house.imageHistory as Prisma.JsonArray)]
    : []
  const themes = {
    ...binarySimThemes(house),
    [id]: { bg, ink },
  }
  const nextHistory = [
    ...history.filter(item =>
      !item || typeof item !== 'object' || Array.isArray(item)
      || (item as Prisma.JsonObject).type !== 'binarySimThemes',
    ),
    { type: 'binarySimThemes', themes },
  ]

  await prisma.userProfile.update({
    where: { id: house.id },
    data: { imageHistory: nextHistory as Prisma.InputJsonValue },
  })

  return NextResponse.json({
    ok: true,
    id: id as BinarySimId,
    theme: themes[id as BinarySimId],
  })
}
