import {
  isOldePageDesk,
  oldeCollapseAmazonProducts,
  OLDE_DOCK_KIND_ORDER,
  oldeKind,
  oldeMosaicQueryKinds,
  oldePageDesk,
  oldeQuoteHasMosaicText,
  oldeQuoteIsMosaicVisual,
  oldeQuoteIsVisual,
  oldeQuoteSocialSource,
  oldeQuoteSourceCredit,
  oldeXUserAttrs,
  type OldeKind,
  type OldePageDesk,
} from '@/lib/oldeLinks'
import {
  OLDE_DASHBOARD_ROW_CAP,
  oldeDashboardRowPosts,
  quoteIdFromCard,
} from '@/lib/oldeDashboardOrder'
import { oldeGridSortMs, parseOldeGridAt } from '@/lib/oldeGridOrder'
import {
  isOldeAiHandle,
  oldeEra,
  oldeProfileHandle,
  oldeRowMatches,
  oldeThreadGroups,
  type OldeFilterState,
  type OldePageView,
  type OldeTabId,
} from '@/lib/oldeTechShared'

/** Public posts the index will file. Older than this stays off the paged feeds. */
export const OLDE_FEED_CATALOG_TAKE = 10000

export type OldeFeedScope = 'home' | 'profile' | 'latest'

/** One public post, reduced to the fields a desk filter needs. */
export type OldeCatalogRow = {
  id: number
  replyToId: number | null
  profileId: number
  ai: boolean
  kind: string
  src: string | null
  member: string
  era: string | null
  /** oldeQuoteIsVisual — the mixed Latest wall. */
  visual: boolean
  /** oldeQuoteIsMosaicVisual — a single folder on the front page or a profile. */
  mosaicVisual: boolean
  text: boolean
  xHandle: string | null
  social: { slug: string; name: string; face: string } | null
  /** createdAt as ms — Latest / All stay on this. */
  at: number
  /** Per-desk stamps; a missing desk falls back to `at`. */
  gridAt: Record<string, number>
}

export type OldeCatalogDisplay = {
  id: number
  text?: string | null
  imageUrl?: string | null
  links?: unknown
  kind?: string | null
  citation?: string | null
  replyToId?: number | null
  author?: { name?: string | null; slug?: string | null; imageUrl?: string | null } | null
  work?: { id: number; year?: number | null } | null
}

export type OldeCatalogQuote = OldeCatalogDisplay & {
  userId: string
  userProfileId: number
  createdAt: Date | string
  gridAt?: unknown
  userProfile: { username: string; slug?: string | null }
  repostOf?: OldeCatalogDisplay | null
}

export type OldeFeedBasis = {
  scope: OldeFeedScope
  profileId: number | null
  /** View the server rendered. The live toggle can differ. */
  view: OldePageView
  mix: boolean
  /** Desk the server rendered, from the address. */
  feed: string
  source: string | null
  member: string | null
  urlKind: string[]
  urlSrc: string[]
  urlMember: string[]
  urlEra: string[]
  tab: OldeTabId | null
  sort: 'recent' | 'random'
  seed: number
}

export type OldeFeedQuery = {
  scope: OldeFeedScope
  profileId: number | null
  view: OldePageView
  mix: boolean
  mode: 'rows' | 'threads'
  desk: string
  kind: string[]
  src: string[]
  member: string[]
  era: string[]
  tab: OldeTabId | null
  threadSrc: string | null
  threadMember: string | null
  sort: 'recent' | 'random'
  pageSize: number
  offset: number
  seed: number
}

export type OldeFeedGroupRef = {
  rootId: number
  replyIds: number[]
}

const LATEST_PAGE = 80
const FEED_PAGE = 16
const GRID_PAGE = 48

function pageSizeFor(view: OldePageView) {
  return view === 'feed' ? FEED_PAGE : GRID_PAGE
}

