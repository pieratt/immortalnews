import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { canonicalOldeAiHandle, oldeProfileHandle, oldeProfileSlugWhere } from '@/lib/oldeTechShared'
import { ShelvesMember } from '../../shelves/ShelvesPages'

export const dynamic = 'force-dynamic'

type GridProps = { params: Promise<{ handle: string }> }

async function findProfile(rawHandle: string) {
  const requested = decodeURIComponent(rawHandle).toLowerCase()
  const handle = canonicalOldeAiHandle(requested) ?? requested
  return prisma.userProfile.findFirst({ where: { OR: oldeProfileSlugWhere(handle) } })
}

export async function generateMetadata({ params }: GridProps): Promise<Metadata> {
  const profile = await findProfile((await params).handle)
  return { title: profile ? `wvrld | ${oldeProfileHandle(profile)} | grid` : 'wvrld' }
}

/** `/pieratt/grid`: one member's things, off their shelves, in one plain grid. */
export default async function GridMemberPage({ params }: GridProps) {
  const profile = await findProfile((await params).handle)
  if (!profile) notFound()
  return <ShelvesMember profile={profile} grid />
}
