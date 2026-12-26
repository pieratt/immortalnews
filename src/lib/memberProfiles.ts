import { prisma } from './prisma'
import { RESERVED_PUBLIC_HANDLES } from './reservedHandles'

type UserWithProfile = {
  id: string
  email: string | null
  profile?: { id: number; username?: string } | null
}

function baseHandleFromEmail(email: string | null | undefined) {
  const local = (email || 'member').split('@')[0] || 'member'
  const cleaned = local
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)

  if (!cleaned || cleaned.length < 2 || RESERVED_PUBLIC_HANDLES.has(cleaned)) {
    return 'member'
  }
  return cleaned
}

async function uniqueHandle(base: string) {
  for (let i = 0; i < 100; i++) {
    const candidate = i === 0 ? base : `${base}-${i + 1}`
    const existing = await prisma.userProfile.findFirst({
      where: {
        OR: [
          { username: candidate },
          { slug: candidate },
        ],
      },
      select: { id: true },
    })
    if (!existing) return candidate
  }

  return `${base}-${Date.now()}`
}

export async function ensureMemberProfile(user: UserWithProfile) {
  if (user.profile) return user.profile

  const handle = await uniqueHandle(baseHandleFromEmail(user.email))
  return prisma.userProfile.create({
    data: {
      userId: user.id,
      username: handle,
      slug: handle,
      title: handle,
      color1: '#0b0b0e',
      color2: '#f3f3f3',
    },
  })
}
