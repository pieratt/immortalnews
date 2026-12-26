import { cache } from 'react'
import { prisma } from '@/lib/prisma'
import {
  isOldePageDesk,
  oldeKind,
  oldeQuoteInstagramHealLink,
  oldeQuoteSourceCredit,
  type OldeMosaicKind,
  type OldePageDesk,
  type OldeSourceCredit,
} from '@/lib/oldeLinks'
import { oldeAvatarCrops, oldeAvatarSrc, oldeProfileHandle, OLDE_RECORD_TAKE } from '@/lib/oldeTechShared'

/** A source appears once it has more than two credited posts. */
export const OLDE_SOURCE_POST_MIN = 3

/**
 * Service and placeholder labels that get stored when an extract has no
 * person. They are not sources.
 */
const OLDE_SOURCE_NOT_A_PERSON = new Set([
  'spotify',
  'youtube',
  'instagram',
  'amazon',
  'kindle',
  'twitter',
  'x',
  'playlist',
  'various artists',
  'unknown',
])

export function oldeSourceIsPerson(name: string) {
  const bare = name.replace(/^@/, '').trim().toLowerCase()
  return bare.length > 1 && !OLDE_SOURCE_NOT_A_PERSON.has(bare)
}

export type OldeSourceCatalogEntry = OldeSourceCredit & {
  count: number
  /** Instagram permalink whose account photo is still missing. */
  healUrl?: string
  healId?: number
}

type CatalogQuote = {
  id?: number
  kind?: string | null
  imageUrl?: string | null
  links?: unknown
  author?: { name?: string | null; slug?: string | null; imageUrl?: string | null } | null
  repostOf?: {
    id?: number
    kind?: string | null
    imageUrl?: string | null
    links?: unknown
    author?: { name?: string | null; slug?: string | null; imageUrl?: string | null } | null
  } | null
}

/**
 * One face per source on the desk where that source's posts live.
 * A YouTube channel and a Kindle author stay separate even when the
 * names match, so a click can open the right grid.
 */
