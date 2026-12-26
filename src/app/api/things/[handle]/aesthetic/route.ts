import { getArtifactUser } from '@/lib/artifactAuth'
import { NextRequest, NextResponse } from 'next/server'
import { canEditMakerAesthetic } from '@/lib/makerSettingsAuth'
import {
  normalizeAesthetic,
  normalizeAiFacet,
  themeLabel,
} from '@/lib/makerAesthetic'
import { interpretPersonalityPromptWithAI } from '@/lib/makerPersonalityAI'
import { sanitizePostcardSignature } from '@/lib/postcardSignature'
import { prisma } from '@/lib/prisma'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'
import { AIGatewayError } from '@/lib/ai/types'

async function findTargetProfile(handle: string) {
  return prisma.userProfile.findFirst({
    where: {
      OR: [
        { slug: handle.toLowerCase() },
        { username: handle.toLowerCase() },
      ],
    },
    select: {
      id: true,
      username: true,
      slug: true,
      title: true,
      makerAesthetic: true,
    },
  })
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params
  const target = await findTargetProfile(handle)
  if (!target) {
    return NextResponse.json({ error: 'Maker not found' }, { status: 404 })
  }

  const viewer = await getArtifactUser()
  const canEdit = canEditMakerAesthetic({
    viewer,
    targetProfile: target,
  })
  const aesthetic = normalizeAesthetic(target.makerAesthetic, target.slug || target.username)

  return NextResponse.json({
    handle: target.slug || target.username,
    username: target.username,
    title: target.title,
    canEdit,
    aesthetic,
    themeLabel: themeLabel(aesthetic.theme),
  })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)
  const viewer = access.user
  if (!viewer.profile) {
    return NextResponse.json({ error: 'Profile required' }, { status: 400 })
  }

  const target = await findTargetProfile(handle)
  if (!target) {
    return NextResponse.json({ error: 'Maker not found' }, { status: 404 })
  }

  if (!canEditMakerAesthetic({ viewer, targetProfile: target })) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await request.json().catch(() => ({}))
  const current = normalizeAesthetic(target.makerAesthetic, target.slug || target.username)

  let aesthetic = current
  let reply: string | undefined

  // Primary path: personality prompt → anchors.
  if (typeof body.prompt === 'string' && body.prompt.trim()) {
    try {
      const interpreted = await interpretPersonalityPromptWithAI(body.prompt.trim(), current, viewer.id)
      aesthetic = interpreted.aesthetic
      reply = interpreted.reply
    } catch (error) {
      if (error instanceof AIGatewayError) {
        return NextResponse.json({ error: error.message, code: error.code }, { status: error.status })
      }
      throw error
    }
  } else if (typeof body.vibe === 'string' && body.vibe.trim()) {
    try {
      const interpreted = await interpretPersonalityPromptWithAI(body.vibe.trim(), current, viewer.id)
      aesthetic = interpreted.aesthetic
      reply = interpreted.reply
    } catch (error) {
      if (error instanceof AIGatewayError) {
        return NextResponse.json({ error: error.message, code: error.code }, { status: error.status })
      }
      throw error
    }
  } else if (typeof body.postcardSignature === 'string') {
    aesthetic = {
      ...current,
      postcardSignature: sanitizePostcardSignature(body.postcardSignature),
    }
  } else if (body.aiFacet && typeof body.aiFacet === 'object') {
    // Avatar editor path: merge only the facet settings into the saved
    // aesthetic so it never clobbers a freshly applied style prompt.
    aesthetic = { ...current, aiFacet: normalizeAiFacet(body.aiFacet) }
  } else if (body.aesthetic && typeof body.aesthetic === 'object') {
    aesthetic = normalizeAesthetic(body.aesthetic)
  }

  if (typeof body.postcardSignature !== 'string' && current.postcardSignature) {
    aesthetic = { ...aesthetic, postcardSignature: current.postcardSignature }
  }

  const updated = await prisma.userProfile.update({
    where: { id: target.id },
    data: { makerAesthetic: aesthetic },
    select: {
      username: true,
      slug: true,
      title: true,
      makerAesthetic: true,
    },
  })

  const next = normalizeAesthetic(updated.makerAesthetic)
  return NextResponse.json({
    handle: updated.slug || updated.username,
    username: updated.username,
    title: updated.title,
    canEdit: true,
    aesthetic: next,
    reply,
    themeLabel: themeLabel(next.theme),
  })
}
