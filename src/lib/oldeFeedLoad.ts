import { revalidateTag, unstable_cache } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { quoteInclude } from '@/lib/oldeTechShared'
import { viewerLikedQuoteIds, viewerRepostedQuoteIds } from '@/lib/oldeTech'
import {
  OLDE_FEED_CATALOG_TAKE,
  buildOldeCatalog,
  oldeFeedIndex,
  oldeFeedScopeRows,
  oldeFeedSignature,
  selectOldeFeedGroups,
  oldeProfileDashboardRows,
  oldeProfileQuoteDesk,
  selectOldeProfileFolderLeads,
  type OldeCatalogQuote,
  type OldeCatalogRow,
  type OldeFeedGroupRef,
  type OldeFeedQuery,
} from '@/lib/oldeFeedPage'
import type { OldeGridMove } from '@/lib/oldeGridOrder'
import {
  oldeDashboardState,
  oldeQuoteCardId,
} from '@/lib/oldeDashboardOrder'

export const OLDE_FEED_CATALOG_TAG = 'olde-feed-catalog'

/** Dev and a refresh loop both skip the Next cache. This one still holds. */
const CATALOG_MEMO_MS = 60_000
let catalogMemo: { at: number; data: ReturnType<typeof buildOldeCatalog> } | null = null

const displaySelect = {
  id: true,
  text: true,
  imageUrl: true,
  links: true,
  kind: true,
  citation: true,
  replyToId: true,
  author: { select: { name: true, slug: true, imageUrl: true } },
  work: { select: { id: true, year: true } },
} as const

const catalogSelect = {
  ...displaySelect,
  userId: true,
  userProfileId: true,
  createdAt: true,
  gridAt: true,
  userProfile: { select: { username: true, slug: true } },
  repostOf: { select: displaySelect },
} as const

async function readOldeFeedCatalog() {
  const now = Date.now()
  if (catalogMemo && now - catalogMemo.at < CATALOG_MEMO_MS) return catalogMemo.data
  const quotes = await prisma.quote.findMany({
    where: { visibility: 'public' },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: OLDE_FEED_CATALOG_TAKE,
    select: catalogSelect,
  })
  const data = buildOldeCatalog(quotes as OldeCatalogQuote[])
  catalogMemo = { at: now, data }
  return data
}

/**
 * Desk filing for the whole public record. Rebuilt on a post, and at least
 * daily, so a page view does not read every quote out of the database.
 */
export const loadOldeFeedCatalog = unstable_cache(
  readOldeFeedCatalog,
  ['olde-feed-catalog-v3'],
  { revalidate: 86_400, tags: [OLDE_FEED_CATALOG_TAG] },
)

export function invalidateOldeFeedCatalog() {
  catalogMemo = null
  revalidateTag(OLDE_FEED_CATALOG_TAG)
}

async function hydrateGroups(refs: OldeFeedGroupRef[]) {
  const ids = [...new Set(refs.flatMap(group => [group.rootId, ...group.replyIds]))]
  if (!ids.length) return []
  const quotes = await prisma.quote.findMany({
    where: { id: { in: ids } },
    include: quoteInclude,
  })
  const byId = new Map(quotes.map(quote => [quote.id, quote]))
  return refs.flatMap(ref => {
    const root = byId.get(ref.rootId)
    if (!root) return []
    return [{
      root,
      replies: ref.replyIds.flatMap(id => {
        const reply = byId.get(id)
        return reply ? [reply] : []
      }),
    }]
  })
}

/** One newest card per folder on a profile, for the unselected home. */
export async function loadOldeProfileFolderLeads(
  profileId: number,
  userId: string | null,
  hidden: readonly string[] = [],
) {
  const catalog = await loadOldeFeedCatalog()
  const leads = selectOldeProfileFolderLeads(catalog, profileId, hidden)
  const groups = await hydrateGroups(leads.map(lead => ({ rootId: lead.id, replyIds: [] })))
  const deskOf = new Map(leads.map(lead => [lead.id, lead.desk]))
  const displayIds = groups.map(group => group.root.repostOfId ?? group.root.id)
  const [liked, reposted] = await Promise.all([
    viewerLikedQuoteIds(userId, displayIds),
    viewerRepostedQuoteIds(userId, displayIds),
  ])
  return {
    groups: groups.map(group => ({
      ...group,
      desk: deskOf.get(group.root.id) ?? null,
    })),
    likedIds: [...liked],
    repostedIds: [...reposted],
  }
}

/**
 * Dashboard membership. `hydrate` loads the cards themselves; a folder page
 * only needs the ids, so its menus know which posts are already on the dashboard.
 */
