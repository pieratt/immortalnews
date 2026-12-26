import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { oldeKind } from '@/lib/oldeLinks'
import { invalidateOldeFeedCatalog } from '@/lib/oldeFeedLoad'
import {
  oldeGridBackAt,
  oldeGridFrontAt,
  oldeGridMovedId,
  oldeGridOrderStamps,
  OLDE_GRID_EVENT_WINDOW_MS,
  OLDE_GRID_ORDER_MAX,
  oldeGridSortAt,
  oldeQuoteGridDesk,
  oldeQuoteMatchesGridDesk,
  parseOldeGridAt,
  serializeOldeGridAt,
  type OldeGridEdge,
} from '@/lib/oldeGridOrder'

const quoteSelect = {
  id: true,
  userId: true,
  userProfileId: true,
  createdAt: true,
  gridAt: true,
  kind: true,
  links: true,
  imageUrl: true,
  repostOf: { select: { kind: true, links: true, imageUrl: true } },
} as const

export type OldeGridQuote = {
  id: number
  userId: string
  userProfileId: number
  createdAt: Date
  gridAt: unknown
  kind: string | null
  links: unknown
  imageUrl: string | null
  repostOf: { kind: string | null; links: unknown; imageUrl: string | null } | null
}

export async function loadOldeGridQuote(quoteId: number) {
  return prisma.quote.findUnique({
    where: { id: quoteId },
    select: quoteSelect,
  }) as Promise<OldeGridQuote | null>
}

export async function loadOldeGridQuotes(ids: number[]) {
  const unique = [...new Set(ids.filter(id => Number.isInteger(id) && id > 0))].slice(0, OLDE_GRID_ORDER_MAX)
  if (!unique.length) return []
  return prisma.quote.findMany({
    where: { id: { in: unique } },
    select: quoteSelect,
  }) as Promise<OldeGridQuote[]>
}

/**
 * Pin a post to the front or back of its own folder on the owner's profile.
 * createdAt is left alone so Latest / All stay chronological, and a later
 * post still lands at the front of the line.
 */
export async function placeOldeQuoteOnGrid(quote: OldeGridQuote, edge: OldeGridEdge) {
  const desk = oldeQuoteGridDesk(oldeKind(quote.repostOf ?? quote))
  if (!desk) return { error: 'no_desk' as const }

  const current = oldeGridSortAt(quote, desk)
  const rows = await prisma.quote.findMany({
    where: {
      userProfileId: quote.userProfileId,
      visibility: 'public',
      id: { not: quote.id },
    },
    select: {
      id: true,
      createdAt: true,
      gridAt: true,
      kind: true,
      links: true,
      imageUrl: true,
      repostOf: { select: { kind: true, links: true, imageUrl: true } },
    },
  })
  const siblings = rows
    .filter(row => oldeQuoteMatchesGridDesk(row, desk))
    .map(row => ({ id: row.id, at: oldeGridSortAt(row, desk) }))
    .sort((a, b) => b.at.getTime() - a.at.getTime() || b.id - a.id)
  const siblingTop = siblings[0] ?? null
  const topBefore = !siblingTop || current.getTime() >= siblingTop.at.getTime() ? quote.id : siblingTop.id
  let at: Date
  if (edge === 'front') {
    at = oldeGridFrontAt()
  } else {
    at = oldeGridBackAt(siblings[siblings.length - 1]?.at ?? null, current)
  }
  const topAfter = edge === 'front' ? quote.id : siblingTop?.id ?? quote.id

  const next = parseOldeGridAt(quote.gridAt)
  next[desk] = at.getTime()
  await prisma.quote.update({
    where: { id: quote.id },
    data: { gridAt: serializeOldeGridAt(next) as Prisma.InputJsonValue },
  })
  invalidateOldeFeedCatalog()
  const siblingLast = siblings[siblings.length - 1]
  const reordered = edge === 'front'
    ? topBefore !== topAfter
    : Boolean(siblingLast && current.getTime() >= siblingLast.at.getTime())
  if (reordered) {
    await recordOldeGridMove({
      profileId: quote.userProfileId,
      desk,
      movedId: quote.id,
      topBefore,
      topAfter,
    })
  }
  return { ok: true as const, desk, at }
}

/**
 * Write one folder's visible order. createdAt stays put, so Latest / All
 * remain chronological and a post filed later still opens the row.
 */
export async function orderOldeQuotesOnGrid(quotes: OldeGridQuote[], ids: number[]) {
  const unique = [...new Set(ids.filter(id => Number.isInteger(id) && id > 0))].slice(0, OLDE_GRID_ORDER_MAX)
  if (unique.length < 2) return { error: 'bad_request' as const }
  const byId = new Map(quotes.map(quote => [quote.id, quote]))
  const ordered = unique.flatMap(id => {
    const quote = byId.get(id)
    return quote ? [quote] : []
  })
  if (ordered.length !== unique.length) return { error: 'not_found' as const }
  const desks = ordered.map(quote => oldeQuoteGridDesk(oldeKind(quote.repostOf ?? quote)))
  const desk = desks[0]
  if (!desk || desks.some(item => item !== desk)) return { error: 'no_desk' as const }
  const profileId = ordered[0].userProfileId
  if (ordered.some(quote => quote.userProfileId !== profileId)) return { error: 'mixed_profile' as const }

  const before = ordered
    .slice()
    .sort((a, b) => oldeGridSortAt(b, desk).getTime() - oldeGridSortAt(a, desk).getTime() || b.id - a.id)
    .map(quote => quote.id)
  const moved = oldeGridMovedId(before, unique)

  const stamps = oldeGridOrderStamps(unique)
  await prisma.$transaction(ordered.map(quote => {
    const next = parseOldeGridAt(quote.gridAt)
    next[desk] = stamps.get(quote.id) ?? Date.now()
    return prisma.quote.update({
      where: { id: quote.id },
      data: { gridAt: serializeOldeGridAt(next) as Prisma.InputJsonValue },
    })
  }))
  invalidateOldeFeedCatalog()
  if (moved != null) {
    await recordOldeGridMove({
      profileId,
      desk,
      movedId: moved,
      topBefore: before[0] ?? null,
      topAfter: unique[0] ?? null,
    })
  }
  return { ok: true as const, desk, ids: unique }
}

/**
 * Latest reports rearranging as bursts: one row per member per folder,
 * extended while moves keep landing within the hour.
 */
export async function recordOldeGridMove({
  profileId,
  desk,
  movedId,
  topBefore,
  topAfter,
}: {
  profileId: number
  desk: string
  movedId: number
  topBefore: number | null
  topAfter: number | null
}) {
  try {
    const open = await prisma.quoteGridEvent.findFirst({
      where: {
        userProfileId: profileId,
        desk,
        updatedAt: { gte: new Date(Date.now() - OLDE_GRID_EVENT_WINDOW_MS) },
      },
      orderBy: { updatedAt: 'desc' },
    })
    if (open) {
      await prisma.quoteGridEvent.update({
        where: { id: open.id },
        data: {
          quoteIds: [movedId, ...open.quoteIds.filter(id => id !== movedId)].slice(0, 24),
          topQuoteId: topAfter,
          moves: { increment: 1 },
        },
      })
      return
    }
    await prisma.quoteGridEvent.create({
      data: {
        userProfileId: profileId,
        desk,
        quoteIds: [movedId],
        startTopId: topBefore,
        topQuoteId: topAfter,
      },
    })
  } catch (error) {
    console.error('Grid move event failed', error)
  }
}
