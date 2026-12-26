'use client'

import { Children, isValidElement, useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { oldePackColumnMajor, type OldePageView } from '@/lib/oldeTechShared'
import { oldeActiveMosaicKind, isOldePageDesk, oldeMosaicKindMatches, type OldePageDesk } from '@/lib/oldeLinks'
import {
  OLDE_SEND_BACK_EVENT,
  OLDE_SEND_FRONT_EVENT,
  type OldeSendBackDetail,
  type OldeSendFrontDetail,
} from '@/lib/oldeGridOrder'
import { useOldeView } from './oldeView'
import { useOldeDesk } from './oldeDeskLive'
import OldeWallPack from './OldeWallPack'
import { OldeLiveThread, oldeLiveThreadFace, useOldeLiveQuotes } from './OldeLiveQuote'

/** First screen of the single-column feed. */
export const OLDE_FEED_PAGE = 16
/** Grid has several columns to fill; the record already has up to 200. */
export const OLDE_GRID_PAGE = 48

export function oldePageSize(view: OldePageView = 'mosaic') {
  return view === 'feed' ? OLDE_FEED_PAGE : OLDE_GRID_PAGE
}

type OldeFaceAttrs = {
  'data-olde-quote'?: string | number
  'data-olde-visual'?: string
  'data-olde-kind'?: string
  'data-olde-text'?: string
  'data-olde-src'?: string
  'data-olde-member'?: string
  'data-olde-x-handle'?: string
  'data-olde-x-name'?: string
  'data-olde-x-bio'?: string
  'data-olde-x-face'?: string
  'data-olde-x-place'?: string
  'data-olde-x-url'?: string
}

/** Server rows wear the mosaic attributes on the element itself. A live
 * row is an OldeLiveThread, so those attributes live on the quote until
 * the child renders — the filter has to read them from the quote. */
function faceOf(node: ReactNode): OldeFaceAttrs {
  if (!isValidElement(node)) return {}
  if (node.type === OldeLiveThread) {
    const quote = (node.props as { quote?: Parameters<typeof oldeLiveThreadFace>[0] }).quote
    return quote ? oldeLiveThreadFace(quote) : {}
  }
  return node.props as OldeFaceAttrs
}

function arrangeIdOf(item: ReactNode): string | null {
  if (!isValidElement(item)) return null
  const id = (item.props as { 'data-arrange-id'?: unknown })['data-arrange-id']
  if (typeof id === 'string' && id) return id
  if (item.key != null) return String(item.key)
  return null
}

function orderByArrange(items: ReactNode[], ids: string[] | null) {
  if (!ids?.length) return items
  const buckets = new Map<string, ReactNode[]>()
  for (const item of items) {
    const id = arrangeIdOf(item)
    if (!id) continue
    const bucket = buckets.get(id)
    if (bucket) bucket.push(item)
    else buckets.set(id, [item])
  }
  const next: ReactNode[] = []
  const used = new Set<ReactNode>()
  for (const id of ids) {
    const item = buckets.get(id)?.shift()
    if (!item || used.has(item)) continue
    used.add(item)
    next.push(item)
  }
  for (const item of items) {
    if (!used.has(item)) next.push(item)
  }
  return next
}

function feedQuoteId(node: ReactNode) {
  if (!isValidElement(node)) return null
  const fromProp = Number(faceOf(node)['data-olde-quote'])
  if (Number.isFinite(fromProp) && fromProp > 0) return fromProp
  const key = node.key != null ? String(node.key) : ''
  const match = key.match(/(\d+)\s*$/)
  return match ? Number(match[1]) : null
}

function sourceOf(node: ReactNode) {
  if (!isValidElement(node)) return ''
  return faceOf(node)['data-olde-src'] || ''
}

function matchesSource(node: ReactNode, source: string | null) {
  if (!source) return true
  return sourceOf(node) === source
}

function memberOf(node: ReactNode) {
  if (!isValidElement(node)) return ''
  return faceOf(node)['data-olde-member'] || ''
}

function matchesMember(node: ReactNode, member: string | null) {
  if (!member) return true
  return memberOf(node) === member
}

type OldeXPerson = {
  handle: string
  name: string
  bio: string
  face: string
  place: string
  url: string
}

function xPersonOf(node: ReactNode): OldeXPerson | null {
  if (!isValidElement(node)) return null
  const face = faceOf(node)
  if (face['data-olde-kind'] !== 'xusers') return null
  const handle = face['data-olde-x-handle']?.trim()
  if (!handle) return null
  return {
    handle,
    name: face['data-olde-x-name']?.trim() || handle,
    bio: face['data-olde-x-bio']?.trim() || '',
    face: face['data-olde-x-face']?.trim() || '',
    place: face['data-olde-x-place']?.trim() || '',
    url: face['data-olde-x-url']?.trim() || `https://x.com/${handle}`,
  }
}

function isMosaicUnit(node: ReactNode, kind: OldePageDesk) {
  if (!isValidElement(node)) return true
  const face = faceOf(node)
  const unitKind = face['data-olde-kind']
  if (kind === 'chat' || kind === 'images' || kind === 'pdf' || kind === 'gif' || kind === 'xusers' || kind === 'tumblr' || kind === 'wikipedia' || kind === 'websites' || kind === 'radio') {
    return unitKind === kind
  }
  if (kind === 'amazon') {
    if (!oldeMosaicKindMatches(unitKind, kind)) return false
    return face['data-olde-text'] !== '0'
  }
  if (face['data-olde-visual'] === '0') return false
  return oldeMosaicKindMatches(unitKind, kind)
}

/** /all mash: every desk, as long as the card has a face or a passage. */
function isMixedMosaicUnit(node: ReactNode) {
  if (!isValidElement(node)) return true
  const face = faceOf(node)
  const unitKind = face['data-olde-kind']
  if (unitKind === 'chat' || unitKind === 'wikipedia' || unitKind === 'websites' || unitKind === 'pdf' || unitKind === 'radio') return true
  if (unitKind === 'amazon' || unitKind === 'words') {
    return face['data-olde-text'] !== '0'
  }
  return face['data-olde-visual'] === '1'
}

function useOldeBoardColumns(enabled: boolean) {
  const [cols, setCols] = useState(1)

  useLayoutEffect(() => {
    if (!enabled) {
      setCols(1)
      return
    }
    const read = () => {
      const board = document.querySelector('.olde-board')
      const root = document.querySelector('.olde')
      if (!board) return
      const raw = root ? getComputedStyle(root).getPropertyValue('--olde-col') : ''
      const width = Number.parseFloat(raw) || 600
      setCols(Math.max(1, Math.floor(board.clientWidth / width)))
    }
    read()
    const board = document.querySelector('.olde-board')
    if (!board || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(board)
    return () => observer.disconnect()
  }, [enabled])

  return cols
}

/**
 * First page of a feed, then a More control. Clicking reveals the next
 * page of the same list. Grid asks for a much larger page so the board
 * doesn't end after a couple of short columns.
 */
export default function OldeFeedPager({
  children,
  view = 'mosaic',
  pack,
  pageSize: pageSizeProp,
  mix = false,
  lockView = false,
  desk,
  hideIds,
  empty,
  remote,
  arrange = false,
}: {
  children: ReactNode
  view?: OldePageView
  /** False when the parent is already in document / row-major order. */
  pack?: boolean
  pageSize?: number
  /** Shared square mash of every kind, newest from the top-left. */
  mix?: boolean
  /** Stay on `view` even when the site cookie is Feed. */
  lockView?: boolean
  /** Permalink grid: one folder, ignoring the front-page desk. */
  desk?: OldePageDesk
  /** Drop these posts (the one already featured above the grid). */
  hideIds?: number[]
  empty?: ReactNode
  /** More fetches the next page. Children are only the pages already loaded. */
  remote?: { hasMore: boolean; loading?: boolean; onMore: () => void }
  /** Owner drag on a profile folder. Card sizes stay on the wall's own ratios. */
  arrange?: boolean
}) {
  const router = useRouter()
  const { view: contextView } = useOldeView(view)
  const [dragIds, setDragIds] = useState<string[] | null>(null)
  const liveView = lockView ? view : contextView
  const liveDesk = useOldeDesk()
  const feed = desk ?? liveDesk.feed
  const source = desk ? null : liveDesk.source
  const member = desk ? null : liveDesk.member
  const mixLive = desk ? false : liveDesk.stack ? feed === 'all' : mix
  const hidden = new Set(hideIds ?? [])
  const pageSize = pageSizeProp ?? (mixLive ? 80 : oldePageSize(liveView))
  const [pages, setPages] = useState(1)
  const [gridMoves, setGridMoves] = useState<{ id: number; edge: 'front' | 'back' }[]>([])
  const shouldPack = pack ?? liveView === 'grid'
  const mosaic = mixLive || liveView === 'mosaic'
  const xUsers = feed === 'xusers'
  const tumblrs = feed === 'tumblr'
  // Profile folders live in the path (`/pieratt/spotify`). The browser never
  // sees the rewritten `?kind=music`, so the desk from that path is the
  // one that decides which cards stay. An empty query used to fall
  // through to X and hide every other folder.
  const mosaicKind: OldePageDesk = mixLive || feed === 'all' || feed === 'users' || !isOldePageDesk(feed)
    ? oldeActiveMosaicKind([])
    : feed
  const liveQuotes = useOldeLiveQuotes(xUsers ? 'xusers' : tumblrs ? 'tumblr' : mixLive ? 'all' : mosaicKind)
  const serverItems = Children.toArray(children)
  const serverIds = new Set(
    serverItems
      .map(item => feedQuoteId(item))
      .filter((id): id is number => id != null),
  )
  // The optimistic row only covers the gap before the server list has the
  // post. Once that row is in the tree, it wins — a live card must not
  // hide it, or a filed post looks like it never landed.
  const liveItems = liveQuotes
    .filter(quote => !serverIds.has(quote.id))
    .map(quote => (
      <OldeLiveThread key={`live-${quote.id}`} quote={quote} />
    ))
  const listed = [...liveItems, ...serverItems].filter(item => matchesSource(item, source) && matchesMember(item, member))
  const seenProfiles = new Set<string>()
  const pool = (mosaic
    ? listed.filter(item => (
      mixLive ? isMixedMosaicUnit(item) : isMosaicUnit(item, mosaicKind)
    ))
    : listed
  ).filter(item => {
    if (!xUsers) return true
    const person = xPersonOf(item)
    if (!person) return false
    const key = person.handle.toLowerCase()
    if (seenProfiles.has(key)) return false
    seenProfiles.add(key)
    return true
  })
  const ordered = pool
  const firstKey = isValidElement(pool[0]) ? String(pool[0].key) : ''
  const cols = useOldeBoardColumns(shouldPack)

  useEffect(() => {
    setPages(1)
  }, [firstKey, pageSize, mosaic, mosaicKind, mixLive, source, member])

  useEffect(() => {
    setGridMoves([])
    setDragIds(null)
  }, [pageSize, mosaic, mosaicKind, mixLive, source, member])

  useEffect(() => {
    const onMove = (edge: 'front' | 'back') => (event: Event) => {
      const id = (event as CustomEvent<OldeSendBackDetail | OldeSendFrontDetail>).detail?.id
      if (typeof id !== 'number') return
      setGridMoves(moves => [...moves.filter(move => move.id !== id), { id, edge }])
    }
    const onFront = onMove('front')
    const onBack = onMove('back')
    const onMenuMove = () => setDragIds(null)
    window.addEventListener(OLDE_SEND_FRONT_EVENT, onFront)
    window.addEventListener(OLDE_SEND_BACK_EVENT, onBack)
    window.addEventListener(OLDE_SEND_FRONT_EVENT, onMenuMove)
    window.addEventListener(OLDE_SEND_BACK_EVENT, onMenuMove)
    return () => {
      window.removeEventListener(OLDE_SEND_FRONT_EVENT, onFront)
      window.removeEventListener(OLDE_SEND_BACK_EVENT, onBack)
      window.removeEventListener(OLDE_SEND_FRONT_EVENT, onMenuMove)
      window.removeEventListener(OLDE_SEND_BACK_EVENT, onMenuMove)
    }
  }, [])

  const usesGridOrder = !mixLive && isOldePageDesk(mosaicKind)
  const liveIdSet = new Set(
    liveItems
      .map(item => feedQuoteId(item))
      .filter((id): id is number => id != null),
  )
  const ranked = (() => {
    const visible = ordered.filter(item => !hidden.has(feedQuoteId(item) ?? -1))
    if (!usesGridOrder || !gridMoves.length) return visible
    const liveShown = visible.filter(item => liveIdSet.has(feedQuoteId(item) ?? -1))
    const rest = visible.filter(item => !liveIdSet.has(feedQuoteId(item) ?? -1))
    const front = gridMoves.filter(move => move.edge === 'front').map(move => move.id)
    const back = gridMoves.filter(move => move.edge === 'back').map(move => move.id)
    const moved = new Set([...front, ...back])
    return [
      ...liveShown,
      ...front.slice().reverse().flatMap(id => rest.filter(item => feedQuoteId(item) === id)),
      ...rest.filter(item => !moved.has(feedQuoteId(item) ?? -1)),
      ...back.flatMap(id => rest.filter(item => feedQuoteId(item) === id)),
    ]
  })()
  const visible = remote ? ranked : ranked.slice(0, pages * pageSize)
  const packed = mosaic ? visible : shouldPack ? oldePackColumnMajor(visible, cols) : visible
  const shown = arrange && mosaic ? orderByArrange(packed, dragIds) : packed
  const saveGridOrder = (ids: string[]) => {
    const quoteIds = ids.flatMap(id => {
      const match = /^quote:(\d+)$/.exec(id)
      return match ? [Number(match[1])] : []
    })
    if (quoteIds.length < 2) return
    void fetch('/api/quotes/grid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: quoteIds }),
    }).then(response => {
      if (!response.ok) {
        setDragIds(null)
        return
      }
      router.refresh()
    }).catch(() => {
      setDragIds(null)
    })
  }
  const more = remote ? remote.hasMore : ranked.length > visible.length
  const rankedIds = ranked.map(item => arrangeIdOf(item) ?? '').join('|')

  useEffect(() => {
    if (!dragIds) return
    const live = rankedIds.split('|').filter(id => id.startsWith('quote:'))
    const saved = dragIds.filter(id => id.startsWith('quote:'))
    if (live.join('|') === saved.join('|')) setDragIds(null)
  }, [rankedIds, dragIds])

  if (!pool.length && !mosaic) {
    return empty ?? null
  }

  return (
    <>
      {mosaic && mixLive ? (
        <div className="olde-activity-list">
          {shown}
        </div>
      ) : mosaic ? (
        <OldeWallPack
          mode={
            mosaicKind === 'tumblr'
                ? 'tumblr'
                : mosaicKind === 'video'
                  ? 'video'
                  : mosaicKind === 'xusers'
                    ? 'profiles'
                    : mosaicKind === 'chat' || mosaicKind === 'wikipedia' || mosaicKind === 'radio'
                    ? 'plate'
                    : mosaicKind === 'amazon'
                    ? 'amazon'
                    : mosaicKind === 'pdf' || mosaicKind === 'websites'
                    ? 'text'
                    : mosaicKind === 'music'
                      ? 'music'
                      : mosaicKind === 'instagram'
                        ? 'instagram'
                        : 'images'
          }
          wide={false}
          gap={!mixLive && mosaicKind === 'instagram' ? 1 : undefined}
          arrange={arrange && usesGridOrder}
          onArrange={ids => setDragIds(ids)}
          onArrangeEnd={ids => {
            setDragIds(ids)
            saveGridOrder(ids)
          }}
        >
          {shown}
        </OldeWallPack>
      ) : (
        shown
      )}
      {more ? (
        <button
          type="button"
          className="olde-feed-more"
          aria-label="More posts"
          disabled={remote?.loading}
          onClick={() => (remote ? remote.onMore() : setPages(count => count + 1))}
        >
          More
        </button>
      ) : null}
    </>
  )
}
