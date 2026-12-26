import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { getAuthenticatedArtifactUser } from '@/lib/artifactAuth'
import { hasSandAccess } from '@/lib/sandAccessCore'
import {
  INTERVIEW_POST_GATE_COOKIE,
  interviewPostGateToken,
} from '@/lib/interviewPostGate'

export { isSandCreatorEmail, SAND_CREATOR_EMAIL_ALLOWLIST } from '@/lib/sandAllowlist'
export { hasSandAccess } from '@/lib/sandAccessCore'
export type { SandAccessActor } from '@/lib/sandAccessCore'

export async function requireSandCreator(): Promise<
  | { ok: true; user: NonNullable<Awaited<ReturnType<typeof getAuthenticatedArtifactUser>>> }
  | { ok: false; code: 'sign_in_required' | 'invite_required' }
> {
  const user = await getAuthenticatedArtifactUser()
  if (!user) return { ok: false, code: 'sign_in_required' }
  if (!(await hasSandAccess(user))) {
    // The existing WVRLD shared-password flow is also an explicit Sand invite.
    // Its HTTP-only gate cookie is checked server-side; knowing only a user id
    // or setting the actor cookie is not enough.
    const gate = (await cookies()).get(INTERVIEW_POST_GATE_COOKIE)?.value
    if (!gate || gate !== interviewPostGateToken()) {
      return { ok: false, code: 'invite_required' }
    }
  }
  return { ok: true, user }
}

/**
 * Who may change a profile's own name, bio, face and banner: Sand creators,
 * and any signed-in member with an email and a profile. Forum members come in
 * through the forum's own door (invite link or approved address) and are not
 * all Sand creators, but their profile is still theirs to keep. Each route
 * still checks that the profile being changed belongs to the viewer.
 */
export async function requireProfileEditor(): ReturnType<typeof requireSandCreator> {
  const access = await requireSandCreator()
  if (access.ok || access.code === 'sign_in_required') return access
  // Only a real signed-in session counts here, never the shared-password actor cookie.
  const session = await getServerSession(authOptions)
  const sessionUserId = (session?.user as { id?: string } | undefined)?.id
  const user = await getAuthenticatedArtifactUser()
  if (sessionUserId && user?.id === sessionUserId && user.email && user.profile) {
    return { ok: true, user }
  }
  return access
}

export function sandAccessErrorResponse(code: 'sign_in_required' | 'invite_required') {
  if (code === 'sign_in_required') {
    return NextResponse.json({ error: 'Sign in required', code }, { status: 401 })
  }
  return NextResponse.json({
    error: 'Wvrld is invite-only. Sign in with an invited email to create or publish.',
    code,
  }, { status: 403 })
}