export function oldeSourceCatalog(
  quotes: CatalogQuote[],
  min = OLDE_SOURCE_POST_MIN,
): OldeSourceCatalogEntry[] {
  const counts = new Map<string, OldeSourceCatalogEntry>()
  for (const quote of quotes) {
    const subject = quote.repostOf ?? quote
    const credit = oldeQuoteSourceCredit(subject)
    if (!credit || !oldeSourceIsPerson(credit.name)) continue
    const key = `${credit.desk}:${credit.slug}`
    const bucket = counts.get(key)
    if (bucket) {
      bucket.count += 1
      if (!bucket.face && credit.face) bucket.face = credit.face
      if (!bucket.alias && credit.alias) bucket.alias = credit.alias
      rememberInstagramHeal(bucket, subject)
    } else {
      const next: OldeSourceCatalogEntry = { ...credit, count: 1 }
      rememberInstagramHeal(next, subject)
      counts.set(key, next)
    }
  }
  return [...counts.values()]
    .filter(entry => entry.count >= min)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

/** Keep one permalink we can ask for a missing Instagram account photo. */
function rememberInstagramHeal(
  bucket: OldeSourceCatalogEntry,
  subject: { id?: number; links?: unknown },
) {
  if (bucket.face) {
    delete bucket.healUrl
    delete bucket.healId
    return
  }
  if (bucket.healUrl || !subject.id) return
  const heal = oldeQuoteInstagramHealLink(subject)
  if (!heal) return
  bucket.healUrl = heal.url
  bucket.healId = subject.id
}

/** Compare a Sources search to a name, a handle, or a display name. `@` is optional. */
export function oldeSourceMatchesQuery(
  entry: { name: string; slug: string; alias?: string },
  query: string,
) {
  const needle = normalizeOldeSourceQuery(query)
  if (!needle) return true
  return [entry.name, entry.slug, entry.alias].some(field => {
    if (!field) return false
    return normalizeOldeSourceQuery(field).includes(needle)
  })
}

function normalizeOldeSourceQuery(raw: string) {
  return raw
    .replace(/@/g, '')
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function oldeSourceDeskLabel(desk: OldePageDesk) {
  if (desk === 'tweets') return 'x'
  if (desk === 'video') return 'youtube'
  if (desk === 'music') return 'spotify'
  if (desk === 'amazon') return 'amazon'
  if (desk === 'instagram') return 'instagram'
  if (desk === 'websites') return 'www'
  return desk
}

/** Folder a quote belongs on. Plain text rides with Kindle. */
export function oldeQuotePageDesk(
  quote: { kind?: string | null; imageUrl?: string | null; links?: unknown } | null | undefined,
): OldePageDesk {
  const kind = oldeKind(quote)
  return isOldePageDesk(kind) ? kind : 'amazon'
}

/**
 * Faces for the page you're on, fullest first.
 * X (and Latest) keep the "more than two posts" bar at rest. Search
 * passes `{ min: 1 }` so one- and two-post accounts still come up.
 * Every other folder already lists each artist or author with a post.
 */
export function oldeSourcesForDesk(
  sources: OldeSourceCatalogEntry[],
  desk: OldePageDesk | 'all',
  opts?: { min?: number },
): OldeSourceCatalogEntry[] {
  const rows = sources.filter(entry => {
    if (desk !== 'all' && entry.desk !== desk) return false
    const min = opts?.min ?? (desk === 'tweets' || desk === 'all' ? OLDE_SOURCE_POST_MIN : 1)
    return entry.count >= min
  })
  return [...rows].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

/** The only Wvrld members in the picker, in the order they are listed. */
export const OLDE_PICKER_MEMBERS = ['pieratt', 'whereskap', 'allan'] as const

export type OldeMemberCatalogEntry = {
  slug: string
  name: string
  face: string
  count: number
  desks: Partial<Record<OldePageDesk, number>>
  focusX?: number
  focusY?: number
  zoom?: number
}

type MemberQuote = {
  kind?: string | null
  imageUrl?: string | null
  links?: unknown
  userProfile?: { slug?: string | null; username?: string | null } | null
  repostOf?: { kind?: string | null; imageUrl?: string | null; links?: unknown } | null
}

/** Counts for the three members, overall and per folder. Anyone else is left out. */
export function oldeMemberCatalog(quotes: MemberQuote[]): { slug: string; name: string; count: number; desks: Partial<Record<OldePageDesk, number>> }[] {
  const counts = new Map<string, number>()
  const desks = new Map<string, Partial<Record<OldePageDesk, number>>>()
  for (const quote of quotes) {
    const handle = oldeProfileHandle(quote.userProfile).toLowerCase()
    if (!handle) continue
    if (!(OLDE_PICKER_MEMBERS as readonly string[]).includes(handle)) continue
    counts.set(handle, (counts.get(handle) ?? 0) + 1)
    const desk = oldeQuotePageDesk(quote.repostOf ?? quote)
    const row = desks.get(handle) ?? {}
    row[desk] = (row[desk] ?? 0) + 1
    desks.set(handle, row)
  }
  return OLDE_PICKER_MEMBERS.map(slug => ({
    slug,
    name: `@${slug}`,
    count: counts.get(slug) ?? 0,
    desks: desks.get(slug) ?? {},
  }))
}

/**
 * Members who have posts on this folder, fullest first.
 * All keeps the listed order and the overall count.
 */
export function oldeMembersForDesk<T extends { slug: string; name: string; count: number; desks?: Partial<Record<OldePageDesk, number>> }>(
  members: T[],
  desk: OldePageDesk | 'all',
): T[] {
  if (desk === 'all') return members
  return members
    .map(entry => ({ ...entry, count: entry.desks?.[desk] ?? 0 }))
    .filter(entry => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

/** Faces and counts for the Members tab. Same post window as the mosaic. */
export const loadOldeMemberCatalog = cache(async (): Promise<OldeMemberCatalogEntry[]> => {
  const [quotes, profiles] = await Promise.all([
    prisma.quote.findMany({
      where: { visibility: 'public' },
      orderBy: { createdAt: 'desc' },
      take: OLDE_RECORD_TAKE,
      select: {
        kind: true,
        imageUrl: true,
        links: true,
        userProfile: { select: { slug: true, username: true } },
        repostOf: { select: { kind: true, imageUrl: true, links: true } },
      },
    }),
    prisma.userProfile.findMany({
      where: {
        OR: OLDE_PICKER_MEMBERS.flatMap(handle => [{ slug: handle }, { username: handle }]),
      },
      select: { slug: true, username: true, avatarUrl: true, imageHistory: true },
    }),
  ])
  const counts = oldeMemberCatalog(quotes)
  return counts.map(entry => {
    const profile = profiles.find(row => oldeProfileHandle(row).toLowerCase() === entry.slug)
    const face = profile ? oldeAvatarSrc(profile) : ''
    const crop = profile?.avatarUrl ? oldeAvatarCrops(profile)[profile.avatarUrl] : undefined
    return {
      ...entry,
      face,
      ...(crop ? { focusX: crop.focusX, focusY: crop.focusY, zoom: crop.zoom } : {}),
    }
  })
})

/** Public sources for the site-wide picker. Same window as the mosaic. */
export const loadOldeSourceCatalog = cache(async () => {
  const quotes = await prisma.quote.findMany({
    where: { visibility: 'public' },
    orderBy: { createdAt: 'desc' },
    take: OLDE_RECORD_TAKE,
      select: {
        id: true,
        kind: true,
        imageUrl: true,
        links: true,
        author: { select: { name: true, slug: true, imageUrl: true } },
        repostOf: {
          select: {
            id: true,
            kind: true,
            imageUrl: true,
            links: true,
            author: { select: { name: true, slug: true, imageUrl: true } },
          },
        },
      },
  })
  return oldeSourceCatalog(quotes, 1)
})
