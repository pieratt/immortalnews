import { randomBytes } from 'crypto'
import type { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { cleanMakerHandle, normalizeEmail } from '@/lib/interviews'

/** Guest/magazine actor cookie helpers — still used by sand auth. */

export const MAGAZINE_ACTOR_COOKIE = 'wvrld_magazine_actor'
const MAGAZINE_SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

const DEFAULT_COLOR_1 = '#FAF9FA'
const DEFAULT_COLOR_2 = '#1F1E1E'

function randomSlug(prefix: string) {
  return `${prefix}-${randomBytes(6).toString('hex')}`
}

export function setMagazineActorCookie(response: NextResponse, userId: string) {
  response.cookies.set(MAGAZINE_ACTOR_COOKIE, userId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: MAGAZINE_SESSION_MAX_AGE_SECONDS,
  })
}

export function clearMagazineActorCookie(response: NextResponse) {
  response.cookies.set(MAGAZINE_ACTOR_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
}

export async function getMagazineActor(actorUserId?: string | null) {
  if (!actorUserId) return null
  return prisma.user.findUnique({
    where: { id: actorUserId },
    include: { profile: true },
  })
}

export async function getMagazineSessionUser(request: NextRequest) {
  const actor = await getMagazineActor(request.cookies.get(MAGAZINE_ACTOR_COOKIE)?.value)
  if (!actor?.email || !actor.profile) return null
  return actor
}

export async function ensureMagazineActor(actorUserId?: string | null) {
  if (actorUserId) {
    const existing = await prisma.user.findUnique({
      where: { id: actorUserId },
      include: { profile: true },
    })
    if (existing?.profile) return existing
  }

  const slug = randomSlug('visitor')
  return prisma.user.create({
    data: {
      profile: {
        create: {
          username: slug,
          slug,
          title: slug,
          color1: DEFAULT_COLOR_1,
          color2: DEFAULT_COLOR_2,
        },
      },
    },
    include: { profile: true },
  })
}

export async function ensureMagazineUser(emailValue: unknown, handleValue: unknown) {
  const email = normalizeEmail(emailValue)
  const makerHandle = cleanMakerHandle(handleValue)
  if (!email || !email.includes('@') || email.length > 320) throw new Error('Email is required.')
  if (!makerHandle) throw new Error('Add a name.')

  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email },
    include: { profile: true },
  })

  const handleOwner = await prisma.userProfile.findFirst({
    where: {
      OR: [{ username: makerHandle }, { slug: makerHandle }],
      userId: { not: user.id },
    },
    select: { id: true },
  })
  if (handleOwner) throw new Error('That name is taken.')

  const profile = user.profile
    ? await prisma.userProfile.update({
        where: { id: user.profile.id },
        data: { username: makerHandle, slug: makerHandle },
      })
    : await prisma.userProfile.create({
        data: {
          userId: user.id,
          username: makerHandle,
          slug: makerHandle,
          title: makerHandle,
          color1: DEFAULT_COLOR_1,
          color2: DEFAULT_COLOR_2,
        },
      })

  return { user, profile, makerHandle }
}

export async function updateMagazineUser(userId: string, emailValue: unknown, handleValue: unknown) {
  const email = normalizeEmail(emailValue)
  const makerHandle = cleanMakerHandle(handleValue)
  if (!email || !email.includes('@') || email.length > 320) throw new Error('Email is required.')
  if (!makerHandle) throw new Error('Add a name.')

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { profile: true },
  })
  if (!user) throw new Error('User not found.')

  const emailOwner = await prisma.user.findFirst({
    where: { email, id: { not: user.id } },
    select: { id: true },
  })
  if (emailOwner) throw new Error('That email is already in use.')

  const handleOwner = await prisma.userProfile.findFirst({
    where: {
      OR: [{ username: makerHandle }, { slug: makerHandle }],
      userId: { not: user.id },
    },
    select: { id: true },
  })
  if (handleOwner) throw new Error('That name is taken.')

  const [updatedUser, profile] = await prisma.$transaction(async tx => {
    const nextUser = await tx.user.update({
      where: { id: user.id },
      data: {
        email,
        ...(email !== (user.email || '').toLowerCase() ? { emailVerified: null } : {}),
      },
    })
    const nextProfile = user.profile
      ? await tx.userProfile.update({
          where: { id: user.profile.id },
          data: { username: makerHandle, slug: makerHandle },
        })
      : await tx.userProfile.create({
          data: {
            userId: user.id,
            username: makerHandle,
            slug: makerHandle,
            title: makerHandle,
            color1: DEFAULT_COLOR_1,
            color2: DEFAULT_COLOR_2,
          },
        })
    return [nextUser, nextProfile]
  })

  return { user: updatedUser, profile, makerHandle }
}
