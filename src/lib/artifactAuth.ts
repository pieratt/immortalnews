import { cookies } from 'next/headers'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { MAGAZINE_ACTOR_COOKIE } from '@/lib/magazinePosts'
import {
  INTERVIEW_POST_GATE_COOKIE,
  interviewPostGateToken,
} from '@/lib/interviewPostGate'

export const ARTIFACT_GUEST_COOKIE = 'wvrld-maker-guest'

/**
 * Admin body-swap: when the real signed-in account is a site admin, this
 * cookie names the user they're currently acting as. The override is applied
 * inside getArtifactUser, so every surface (posting, settings, profile chips)
 * sees the inhabited identity — but only ever when the underlying account is
 * an admin, so a stray cookie on a normal account does nothing.
 */
export const SAND_INHABIT_COOKIE = 'wvrld_inhabit'

type ArtifactActor = {
  id: string
  role?: string | null
  profile?: { id?: number | null; slug?: string | null; username?: string | null } | null
} | null | undefined

/** Site-wide admin: owner/admin role or the pieratt handle. */
export function isSiteAdmin(user: ArtifactActor) {
  if (!user) return false
  const handle = (user.profile?.slug || user.profile?.username || '').toLowerCase()
  return user.role === 'owner' || user.role === 'admin' || handle === 'pieratt'
}

export function canManageArtifact(
  user: ArtifactActor,
  artifactUserId: string,
  artifactProfileId?: number | null,
) {
  if (!user) return false
  if (user.id === artifactUserId) return true
  if (artifactProfileId && user.profile?.id === artifactProfileId) return true
  return isSiteAdmin(user)
}

async function loadUser(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    include: { profile: true },
  })
}

/**
 * Resolve the Sand viewer.
 *
 * Order matters: a completed magazine login (actor cookie + email) must win over
 * an anonymous guest cookie, otherwise the gear stays on "Login" while the auth
 * modal thinks you're signed in as whoever the actor cookie last pointed at.
 */
async function resolveRealArtifactUser() {
  const session = await getServerSession(authOptions)
  const sessionUserId = (session?.user as { id?: string } | undefined)?.id
  if (sessionUserId) return loadUser(sessionUserId)

  const cookieStore = await cookies()
  const actorId = cookieStore.get(MAGAZINE_ACTOR_COOKIE)?.value
  if (actorId) {
    const actor = await loadUser(actorId)
    if (actor?.email && actor.profile) return actor
  }

  const gateCookie = cookieStore.get(INTERVIEW_POST_GATE_COOKIE)?.value
  const gateOk = Boolean(gateCookie && gateCookie === interviewPostGateToken())
  if (gateOk && actorId) {
    const actor = await loadUser(actorId)
    if (actor) return actor
  }

  const guestUserId = cookieStore.get(ARTIFACT_GUEST_COOKIE)?.value
  if (!guestUserId) return null
  return loadUser(guestUserId)
}

export async function getArtifactUser() {
  const real = await resolveRealArtifactUser()
  if (!real || !isSiteAdmin(real)) return real

  const cookieStore = await cookies()
  const inhabitId = cookieStore.get(SAND_INHABIT_COOKIE)?.value
  if (!inhabitId || inhabitId === real.id) return real
  const target = await loadUser(inhabitId)
  return target?.profile ? target : real
}

/**
 * The real signed-in account when it's a site admin — visible even while
 * inhabiting someone else, so the admin controls never disappear from under
 * the admin mid-swap.
 */
export async function getArtifactAdminActor() {
  const real = await resolveRealArtifactUser()
  return real && isSiteAdmin(real) ? real : null
}

/** AI credentials always belong to a real authenticated account, never a guest cookie. */
export async function getAuthenticatedArtifactUser() {
  const session = await getServerSession(authOptions)
  const userId = (session?.user as { id?: string } | undefined)?.id
  if (userId) {
    return prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true, aiPreference: true },
    })
  }

  const cookieStore = await cookies()
  const actorId = cookieStore.get(MAGAZINE_ACTOR_COOKIE)?.value
  if (!actorId) return null

  const user = await prisma.user.findUnique({
    where: { id: actorId },
    include: { profile: true, aiPreference: true },
  })
  // Shared-password actors count once they've finished the email/profile stage.
  return user?.email ? user : null
}
