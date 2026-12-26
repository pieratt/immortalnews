import { isSandCreatorEmail } from '@/lib/sandAllowlist'
import { prisma } from '@/lib/prisma'

export type SandAccessActor = {
  id: string
  email?: string | null
  role?: string | null
  profile?: { slug?: string | null; username?: string | null } | null
}

function isSandAdmin(user: SandAccessActor) {
  const handle = (user.profile?.slug || user.profile?.username || '').toLowerCase()
  return user.role === 'owner' || user.role === 'admin' || handle === 'pieratt'
}

/** True when the account may create, upload, publish, or fork on Sand. */
export async function hasSandAccess(user: SandAccessActor): Promise<boolean> {
  if (isSandAdmin(user)) return true
  const email = user.email?.trim().toLowerCase()
  if (!email) return false
  if (isSandCreatorEmail(email)) return true
  // Match on who accepted as well as the address, so access survives an email change.
  const invitation = await prisma.invitation.findFirst({
    where: { status: 'accepted', OR: [{ email }, { acceptedUserId: user.id }] },
    select: { id: true },
  })
  return Boolean(invitation)
}
