'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import { oldeAspectByHandle, oldePrefixedHandle, type OldePageView } from '@/lib/oldeTechShared'
import { oldePostedPictureUrl } from '@/lib/cloudinary'
import { oldeFollowPeek, type OldePeekPlacement } from './oldePeek'
import { oldePageSize } from './OldeFeedPager'
import { useOldeView, useOldeAspectOwner } from './oldeView'
import OldePicRemove from './OldePicRemove'
import OldeImagePeek from './OldeImagePeek'
import OldeQueueChoice from './OldeQueueChoice'
import OldeFeatureRow, { oldePictureFrame } from './OldeFeatureRow'
import OldeWindow from './OldeWindow'
import { oldeLiveImageItems, useOldeLiveQuotes } from './OldeLiveQuote'
import { announceOldeFeedRemove } from './oldePendingPost'

export type OldeImageItem = {
  id: number
  imageUrl: string
  /** All pictures on the entry, lead first — so × can drop just this one. */
  imageUrls?: string[]
  alt: string
  /** Keeper credit for the floating-post peek. */
  avatarSrc: string
  avatarStyle?: CSSProperties
  handle: string
  name: string | null
  when: string
  /** Owner or admin: hover reveals a × that removes this picture. */
  canEdit?: boolean
  /** Original page or image URL — click opens this instead of the quote. */
  sourceHref?: string | null
  /** Queue desk: hover Yes posts, No replaces. */
  queueChoice?: boolean
}

/**
 * The picture gallery: a masonry pile (CSS columns, three to a row) of the
 * same well-padded black cards the text slabs use, each picture floating
 * inside at its own ratio. Hovering summons a FLOATING POST riding the
 * cursor: the picture full-size on its own black card with the keeper's
 * banner/handle/name credit beneath — the ledger row, lifted off the page.
 * Clicking opens the original source in a new tab.
 */
function OldeImageTile({
  item,
  busy,
  onPeek,
  onLeave,
  onRemove,
  onChoiceDone,
  onOpen,
}: {
  item: OldeImageItem
  busy: boolean
  onPeek: (item: OldeImageItem, event: React.MouseEvent<HTMLElement>) => void
  onLeave: () => void
  onRemove: (item: OldeImageItem) => void
  onChoiceDone: (item: OldeImageItem) => void
  onOpen: (item: OldeImageItem) => void
}) {
  const href = item.sourceHref
  const hold = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (item.queueChoice) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    onOpen(item)
  }
  const hover = item.queueChoice
    ? {}
    : {
        onMouseMove: (event: React.MouseEvent<HTMLElement>) => onPeek(item, event),
        onMouseLeave: onLeave,
      }
  const picture = (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img src={oldePostedPictureUrl(item.imageUrl)} alt={item.alt} loading="lazy" />
  )
  return (
    <span className={`olde-image-item olde-quote-slab${item.queueChoice ? ' is-queue-pick' : ''}`}>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="olde-image-item-link" onClick={hold} {...hover}>
          {picture}
        </a>
      ) : (
        <span
          className="olde-image-item-link"
          onClick={() => {
            if (!item.queueChoice) onOpen(item)
          }}
          {...hover}
        >
          {picture}
        </span>
      )}
      {item.queueChoice ? (
        <OldeQueueChoice quoteId={item.id} onDone={() => onChoiceDone(item)} />
      ) : null}
      {item.canEdit && !item.queueChoice ? (
        <OldePicRemove disabled={busy} onClick={() => onRemove(item)} />
      ) : null}
    </span>
  )
}