function mixLive(basis: Pick<OldeFeedBasis, 'scope' | 'mix'>, view: OldePageView, feed: string) {
  if (basis.scope === 'latest') return feed === 'all'
  if (basis.mix) return true
  return basis.scope === 'home' && view === 'mosaic' && feed === 'all'
}

/** Which page of which desk this view is asking for. */
export function deriveOldeFeedQuery(
  basis: OldeFeedBasis,
  live: { view: OldePageView; feed: string; source: string | null; member: string | null; offset?: number },
): OldeFeedQuery {
  const view = live.view
  const feed = live.feed || 'tweets'
  const mixed = mixLive(basis, view, feed)
  const threads = basis.scope === 'latest'
    || (basis.scope === 'home' && view === 'mosaic')
    || (basis.scope === 'profile' && mixed)
  const desk = mixed || feed === 'all' ? 'all' : feed
  const pageSize = basis.scope === 'latest' || mixed ? LATEST_PAGE : pageSizeFor(view)
  const shared = {
    scope: basis.scope,
    profileId: basis.profileId,
    view,
    mix: mixed,
    desk,
    era: basis.urlEra,
    tab: basis.tab,
    sort: basis.sort,
    pageSize,
    offset: live.offset ?? 0,
    seed: basis.seed,
  }
  if (threads) {
    return {
      ...shared,
      mode: 'threads',
      kind: [],
      src: [],
      member: [],
      threadSrc: live.source,
      threadMember: live.member,
    }
  }
  const kind = view === 'mosaic' && !mixed ? oldeMosaicQueryKinds(basis.urlKind) : basis.urlKind
  return {
    ...shared,
    mode: 'rows',
    kind,
    src: basis.urlSrc,
    member: basis.urlMember,
    threadSrc: null,
    threadMember: null,
  }
}

/** Fields that decide which posts are on the page. Offset is not one of them. */
export function oldeFeedSignature(query: OldeFeedQuery) {
  return JSON.stringify({
    scope: query.scope,
    profileId: query.profileId,
    mix: query.mix,
    mode: query.mode,
    desk: query.desk,
    kind: query.kind,
    src: query.src,
    member: query.member,
    era: query.era,
    tab: query.tab,
    threadSrc: query.threadSrc,
    threadMember: query.threadMember,
    sort: query.sort,
    pageSize: query.pageSize,
    seed: query.seed,
  })
}

export function oldeFeedBasisFromUrl(input: {
  scope: OldeFeedScope
  profileId?: number | null
  view: OldePageView
  mix?: boolean
  kind?: string[]
  src?: string[]
  member?: string[]
  era?: string[]
  tab?: OldeTabId | null
  sort?: 'recent' | 'random'
  seed?: number
}): OldeFeedBasis {
  const kind = input.kind ?? []
  const mix = Boolean(input.mix) || input.scope === 'latest'
  const feed = input.scope === 'latest' || mix ? 'all' : oldePageDesk(kind)
  return {
    scope: input.scope,
    profileId: input.profileId ?? null,
    view: input.view,
    mix,
    feed,
    source: input.src?.[0] ?? null,
    member: input.member?.[0] ?? null,
    urlKind: kind,
    urlSrc: input.src ?? [],
    urlMember: input.member ?? [],
    urlEra: input.era ?? [],
    tab: input.tab ?? null,
    sort: input.sort ?? 'recent',
    seed: input.seed ?? 0,
  }
}

function displayOf(quote: OldeCatalogQuote): OldeCatalogDisplay {
  return quote.repostOf ?? quote
}

