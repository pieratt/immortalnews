import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'
import { ARTIFACT_GUEST_COOKIE, getArtifactUser } from '@/lib/artifactAuth'
import { normalizeAesthetic } from '@/lib/makerAesthetic'
import { interpretPersonalityPromptWithAI } from '@/lib/makerPersonalityAI'
import { prisma } from '@/lib/prisma'
import { ensureMemberProfile } from '@/lib/memberProfiles'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'
import { AIGatewayError } from '@/lib/ai/types'

export async function POST() {
  const existing = await getArtifactUser()
  if (existing) {
    const ensuredProfile = await ensureMemberProfile(existing)
    const profile = await prisma.userProfile.findUniqueOrThrow({
      where: { id: ensuredProfile.id },
      select: { id: true, title: true, username: true, slug: true, makerAesthetic: true },
    })
    const guestUserId = (await cookies()).get(ARTIFACT_GUEST_COOKIE)?.value
    let claimedArtifactCount = 0

    if (existing.email && guestUserId && guestUserId !== existing.id && guestUserId.startsWith('maker_')) {
      claimedArtifactCount = await prisma.$transaction(async tx => {
        const guestArtifacts = await tx.artifact.findMany({
          where: { userId: guestUserId },
          orderBy: { createdAt: 'asc' },
        })

        for (const artifact of guestArtifacts) {
          let slug = artifact.slug
          for (let suffix = 2; await tx.artifact.findUnique({
            where: { userProfileId_slug: { userProfileId: profile.id, slug } },
            select: { id: true },
          }); suffix++) {
            slug = `${artifact.slug}-${suffix}`
          }
          await tx.artifact.update({
            where: { id: artifact.id },
            data: {
              userId: existing.id,
              userProfileId: profile.id,
              slug,
            },
          })
        }

        await tx.user.deleteMany({ where: { id: guestUserId } })
        return guestArtifacts.length
      })
    }

    const response = NextResponse.json({
      userId: existing.id,
      anonymous: !existing.email,
      name: profile.title || profile.username || '',
      email: existing.email || '',
      handle: profile.slug || profile.username,
      claimedArtifactCount,
      aesthetic: normalizeAesthetic(profile.makerAesthetic, profile.slug || profile.username),
    })
    if (existing.email && guestUserId) {
      response.cookies.set(ARTIFACT_GUEST_COOKIE, '', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 0,
      })
    }
    return response
  }

  return NextResponse.json({
    error: 'Wvrld is invite-only. Sign in with an invited email to create or publish.',
    code: 'invite_required',
  }, { status: 403 })
}

export async function PATCH(request: NextRequest) {
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)
  const user = access.user
  const body = await request.json().catch(() => ({}))
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : ''
  const profile = await ensureMemberProfile(user)

  const current = await prisma.userProfile.findUniqueOrThrow({
    where: { id: profile.id },
    select: { username: true, slug: true, makerAesthetic: true },
  })
  let aesthetic = normalizeAesthetic(current.makerAesthetic, current.slug || current.username)
  let reply: string | undefined
  if (typeof body.prompt === 'string' && body.prompt.trim()) {
    try {
      const interpreted = await interpretPersonalityPromptWithAI(body.prompt.trim(), aesthetic, user.email ? user.id : undefined)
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
      const interpreted = await interpretPersonalityPromptWithAI(body.vibe.trim(), aesthetic, user.email ? user.id : undefined)
      aesthetic = interpreted.aesthetic
      reply = interpreted.reply
    } catch (error) {
      if (error instanceof AIGatewayError) {
        return NextResponse.json({ error: error.message, code: error.code }, { status: error.status })
      }
      throw error
    }
  } else if (body.aesthetic && typeof body.aesthetic === 'object') {
    aesthetic = normalizeAesthetic(body.aesthetic, current.slug || current.username)
  }

  // Guests can save aesthetic; signed-in members can also rename.
  const updated = await prisma.userProfile.update({
    where: { id: profile.id },
    data: {
      ...(user.email && name ? { title: name } : {}),
      makerAesthetic: aesthetic,
    },
    select: { title: true, username: true, slug: true, makerAesthetic: true },
  })
  return NextResponse.json({
    profile: updated,
    handle: updated.slug || updated.username,
    aesthetic: normalizeAesthetic(updated.makerAesthetic, updated.slug || updated.username),
    reply,
  })
}
