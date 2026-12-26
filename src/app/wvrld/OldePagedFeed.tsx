'use client'

import { useEffect, useRef, useState } from 'react'
import {
  oldeAvatarCropStyle,
  oldeAvatarSrc,
  oldeProfileHandle,
  oldeWhen,
} from '@/lib/oldeTechShared'
import {
  isOldePageDesk,
  oldePictureSourceUrl,
  oldeQuoteOutboundUrl,
  oldeQuotePictures,
} from '@/lib/oldeLinks'
import {
  deriveOldeFeedQuery,
  oldeFeedSignature,
  type OldeFeedBasis,
  type OldeFeedQuery,
} from '@/lib/oldeFeedPage'
import {
  OLDE_DASHBOARD_EVENT,
  type OldeDashboardDetail,
} from '@/lib/oldeDashboardOrder'
import {
  OLDE_SEND_BACK_EVENT,
  OLDE_SEND_FRONT_EVENT,
  type OldeGridMove,
  type OldeSendBackDetail,
  type OldeSendFrontDetail,
} from '@/lib/oldeGridOrder'
import { useOldeDesk } from './oldeDeskLive'
import { useOldeView } from './oldeView'
import QuoteCard, { type QuoteWithRefs } from './QuoteCard'
import OldeFeedPager from './OldeFeedPager'
import OldeImageGrid, { type OldeImageItem } from './OldeImageGrid'
import OldeRecordSwitch from './OldeRecordSwitch'
import { type OldeProfileBio } from './OldeProfileBioRow'
import { oldeLiveThreadFace } from './OldeLiveQuote'

type FeedGroup = {
  root: QuoteWithRefs
  replies: QuoteWithRefs[]
  cardId?: string | null
  desk?: string | null
  move?: OldeGridMove | null
}

/** Folder rearranging rides in Latest pages without counting toward the paging offset. */
const groupKey = (group: FeedGroup) => group.move ? `move:${group.move.id}` : String(group.root.id)
const filedCount = (groups: FeedGroup[]) => groups.filter(group => !group.move).length

type Viewer = {
  id: string | null
  admin: boolean
  canAct: boolean
  handle: string | null
  name: string | null
}

function paramsFor(query: OldeFeedQuery) {
  const params = new URLSearchParams()
  params.set('scope', query.scope)
  if (query.profileId != null) params.set('profileId', String(query.profileId))
  params.set('view', query.view)
  params.set('mix', query.mix ? '1' : '0')
  params.set('mode', query.mode)
  params.set('desk', query.desk)
  if (query.kind.length) params.set('kind', query.kind.join(','))
  if (query.src.length) params.set('src', query.src.join(','))
  if (query.member.length) params.set('member', query.member.join(','))
  if (query.era.length) params.set('era', query.era.join(','))
  if (query.tab) params.set('tab', query.tab)
  if (query.threadSrc) params.set('threadSrc', query.threadSrc)
  if (query.threadMember) params.set('threadMember', query.threadMember)
  params.set('sort', query.sort)
  params.set('pageSize', String(query.pageSize))
  params.set('offset', String(query.offset))
  params.set('seed', String(query.seed))
  return params
}

function imageItems(groups: FeedGroup[], viewer: Viewer): OldeImageItem[] {
  const items: OldeImageItem[] = []
  const seen = new Set<number>()
  for (const group of groups) {
    for (const quote of [group.root, ...group.replies]) {
      const display = quote.repostOf ?? quote
      const pictures = oldeQuotePictures(display)
      if (!pictures.length || seen.has(display.id)) continue
      seen.add(display.id)
      const profile = display.userProfile
      items.push({
        id: display.id,
        imageUrl: pictures[0],
        imageUrls: pictures,
        alt: display.author?.name || display.text || 'Picture entry',
        avatarSrc: oldeAvatarSrc(profile),
        avatarStyle: oldeAvatarCropStyle(profile),
        handle: oldeProfileHandle(profile),
        name: profile.title ?? null,
        when: oldeWhen(new Date(display.createdAt)),
        canEdit: Boolean(viewer.canAct && viewer.id && (display.userId === viewer.id || viewer.admin)),
        sourceHref: oldePictureSourceUrl(display, pictures[0]) ?? oldeQuoteOutboundUrl(display),
      })
    }
  }
  return items
}

