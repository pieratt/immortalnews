import { prisma } from '@/lib/prisma'

/** The site itself is a maker: UserProfile 1 (@wvrld) owns the front page. */
export const SITE_PROFILE_ID = 1

/** Public-facing username for the site profile — always Wvrld. */
export function sandDisplayUsername(username: string, slug?: string | null) {
  const key = (slug || username).toLowerCase()
  if (key === 'wvrld' || key === 'sand') return 'wvrld'
  return username
}

export function sandDisplayTitle(
  title: string | null | undefined,
  username: string,
  slug?: string | null,
) {
  const key = (slug || username).toLowerCase()
  if (key === 'wvrld' || key === 'sand') return (title || 'Wvrld').trim() || 'Wvrld'
  return (title || username).trim() || username
}

export async function getSiteProfile() {
  return prisma.userProfile.findUnique({
    where: { id: SITE_PROFILE_ID },
    select: {
      id: true,
      username: true,
      slug: true,
      title: true,
      description: true,
      website: true,
      location: true,
      avatarUrl: true,
      makerAesthetic: true,
      user: { select: { email: true } },
    },
  })
}