export function buildOldeCatalog(quotes: OldeCatalogQuote[]): OldeCatalogRow[] {
  const collapsed = oldeCollapseAmazonProducts(quotes)
  return collapsed.map(quote => {
    const display = displayOf(quote)
    const social = oldeQuoteSocialSource(display)
    const handle = oldeProfileHandle(quote.userProfile)
    return {
      id: quote.id,
      replyToId: quote.replyToId ?? null,
      profileId: quote.userProfileId,
      ai: isOldeAiHandle(handle),
      kind: oldeKind(display),
      src: oldeQuoteSourceCredit(display)?.slug ?? null,
      member: handle,
      era: oldeEra(display.work?.year),
      visual: oldeQuoteIsVisual(display),
      mosaicVisual: oldeQuoteIsMosaicVisual(display),
      text: oldeQuoteHasMosaicText(display),
      xHandle: oldeXUserAttrs(display)['data-olde-x-handle'] ?? null,
      social: social
        ? { slug: social.slug, name: social.name, face: social.face }
        : null,
      at: new Date(quote.createdAt).getTime(),
      gridAt: parseOldeGridAt(quote.gridAt),
    }
  })
}

export function oldeFeedScopeRows(rows: OldeCatalogRow[], query: Pick<OldeFeedQuery, 'scope' | 'profileId'>) {
  return rows.filter(row => {
    if ((query.scope === 'home' || query.scope === 'latest') && row.ai) return false
    if (query.scope === 'profile' && row.profileId !== query.profileId) return false
    return true
  })
}