export async function loadOldeProfileDashboard(
  profile: { id: number; imageHistory?: unknown },
  userId: string | null,
  hiddenFolders: readonly string[],
  hydrate: boolean,
) {
  const state = oldeDashboardState(profile)
  const catalog = await loadOldeFeedCatalog()
  const rows = oldeProfileDashboardRows(catalog, profile.id, hiddenFolders, state)
  const listedIds = rows.flatMap(row => row.ids)
  if (!hydrate) {
    return {
      state,
      listedIds,
      groups: [] as {
        root: Awaited<ReturnType<typeof hydrateGroups>>[number]['root']
        replies: Awaited<ReturnType<typeof hydrateGroups>>[number]['replies']
        cardId: string
        desk: string | null
      }[],
      likedIds: [] as number[],
      repostedIds: [] as number[],
    }
  }
  const byId = new Map(catalog.map(row => [row.id, row]))
  const wanted = rows.flatMap(row => row.ids)
  const groups = await hydrateGroups(wanted.map(id => ({ rootId: id, replyIds: [] })))
  const byRoot = new Map(groups.map(group => [group.root.id, group]))
  const deskOf = new Map(rows.flatMap(row => row.ids.map(id => [id, row.desk])))
  const displayIds = groups.map(group => group.root.repostOfId ?? group.root.id)
  const [liked, reposted] = await Promise.all([
    viewerLikedQuoteIds(userId, displayIds),
    viewerRepostedQuoteIds(userId, displayIds),
  ])
  return {
    state,
    listedIds,
    groups: wanted.flatMap(id => {
      const group = byRoot.get(id)
      if (!group) return []
      const row = byId.get(group.root.id)
      return [{
        ...group,
        cardId: oldeQuoteCardId(id),
        desk: deskOf.get(id) ?? (row ? oldeProfileQuoteDesk(row) : null),
      }]
    }),
    likedIds: [...liked],
    repostedIds: [...reposted],
  }
}

function latestShowsMoves(query: OldeFeedQuery) {
  return query.mix
    && (query.scope === 'latest' || query.scope === 'profile' || query.scope === 'home')
    && query.sort !== 'random'
    && !query.kind.length
    && !query.src.length
    && !query.member.length
    && !query.era.length
    && !query.tab
}

/**
 * Folder rearranging that falls between this page's first and last filing,
 * each with the post it moved as the preview. The first page reaches up to
 * now; the last page reaches back to the beginning.
 */
async function loadOldeGridMoves(
  catalog: OldeCatalogRow[],
  query: OldeFeedQuery,
  groups: OldeFeedGroupRef[],
  hasMore: boolean,
) {
  const at = new Map(catalog.map(row => [row.id, row.at]))
  const before = query.offset > 0
    ? selectOldeFeedGroups(catalog, { ...query, offset: query.offset - 1, pageSize: 1 }).groups[0]
    : null
  const upper = before ? at.get(before.rootId) : undefined
  const last = groups[groups.length - 1]
  const lower = hasMore && last ? at.get(last.rootId) : undefined
  const events = await prisma.quoteGridEvent.findMany({
    where: {
      ...(query.profileId != null ? { userProfileId: query.profileId } : {}),
      updatedAt: {
        ...(upper != null ? { lt: new Date(upper) } : {}),
        ...(lower != null ? { gte: new Date(lower) } : {}),
      },
    },
    orderBy: { updatedAt: 'desc' },
    take: 40,
  }).catch(() => [])
  if (!events.length) return []
  const previewOf = (event: (typeof events)[number]) => {
    const newTop = event.topQuoteId != null && event.topQuoteId !== event.startTopId
    return { newTop, previewId: newTop ? event.topQuoteId! : event.quoteIds[0] }
  }
  const previews = await hydrateGroups(
    events.flatMap(event => {
      const { previewId } = previewOf(event)
      return previewId ? [{ rootId: previewId, replyIds: [] }] : []
    }),
  )
  const byId = new Map(previews.map(group => [group.root.id, group.root]))
  return events.flatMap(event => {
    const { newTop, previewId } = previewOf(event)
    const root = previewId ? byId.get(previewId) : null
    if (!root || root.visibility !== 'public' || root.userProfileId !== event.userProfileId) return []
    const move: OldeGridMove = {
      id: event.id,
      desk: event.desk,
      at: event.updatedAt.toISOString(),
      newTop,
      count: event.quoteIds.length,
    }
    return [{ root, replies: [] as typeof root[], cardId: `move:${event.id}`, desk: event.desk, move }]
  })
}

export async function loadOldeFeedPage(query: OldeFeedQuery, userId: string | null) {
  const catalog = await loadOldeFeedCatalog()
  const index = oldeFeedIndex(oldeFeedScopeRows(catalog, query))
  const selected = selectOldeFeedGroups(catalog, query)
  const filed = await hydrateGroups(selected.groups)
  const moves = latestShowsMoves(query)
    ? await loadOldeGridMoves(catalog, query, selected.groups, selected.hasMore)
    : []
  const groups: (Awaited<ReturnType<typeof hydrateGroups>>[number] & {
    cardId?: string
    desk?: string
    move?: OldeGridMove
  })[] = filed.slice()
  for (const event of moves) {
    const time = Date.parse(event.move.at)
    const slot = groups.findIndex(group => (
      (group.move ? Date.parse(group.move.at) : new Date(group.root.createdAt).getTime()) < time
    ))
    if (slot < 0) groups.push(event)
    else groups.splice(slot, 0, event)
  }
  const displayIds = [...new Set(
    groups.flatMap(group => [group.root, ...group.replies].map(quote => quote.repostOfId ?? quote.id)),
  )]
  const [liked, reposted] = await Promise.all([
    viewerLikedQuoteIds(userId, displayIds),
    viewerRepostedQuoteIds(userId, displayIds),
  ])
  return {
    groups,
    hasMore: selected.hasMore,
    query,
    kindCounts: index.kindCounts,
    kindUpdated: index.kindUpdated,
    sources: index.sources,
    newestId: index.newestId,
    total: index.total,
    likedIds: [...liked],
    repostedIds: [...reposted],
    signature: oldeFeedSignature(query),
  }
}