export default function OldePagedFeed({
  basis,
  groups: initialGroups,
  hasMore: initialHasMore,
  likedIds: initialLiked,
  repostedIds: initialReposted,
  total,
  viewer,
  galleryOnly,
  blank,
  filtered,
  profileBio,
  folderLeads = null,
  dashboardOrder = [],
  dashboardSkipped = [],
  dashboardListedIds = [],
  canArrange = false,
}: {
  basis: OldeFeedBasis
  groups: FeedGroup[]
  hasMore: boolean
  likedIds: number[]
  repostedIds: number[]
  total: number
  viewer: Viewer
  galleryOnly: boolean
  blank: string
  filtered: string
  profileBio?: OldeProfileBio | null
  folderLeads?: {
    groups: FeedGroup[]
    likedIds: number[]
    repostedIds: number[]
  } | null
  /** Owner's saved card order. Empty means bio plates, then one card per folder. */
  dashboardOrder?: string[]
  /** Cards the owner took off the dashboard. A new folder is not in this list. */
  dashboardSkipped?: string[]
  /** Posts currently on the dashboard, so a folder menu can hide or pin them. */
  dashboardListedIds?: number[]
  canArrange?: boolean
}) {
  const { view: liveView } = useOldeView(basis.view)
  const desk = useOldeDesk()
  const dashKey = `${profileBio?.handle ?? ''}|${dashboardOrder.join('\u0001')}|${dashboardSkipped.join('\u0001')}|${dashboardListedIds.join(',')}`
  const [dash, setDash] = useState({
    key: dashKey,
    order: dashboardOrder,
    skipped: dashboardSkipped,
    listed: dashboardListedIds,
  })
  const ackRef = useRef(dashboardOrder)
  const saveAbort = useRef<AbortController | null>(null)
  if (dash.key !== dashKey) {
    ackRef.current = dashboardOrder
    setDash({
      key: dashKey,
      order: dashboardOrder,
      skipped: dashboardSkipped,
      listed: dashboardListedIds,
    })
  }
  const liveDash = dash.key === dashKey
    ? dash
    : { key: dashKey, order: dashboardOrder, skipped: dashboardSkipped, listed: dashboardListedIds }
  const dashOrder = liveDash.order
  const dashSkipped = liveDash.skipped
  const dashListed = new Set(liveDash.listed)
  const saveDashboardOrder = (order: string[]) => {
    const handle = profileBio?.handle
    if (!handle || !canArrange) return
    if (order.join('|') === ackRef.current.join('|')) return
    saveAbort.current?.abort()
    const controller = new AbortController()
    saveAbort.current = controller
    void fetch(`/api/things/${encodeURIComponent(handle)}/dashboard`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ order }),
      signal: controller.signal,
    }).then(response => {
      if (controller.signal.aborted) return
      if (!response.ok) throw new Error('save')
      ackRef.current = order
    }).catch(() => {
      if (controller.signal.aborted) return
      setDash(current => (
        current.key === dashKey ? { ...current, order: ackRef.current } : current
      ))
    })
  }
  const seedQuery = deriveOldeFeedQuery(basis, {
    view: basis.view,
    feed: basis.feed,
    source: basis.source,
    member: basis.member,
  })
  const liveQuery = deriveOldeFeedQuery(basis, {
    view: liveView,
    feed: desk.feed,
    source: desk.source,
    member: desk.member,
  })
  const seedKey = oldeFeedSignature(seedQuery)
  const liveKey = oldeFeedSignature(liveQuery)
  const token = `${seedKey}:${initialGroups[0]?.root.id ?? 0}:${initialGroups.length}:${initialHasMore ? 1 : 0}`
  const [page, setPage] = useState({
    token,
    groups: initialGroups,
    hasMore: initialHasMore,
    offset: filedCount(initialGroups),
    liked: initialLiked,
    reposted: initialReposted,
  })
  const [loading, setLoading] = useState(false)
  const generation = useRef(0)

  if (page.token !== token) {
    generation.current += 1
    setPage({
      token,
      groups: initialGroups,
      hasMore: initialHasMore,
      offset: filedCount(initialGroups),
      liked: initialLiked,
      reposted: initialReposted,
    })
  }

  const load = (query: OldeFeedQuery, replace: boolean) => {
    const tokenNow = ++generation.current
    setLoading(true)
    const url = `/api/quotes/page?${paramsFor(query)}`
    fetch(url)
      .then(async response => {
        if (!response.ok) throw new Error('page')
        return response.json() as Promise<{
          groups?: FeedGroup[]
          hasMore?: boolean
          likedIds?: number[]
          repostedIds?: number[]
        }>
      })
      .then(data => {
        if (generation.current !== tokenNow) return
        const nextGroups = Array.isArray(data.groups) ? data.groups : []
        const liked = Array.isArray(data.likedIds) ? data.likedIds : []
        const reposted = Array.isArray(data.repostedIds) ? data.repostedIds : []
        setPage(current => {
          if (replace) {
            return {
              ...current,
              groups: nextGroups,
              hasMore: Boolean(data.hasMore),
              offset: query.offset + filedCount(nextGroups),
              liked,
              reposted,
            }
          }
          const seen = new Set(current.groups.map(groupKey))
          const added = nextGroups.filter(group => !seen.has(groupKey(group)))
          return {
            ...current,
            groups: [...current.groups, ...added],
            hasMore: Boolean(data.hasMore),
            offset: query.offset + filedCount(nextGroups),
            liked: [...new Set([...current.liked, ...liked])],
            reposted: [...new Set([...current.reposted, ...reposted])],
          }
        })
      })
      .catch(() => {
        if (generation.current !== tokenNow) return
      })
      .finally(() => {
        if (generation.current === tokenNow) setLoading(false)
      })
  }

  useEffect(() => {
    if (liveKey === seedKey) return
    const query = { ...liveQuery, offset: 0 }
    load(query, true)
    return () => {
      generation.current += 1
    }
    // liveQuery is derived from liveKey's inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveKey, seedKey])

  useEffect(() => {
    const onMove = (edge: 'front' | 'back') => (event: Event) => {
      const id = (event as CustomEvent<OldeSendBackDetail | OldeSendFrontDetail>).detail?.id
      if (typeof id !== 'number') return
      if (liveQuery.mix || liveQuery.sort === 'random' || !isOldePageDesk(liveQuery.desk)) return
      setPage(current => {
        const index = current.groups.findIndex(group => !group.move && group.root.id === id)
        if (index < 0) return current
        if (edge === 'front' && index === 0) return current
        if (edge === 'back' && index === current.groups.length - 1) return current
        const next = current.groups.slice()
        const [row] = next.splice(index, 1)
        if (edge === 'front') next.unshift(row)
        else next.push(row)
        return { ...current, groups: next }
      })
    }
    const onFront = onMove('front')
    const onBack = onMove('back')
    window.addEventListener(OLDE_SEND_FRONT_EVENT, onFront)
    window.addEventListener(OLDE_SEND_BACK_EVENT, onBack)
    return () => {
      window.removeEventListener(OLDE_SEND_FRONT_EVENT, onFront)
      window.removeEventListener(OLDE_SEND_BACK_EVENT, onBack)
    }
    // liveQuery is derived from liveKey's inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveKey])

  useEffect(() => {
    if (!profileBio?.handle) return
    const onDash = (event: Event) => {
      const detail = (event as CustomEvent<OldeDashboardDetail>).detail
      if (!detail || !Array.isArray(detail.order)) return
      ackRef.current = detail.order
      setDash(current => (
        current.key === dashKey
          ? {
              ...current,
              order: detail.order,
              skipped: Array.isArray(detail.skipped) ? detail.skipped : current.skipped,
              listed: Array.isArray(detail.listedIds) ? detail.listedIds : current.listed,
            }
          : current
      ))
    }
    window.addEventListener(OLDE_DASHBOARD_EVENT, onDash)
    return () => window.removeEventListener(OLDE_DASHBOARD_EVENT, onDash)
  }, [dashKey, profileBio?.handle])

  const shown = page.token === token ? page : {
    token,
    groups: initialGroups,
    hasMore: initialHasMore,
    offset: filedCount(initialGroups),
    liked: initialLiked,
    reposted: initialReposted,
  }
  const liked = new Set(shown.liked)
  const reposted = new Set(shown.reposted)

  const card = (quote: QuoteWithRefs, inThread = false, move: OldeGridMove | null = null) => {
    const displayId = quote.repostOfId ?? quote.id
    return (
      <QuoteCard
        key={quote.id}
        quote={quote}
        activityMove={move}
        likedByViewer={liked.has(displayId)}
        repostedByViewer={reposted.has(displayId)}
        canDelete={Boolean(viewer.canAct && viewer.id && (quote.userId === viewer.id || viewer.admin))}
        viewerCanAct={viewer.canAct}
        inThread={inThread}
        viewerHandle={viewer.handle}
        viewerName={viewer.name}
        profileDesk={null}
      />
    )
  }

  const more = () => {
    if (loading || !shown.hasMore) return
    const query = liveKey === seedKey ? seedQuery : liveQuery
    load({ ...query, offset: shown.offset }, false)
  }

  const empty = shown.groups.length === 0 && !loading ? (
    <p className="olde-empty">{total === 0 ? blank : filtered}</p>
  ) : null

  return (
    <OldeRecordSwitch
      galleryOnly={galleryOnly}
      images={
        <div className="olde-image-feed">
          <OldeImageGrid
            view={basis.view}
            items={imageItems(shown.groups, viewer)}
            hasMore={shown.hasMore}
            loading={loading}
            onMore={more}
          />
        </div>
      }
      feed={
        <div className="olde-feed">
          <OldeFeedPager
            view={basis.view}
            mix={basis.mix}
            pageSize={liveQuery.pageSize}
            remote={{ hasMore: shown.hasMore, loading, onMore: more }}
            empty={empty}
            arrange={canArrange}
          >
            {shown.groups.map(group => (
              <div
                key={groupKey(group)}
                data-arrange-id={group.move ? undefined : `quote:${group.root.id}`}
                className="olde-thread"
                {...oldeLiveThreadFace(group.root)}
              >
                {card(group.root, false, group.move ?? null)}
                {group.replies.length > 0 && (
                  <div className="olde-thread-replies">
                    {group.replies.map(reply => card(reply, true))}
                  </div>
                )}
              </div>
            ))}
          </OldeFeedPager>
        </div>
      }
    />
  )
}