export default function OldeImageGrid({
  items,
  view = 'mosaic',
  onMore,
  hasMore = false,
  loading = false,
}: {
  items: OldeImageItem[]
  view?: OldePageView
  /** When set, More asks the parent for the next page instead of revealing pictures already on the page. */
  onMore?: () => void
  hasMore?: boolean
  loading?: boolean
}) {
  const { view: liveView } = useOldeView(view)
  const aspectOwner = useOldeAspectOwner()
  const router = useRouter()
  const [peek, setPeek] = useState<{ item: OldeImageItem; at: OldePeekPlacement } | null>(null)
  const [open, setOpen] = useState<OldeImageItem | null>(null)
  const [openSum, setOpenSum] = useState<number | null>(null)
  const [pages, setPages] = useState(1)
  const [gone, setGone] = useState<Set<string>>(() => new Set())
  const [busy, setBusy] = useState(false)
  const pageSize = oldePageSize(liveView)
  const liveQuotes = useOldeLiveQuotes('images')
  const liveIds = new Set(liveQuotes.map(quote => quote.id))
  const liveItems = liveQuotes.flatMap(oldeLiveImageItems)
  const allItems = [...liveItems, ...items.filter(item => !liveIds.has(item.id))]

  useEffect(() => {
    setPages(1)
    setGone(new Set())
  }, [allItems.length, allItems[0]?.id, pageSize])

  const follow = (item: OldeImageItem, event: React.MouseEvent<HTMLElement>) => {
    const x = event.clientX
    const y = event.clientY
    const box = event.currentTarget.getBoundingClientRect()
    setPeek(current => ({
      item,
      at: oldeFollowPeek(x, y, box, current?.item.id === item.id ? current.at.side : undefined),
    }))
  }

  const filtered = allItems.filter(item => !gone.has(`${item.id}:${item.imageUrl}`))
  const visible = onMore ? filtered : filtered.slice(0, pages * pageSize)
  const more = onMore ? hasMore : filtered.length > visible.length
  const peekAspect = peek ? oldeAspectByHandle(peek.item.handle) : null

  const dropPicture = async (item: OldeImageItem) => {
    if (busy || !item.canEdit) return
    const current = item.imageUrls?.length ? item.imageUrls : [item.imageUrl]
    const next = current.filter(url => url !== item.imageUrl)
    setBusy(true)
    setPeek(null)
    try {
      if (next.length) {
        const res = await fetch(`/api/quotes/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageUrls: next }),
        })
        if (!res.ok) return
      } else {
        const patch = await fetch(`/api/quotes/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageUrls: [] }),
        })
        if (!patch.ok) {
          const data = await patch.json().catch(() => ({}))
          if (data.error !== 'empty_quote') return
          if (!window.confirm('Delete this post?')) return
          const dropped = await fetch(`/api/quotes/${item.id}`, { method: 'DELETE' })
          if (!dropped.ok) return
          announceOldeFeedRemove(item.id)
        }
      }
      setGone(prev => new Set(prev).add(`${item.id}:${item.imageUrl}`))
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
    <div className="olde-image-grid">
      {peek && (
        <OldeImagePeek at={peek.at} src={oldePostedPictureUrl(peek.item.imageUrl)}>
          <div className="olde-credit olde-credit-keeper olde-peek-post-credit">
            <span className="olde-credit-banner-link">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={peekAspect ? aspectOwner.src : peek.item.avatarSrc}
                alt=""
                className="olde-credit-banner"
                style={peekAspect ? aspectOwner.style : peek.item.avatarStyle}
              />
            </span>
            <div className="olde-credit-id">
              <p className="olde-credit-eyebrow">
                {peekAspect
                  ? `posted by ${oldePrefixedHandle(aspectOwner.handle)} · ${peek.item.when}`
                  : `posted by ${oldePrefixedHandle(peek.item.handle)} · ${peek.item.when}`}
              </p>
              {peekAspect && (
                <p className="olde-credit-eyebrow">found by {peekAspect.label}</p>
              )}
              {peek.item.name && <p className="olde-credit-name">{peek.item.name}</p>}
            </div>
          </div>
        </OldeImagePeek>
      )}
      {visible.map(item => (
        <OldeImageTile
          key={`${item.id}:${item.imageUrl}`}
          item={item}
          busy={busy}
          onPeek={follow}
          onLeave={() => setPeek(null)}
          onRemove={dropPicture}
          onChoiceDone={item => {
            setPeek(null)
            setGone(prev => new Set(prev).add(`${item.id}:${item.imageUrl}`))
          }}
          onOpen={item => {
            setPeek(null)
            setOpenSum(null)
            setOpen(item)
          }}
        />
      ))}
    </div>
    {open ? (
      <OldeWindow
        id={`pic-${open.id}`}
        title="Pictures"
        ariaLabel="Pictures"
        open
        onClose={() => {
          setOpen(null)
          setOpenSum(null)
        }}
        centered
        defaultSize={oldePictureFrame(
          openSum ?? Math.max(open.imageUrls?.length ?? 1, 1) * 1.25,
          Math.max(open.imageUrls?.length ?? 1, 1),
        )}
        className="olde-window olde-window-flush olde-pic-modal"
      >
        <div className="olde-pic-stage">
          <OldeFeatureRow
            tiles={(open.imageUrls?.length ? open.imageUrls : [open.imageUrl]).map(src => ({
              src: oldePostedPictureUrl(src),
              href: open.sourceHref ?? null,
              raw: src,
            }))}
            alt={open.alt}
            desk="images"
            onMeasure={setOpenSum}
            onTileClick={() => {
              setOpen(null)
              setOpenSum(null)
            }}
            renderMarks={tile => (
              <span
                className="olde-pic-modal-hover"
                onMouseMove={event => follow({ ...open, imageUrl: tile.raw || tile.src }, event)}
                onMouseLeave={() => setPeek(null)}
                onClick={() => setOpen(null)}
              />
            )}
          />
        </div>
      </OldeWindow>
    ) : null}
    {more ? (
      <button
        type="button"
          className="olde-feed-more"
          aria-label="More posts"
          disabled={loading}
          onClick={() => (onMore ? onMore() : setPages(count => count + 1))}
      >
        More
      </button>
    ) : null}
    </>
  )
}