export function oldeFeedIndex(rows: OldeCatalogRow[]) {
  const kindCounts: Partial<Record<OldeKind, number>> = {}
  const kindUpdated: Partial<Record<OldeKind, number>> = {}
  const srcCounts = new Map<string, { name: string; face: string; count: number }>()
  let newestId = 0
  for (const row of rows) {
    if (row.id > newestId) newestId = row.id
    const kind = row.kind as OldeKind
    kindCounts[kind] = (kindCounts[kind] ?? 0) + 1
    const desk = oldeProfileQuoteDesk(row)
    if (desk && row.at > (kindUpdated[desk] ?? 0)) kindUpdated[desk] = row.at
    if (!row.social) continue
    const bucket = srcCounts.get(row.social.slug)
    if (bucket) {
      bucket.count += 1
      if (!bucket.face && row.social.face) bucket.face = row.social.face
    } else {
      srcCounts.set(row.social.slug, {
        name: row.social.name,
        face: row.social.face,
        count: 1,
      })
    }
  }
  const sources = [...srcCounts.entries()]
    .map(([slug, entry]) => ({ value: slug, label: entry.name, count: entry.count, face: entry.face }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  return { kindCounts, kindUpdated, sources, newestId, total: rows.length }
}

function filterRow(row: OldeCatalogRow) {
  return { kind: row.kind, src: row.src, member: row.member, era: row.era }
}

function mixedMatch(row: OldeCatalogRow) {
  if (row.kind === 'chat' || row.kind === 'wikipedia' || row.kind === 'websites' || row.kind === 'pdf' || row.kind === 'radio') {
    return true
  }
  if (row.kind === 'amazon' || row.kind === 'words') return row.text
  return row.visual
}

/** The folder a post would sit in on a profile. Words share the Amazon desk. */
export function oldeProfileQuoteDesk(row: OldeCatalogRow): OldePageDesk | null {
  for (const desk of OLDE_DOCK_KIND_ORDER) {
    if (!isOldePageDesk(desk)) continue
    if (folderMatch(row, desk)) return desk
  }
  return null
}

function folderMatch(row: OldeCatalogRow, desk: string) {
  if (
    desk === 'chat' || desk === 'images' || desk === 'pdf' || desk === 'gif'
    || desk === 'xusers' || desk === 'tumblr' || desk === 'wikipedia'
    || desk === 'websites' || desk === 'radio'
  ) {
    return row.kind === desk
  }
  if (desk === 'amazon') {
    if (row.kind !== 'amazon' && row.kind !== 'words') return false
    return row.text
  }
  if (!row.mosaicVisual) return false
  return row.kind === desk
}

function threadMatch(row: OldeCatalogRow, query: OldeFeedQuery) {
  if (query.mix || query.desk === 'all') return mixedMatch(row)
  return folderMatch(row, query.desk)
}

function dedupeXUsers<T extends { root: OldeCatalogRow }>(groups: T[]) {
  const seen = new Set<string>()
  return groups.filter(group => {
    if (group.root.kind !== 'xusers') return true
    const handle = (group.root.xHandle || '').toLowerCase()
    if (!handle || seen.has(handle)) return false
    seen.add(handle)
    return true
  })
}

function seededShuffle<T>(items: T[], seed: number) {
  let state = seed >>> 0 || 1
  const next = items.slice()
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const swap = next[i]
    next[i] = next[j]
    next[j] = swap
  }
  return next
}

/** Profile folders use the owner's bespoke order. Latest / All stay chronological. */
export function oldeFeedUsesGridOrder(query: Pick<OldeFeedQuery, 'scope' | 'mix' | 'desk' | 'sort'>) {
  return (
    query.scope === 'profile'
    && !query.mix
    && query.sort !== 'random'
    && query.desk !== 'all'
    && isOldePageDesk(query.desk)
  )
}

/**
 * Newest root in each folder, in dock order. Replies stay on their thread,
 * so a lead is always a card the folder would show on its own.
 * `desk` is the folder the card stands for, which stays put when a newer
 * post takes over that lead.
 */
export function selectOldeProfileFolderLeads(
  rows: OldeCatalogRow[],
  profileId: number,
  hidden: readonly string[] = [],
  skipQuoteIds: readonly number[] = [],
): { id: number; desk: OldePageDesk }[] {
  const hiddenSet = new Set(hidden)
  const skip = new Set(skipQuoteIds)
  const scoped = oldeFeedScopeRows(rows, { scope: 'profile', profileId })
    .filter(row => row.replyToId == null)
    .slice()
    .sort((a, b) => b.at - a.at || b.id - a.id)
  const newest = new Map<string, number>()
  for (const row of scoped) {
    if (skip.has(row.id)) continue
    for (const desk of OLDE_DOCK_KIND_ORDER) {
      if (hiddenSet.has(desk) || newest.has(desk)) continue
      if (!folderMatch(row, desk)) continue
      newest.set(desk, row.id)
      break
    }
  }
  return OLDE_DOCK_KIND_ORDER.flatMap(desk => {
    if (!isOldePageDesk(desk)) return []
    const id = newest.get(desk)
    return id == null ? [] : [{ id, desk }]
  })
}

/**
 * Newest roots in each folder, up to `limit`, in dock order. A dashboard
 * row is this list: one line of the folder, not a single stand-in card.
 */
export function selectOldeProfileDeskRows(
  rows: OldeCatalogRow[],
  profileId: number,
  hidden: readonly string[] = [],
  skipQuoteIds: readonly number[] = [],
  limit = 4,
): { desk: OldePageDesk; ids: number[] }[] {
  const hiddenSet = new Set(hidden)
  const skip = new Set(skipQuoteIds)
  const cap = Math.max(1, limit)
  const scoped = oldeFeedScopeRows(rows, { scope: 'profile', profileId })
    .filter(row => row.replyToId == null)
    .slice()
    .sort((a, b) => b.at - a.at || b.id - a.id)
  const buckets = new Map<string, number[]>()
  for (const row of scoped) {
    if (skip.has(row.id)) continue
    for (const desk of OLDE_DOCK_KIND_ORDER) {
      if (!isOldePageDesk(desk) || hiddenSet.has(desk)) continue
      const bucket = buckets.get(desk)
      if (bucket && bucket.length >= cap) continue
      if (!folderMatch(row, desk)) continue
      if (bucket) bucket.push(row.id)
      else buckets.set(desk, [row.id])
      break
    }
  }
  return OLDE_DOCK_KIND_ORDER.flatMap(desk => {
    if (!isOldePageDesk(desk)) return []
    const ids = buckets.get(desk)
    return ids?.length ? [{ desk, ids }] : []
  })
}

/** Rows actually on the dashboard: saved pins included, hidden folders gone. */
export function oldeProfileDashboardRows(
  rows: OldeCatalogRow[],
  profileId: number,
  hiddenFolders: readonly string[] = [],
  state: { order: readonly string[]; skipped: readonly string[]; hidden: readonly number[] } = {
    order: [],
    skipped: [],
    hidden: [],
  },
) {
  const desks = selectOldeProfileDeskRows(
    rows,
    profileId,
    hiddenFolders,
    state.hidden,
    OLDE_DASHBOARD_ROW_CAP,
  )
  const hidden = new Set(state.hidden)
  const owned = new Map(
    oldeFeedScopeRows(rows, { scope: 'profile', profileId })
      .filter(row => row.replyToId == null)
      .map(row => [row.id, row]),
  )
  for (const card of state.order) {
    const quoteId = quoteIdFromCard(card)
    if (quoteId == null || hidden.has(quoteId)) continue
    const row = owned.get(quoteId)
    if (!row) continue
    const desk = oldeProfileQuoteDesk(row)
    if (!desk || hiddenFolders.includes(desk)) continue
    const bucket = desks.find(item => item.desk === desk)
    if (bucket) {
      if (!bucket.ids.includes(quoteId)) bucket.ids.unshift(quoteId)
    } else {
      desks.push({ desk, ids: [quoteId] })
    }
  }
  return oldeDashboardRowPosts(desks, state)
}

export function selectOldeProfileFolderLeadIds(
  rows: OldeCatalogRow[],
  profileId: number,
  hidden: readonly string[] = [],
  skipQuoteIds: readonly number[] = [],
): number[] {
  return selectOldeProfileFolderLeads(rows, profileId, hidden, skipQuoteIds).map(lead => lead.id)
}

/** The threads for one page, in feed order, plus whether another page exists. */
export function selectOldeFeedGroups(rows: OldeCatalogRow[], query: OldeFeedQuery) {
  const scoped = oldeFeedScopeRows(rows, query)
  const state: OldeFilterState = {
    tab: query.tab ?? undefined,
    kind: query.kind,
    src: query.src,
    member: query.member,
    era: query.era,
  }
  const eraState: OldeFilterState = { tab: query.tab ?? undefined, era: query.era }
  const pool = scoped.filter(row => oldeRowMatches(
    filterRow(row),
    query.mode === 'threads' ? eraState : state,
  ))
  let groups = oldeThreadGroups(pool)
  if (query.mode === 'threads') {
    groups = groups.filter(group => threadMatch(group.root, query))
    if (query.threadSrc) groups = groups.filter(group => group.root.src === query.threadSrc)
    if (query.threadMember) groups = groups.filter(group => group.root.member === query.threadMember)
  } else if (query.view === 'mosaic') {
    groups = groups.filter(group => folderMatch(group.root, query.desk))
  }
  if (query.desk === 'xusers' || (query.kind.length === 1 && query.kind[0] === 'xusers')) {
    groups = dedupeXUsers(groups)
  }
  if (oldeFeedUsesGridOrder(query)) {
    groups.sort((a, b) => {
      const delta = oldeGridSortMs(b.root, query.desk) - oldeGridSortMs(a.root, query.desk)
      return delta || b.root.id - a.root.id
    })
  }
  if (query.sort === 'random') groups = seededShuffle(groups, query.seed)
  const pageSize = Math.min(80, Math.max(1, query.pageSize))
  const offset = Math.max(0, query.offset)
  const slice = groups.slice(offset, offset + pageSize)
  return {
    groups: slice.map(group => ({
      rootId: group.root.id,
      replyIds: group.replies.map(reply => reply.id),
    })),
    hasMore: offset + pageSize < groups.length,
    pageSize,
    offset,
  }
}
