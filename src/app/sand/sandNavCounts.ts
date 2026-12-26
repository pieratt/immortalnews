import { prisma } from '@/lib/prisma'
import type { SandNavActive } from './SandNavLinks'

export type SandNavCounts = Partial<Record<SandNavActive, number>>

export function navIdForType(type: string): SandNavActive | null {
  if (type === 'page' || type === 'zine') return 'collections'
  if (type === 'scroll') return 'scrolls'
  if (type === 'postcard') return 'postcards'
  if (type === 'research') return 'articles'
  if (type === 'gallery') return 'galleries'
  if (type === 'blank') return 'apps'
  return null
}

/** Artifact types that belong to a type-nav filter id. */
export function typesForNavId(id: SandNavActive): readonly string[] {
  if (id === 'collections') return ['page', 'zine']
  if (id === 'scrolls') return ['scroll']
  if (id === 'postcards') return ['postcard']
  if (id === 'articles') return ['research']
  if (id === 'galleries') return ['gallery']
  if (id === 'apps') return ['blank']
  return []
}

export function artifactMatchesNavFilter(type: string, filter: SandNavActive | null): boolean {
  if (!filter) return true
  return typesForNavId(filter).includes(type)
}

/** Tally type-index nav ids from a flat list of artifact types. */
export function sandNavCountsFromTypes(types: Iterable<string>): SandNavCounts {
  const counts: SandNavCounts = {}
  for (const type of types) {
    const id = navIdForType(type)
    if (!id) continue
    counts[id] = (counts[id] || 0) + 1
  }
  return counts
}

const TYPE_NAV_IDS = ['collections', 'scrolls', 'postcards', 'articles', 'galleries', 'apps'] as const

/** Type rows that have at least one object (profile left-nav filter). */
export function sandNavIdsFromCounts(counts: SandNavCounts): SandNavActive[] {
  return TYPE_NAV_IDS.filter(id => (counts[id] || 0) > 0)
}

/**
 * Site-wide or per-profile object counts for the left nav.
 * Members is only filled for the site-wide (no profile) case.
 */
export async function loadSandNavCounts(opts?: {
  userProfileId?: number
}): Promise<SandNavCounts> {
  const profileId = opts?.userProfileId
  const [groups, memberCount] = await Promise.all([
    prisma.artifact.groupBy({
      by: ['type'],
      where: {
        visibility: 'public',
        publishedRevisionId: { not: null },
        ...(profileId ? { userProfileId: profileId } : { hiddenFromHome: false }),
      },
      _count: { _all: true },
    }),
    profileId ? Promise.resolve(0) : prisma.userProfile.count(),
  ])

  const counts: SandNavCounts = {}
  for (const row of groups) {
    const id = navIdForType(row.type)
    if (!id) continue
    counts[id] = (counts[id] || 0) + row._count._all
  }
  if (!profileId) counts.members = memberCount
  return counts
}
