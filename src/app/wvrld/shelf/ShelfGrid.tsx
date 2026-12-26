'use client'

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { DotsIcon, ForumIcon } from '@/components/icons'
import { oldeProfilePath } from '@/lib/oldeTechShared'
import {
  SHELF_ADD_EVENT,
  SHELF_LABEL,
  SHELF_OPEN,
  shelfSorted,
  type ShelfItem,
  type ShelfKind,
  type ShelfSort,
} from '@/lib/shelfShared'
import ShelfStars from './ShelfStars'
import { useShelfSort } from './ShelfSort'

/** One card being dragged to a new place on its shelf. */
type ShelfDrag = {
  id: number
  pointerId: number
  /** Finger or pen: the card lifts after a short hold, so a swipe still scrolls. */
  touch: boolean
  startX: number
  startY: number
  /** Where the pointer is now, in the window. */
  x: number
  y: number
  /** Where on the card it was picked up. */
  grabX: number
  grabY: number
  active: boolean
  /** Page point of the last trade of places. The next waits for real travel. */
  swapped: boolean
  swapX: number
  swapY: number
  origin: ShelfItem[]
  timer: number | null
  frame: number | null
}

type ShelfSlot = { left: number; top: number; right: number; bottom: number }

/** Mouse travel before a press becomes a drag. */
const DRAG_START_PX = 6
/** Finger travel that makes a press a scroll instead. */
const HOLD_SLOP_PX = 8
const HOLD_MS = 280
/** Travel between two trades, so uneven rows cannot flutter. */
const SWAP_TRAVEL_PX = 10
/** Band at the top and bottom of the window that scrolls the page. */
const SCROLL_EDGE_PX = 80
const SETTLE_EASE = 'cubic-bezier(0.2, 0, 0, 1)'

/** Every this-many hovers a cover squares up with the grid again. */
const SHUFFLE_ROUND = 4

/**
 * Nudge a card's cover to a new resting pose, as if it had been picked
 * at: a small turn either way and a few pixels of drift. The pose is
 * left on the card as `--shelf-tilt`, `--shelf-dx`, and `--shelf-dy`, for
 * the look's sheet to draw, and it stays after the pointer leaves. The
 * fourth time, the card goes back to straight.
 */
function shuffleCard(card: HTMLElement) {
  const turn = Number(card.dataset.shuffles || 0) + 1
  card.dataset.shuffles = String(turn)
  if (turn % SHUFFLE_ROUND === 0) {
    card.style.removeProperty('--shelf-tilt')
    card.style.removeProperty('--shelf-dx')
    card.style.removeProperty('--shelf-dy')
    return
  }
  const was = Number.parseFloat(card.style.getPropertyValue('--shelf-tilt')) || 0
  let tilt = 0
  // Far enough from the last pose that every hover visibly moves it.
  for (let tries = 0; tries < 8; tries += 1) {
    tilt = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 1.4)
    if (Math.abs(tilt - was) >= 0.9) break
  }
  card.style.setProperty('--shelf-tilt', `${tilt.toFixed(2)}deg`)
  card.style.setProperty('--shelf-dx', `${((Math.random() * 2 - 1) * 4).toFixed(1)}px`)
  card.style.setProperty('--shelf-dy', `${((Math.random() * 2 - 1) * 3).toFixed(1)}px`)
}

/** How cards slide to their new cells. No slide for people who asked for less motion. */
function settle(): KeyframeAnimationOptions {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return { duration: still ? 0 : 180, easing: SETTLE_EASE }
}

/**
 * Two hosts answer a missing picture with a picture instead of an error:
 * Amazon sends a 1×1 pixel, YouTube a grey 120×90 placeholder.
 */
function isStandIn(img: HTMLImageElement, kind?: ShelfKind): boolean {
  if (img.naturalWidth <= 8) return true
  // No book is wider than it is tall: that is Amazon's share card, not the cover.
  if (kind === 'amazon' && img.naturalWidth > img.naturalHeight * 1.15) return true
  return /(^|\.)ytimg\.com$/.test(hostOf(img.currentSrc || img.src)) && img.naturalWidth === 120 && img.naturalHeight === 90
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

function ShelfCover({ item, ns }: { item: ShelfItem; ns: string }) {
  // 0: the stored picture. 1: the fallback still. 2: the title on a plate.
  const [stage, setStage] = useState(item.image ? 0 : item.fallback ? 1 : 2)
  useEffect(() => {
    setStage(item.image ? 0 : item.fallback ? 1 : 2)
  }, [item.image, item.fallback])
  const src = stage === 0 ? item.image : stage === 1 ? item.fallback : null
  const next = () => setStage(at => (at === 0 && item.fallback && item.fallback !== item.image ? 1 : 2))
  // A picture that settled before React attached misses onLoad and onError.
  const imgRef = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const img = imgRef.current
    if (img?.complete && isStandIn(img, item.kind)) next()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src])
  const label = `${item.title}${item.creator ? `, ${item.creator}` : ''}. ${SHELF_OPEN[item.kind]}`
  return (
    <a
      className={`${ns}-cover`}
      href={item.href}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      title={SHELF_OPEN[item.kind]}
    >
      {src ? (
        <span className={`${ns}-cover-art`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            className={`${ns}-cover-img`}
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            onError={next}
            onLoad={event => {
              if (isStandIn(event.currentTarget, item.kind)) next()
            }}
          />
        </span>
      ) : (
        // No picture: the title is the art, set large in the middle of the tile.
        <span className={`${ns}-cover-word`} aria-hidden>
          {item.title}
        </span>
      )}
    </a>
  )
}

function ShelfCardMenu({
  ns,
  onFront,
  onRemove,
}: {
  ns: string
  onFront: () => void
  onRemove: () => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className={`${ns}-card-menu${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className={`${ns}-card-menu-btn`}
        aria-label="Options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(shown => !shown)}
      >
        <DotsIcon size={18} />
      </button>
      {open ? (
        <div className={`${ns}-card-menu-list`} role="menu">
          <button
            type="button"
            role="menuitem"
            className={`${ns}-card-menu-item`}
            onClick={() => {
              setOpen(false)
              onFront()
            }}
          >
            Move to top
          </button>
          <button
            type="button"
            role="menuitem"
            className={`${ns}-card-menu-item is-danger`}
            onClick={() => {
              setOpen(false)
              onRemove()
            }}
          >
            Remove
          </button>
        </div>
      ) : null}
    </div>
  )
}

/**
 * One shelf of covers, each with its title and maker, always. `preview`
 * trims to two rows. `showOwner` names whose favorite it is, for pages
 * that mix people.
 *
 * The markup is the same for every look. `ns` prefixes its class names
 * ("shelf-card" for Tiles, "poster-card" for Poster) so each look styles
 * the grid in its own sheet and neither can reach the other.
 */
export default function ShelfGrid({
  kind,
  items: initial,
  preview = false,
  showOwner = false,
  manage = false,
  addTile = false,
  sorts,
  limit,
  arrange = false,
  shuffle = false,
  remarks = false,
  ns = 'shelf',
  profileRoot = '',
}: {
  kind: ShelfKind
  items: ShelfItem[]
  preview?: boolean
  showOwner?: boolean
  /** Owner tools: move to top, remove. */
  manage?: boolean
  /** Lead the grid with an Add cell. */
  addTile?: boolean
  /** Sorts this shelf offers, default first. The address picks one. */
  sorts?: readonly ShelfSort[]
  /** Show only this many, counted after sorting. */
  limit?: number
  /** The viewer may drag cards into their own order (while on Custom). */
  arrange?: boolean
  /** Each hover leaves the cover lying a little differently. */
  shuffle?: boolean
  /** Keep a place beside the stars for the mark that says the member wrote about it. */
  remarks?: boolean
  /** Class-name prefix of the look drawing this grid. */
  ns?: string
  /** Path set before a member's address, on a site that lives under one (`/rows`). */
  profileRoot?: string
}) {
  const router = useRouter()
  const [items, setItems] = useState(initial)
  const [busy, setBusy] = useState<number | null>(null)
  const [held, setHeld] = useState<{ id: number; phase: 'drag' | 'drop' } | null>(null)
  const sort = useShelfSort(sorts)
  const shown = useMemo(() => {
    const list = sort ? shelfSorted(items, sort) : items
    return limit ? list.slice(0, limit) : list
  }, [items, sort, limit])
  const canArrange = arrange && !preview && sort === 'custom' && items.length > 1

  const gridRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<ShelfDrag | null>(null)
  const endDragRef = useRef<((commit: boolean) => void) | null>(null)
  const itemsRef = useRef(items)
  itemsRef.current = items
  const slotsRef = useRef<ShelfSlot[]>([])
  const beforeRef = useRef<Map<number, DOMRect> | null>(null)
  const slidesRef = useRef<Animation[]>([])
  const savingRef = useRef(0)

  useEffect(() => {
    // A drag in hand, or an order still on its way to the record, wins over a reload.
    if (dragRef.current?.active || savingRef.current > 0) return
    setItems(initial)
  }, [initial])

  useEffect(() => () => endDragRef.current?.(false), [])

  const cards = () => Array.from(gridRef.current?.querySelectorAll<HTMLElement>('[data-shelf-id]') ?? [])
  const cardOf = (id: number) => gridRef.current?.querySelector<HTMLElement>(`[data-shelf-id="${id}"]`) ?? null

  /** Keep the held card under the pointer, wherever its own cell now sits. */
  const placeHeld = () => {
    const drag = dragRef.current
    if (!drag?.active) return
    const card = cardOf(drag.id)
    if (!card) return
    card.style.transform = ''
    const rect = card.getBoundingClientRect()
    card.style.transform = `translate(${drag.x - drag.grabX - rect.left}px, ${drag.y - drag.grabY - rect.top}px)`
  }

  // After each trade of places: read where every cell landed, then slide
  // the neighbours there from where they were.
  useLayoutEffect(() => {
    const drag = dragRef.current
    if (!drag?.active) return
    for (const slide of slidesRef.current) slide.cancel()
    slidesRef.current = []
    const card = cardOf(drag.id)
    if (card) card.style.transform = ''
    const before = beforeRef.current
    beforeRef.current = null
    slotsRef.current = cards().map(el => {
      const rect = el.getBoundingClientRect()
      const id = Number(el.dataset.shelfId)
      const was = id === drag.id ? null : before?.get(id)
      if (was) {
        const dx = was.left - rect.left
        const dy = was.top - rect.top
        if (dx || dy) {
          slidesRef.current.push(el.animate(
            [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
            settle(),
          ))
        }
      }
      return {
        left: rect.left + window.scrollX,
        top: rect.top + window.scrollY,
        right: rect.right + window.scrollX,
        bottom: rect.bottom + window.scrollY,
      }
    })
    placeHeld()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, held])

  /** Follow the pointer, and trade places with the cell it is over. */
  const track = () => {
    const drag = dragRef.current
    if (!drag?.active) return
    placeHeld()
    const px = drag.x + window.scrollX
    const py = drag.y + window.scrollY
    if (drag.swapped && Math.hypot(px - drag.swapX, py - drag.swapY) < SWAP_TRAVEL_PX) return
    const over = slotsRef.current.findIndex(slot => (
      px >= slot.left && px < slot.right && py >= slot.top && py < slot.bottom
    ))
    if (over < 0) return
    const list = itemsRef.current
    const from = list.findIndex(item => item.id === drag.id)
    if (from < 0 || from === over) return
    beforeRef.current = new Map(cards().flatMap(el => {
      const id = Number(el.dataset.shelfId)
      return id === drag.id ? [] : [[id, el.getBoundingClientRect()] as [number, DOMRect]]
    }))
    const next = list.slice()
    const [moved] = next.splice(from, 1)
    next.splice(over, 0, moved)
    drag.swapped = true
    drag.swapX = px
    drag.swapY = py
    itemsRef.current = next
    setItems(next)
  }

  /** Stamp the new order. Cards past the last one that moved keep their stamps. */
  const saveOrder = async (origin: ShelfItem[], next: ShelfItem[]) => {
    let last = next.length - 1
    while (last > 0 && next[last].id === origin[last]?.id) last -= 1
    const ids = next.slice(0, last + 1).map(item => item.id)
    if (ids.length < 2) return
    savingRef.current += 1
    let saved = false
    try {
      const res = await fetch('/api/quotes/grid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      })
      saved = res.ok
    } catch {
      saved = false
    }
    savingRef.current -= 1
    if (!saved) {
      setItems(list => (list === next ? origin : list))
      return
    }
    if (savingRef.current === 0) router.refresh()
  }

  // Sensed on the cell, which never moves, so a shifting cover cannot
  // slide out from under the pointer and fire this again.
  const onCardEnter = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse' || dragRef.current?.active) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    shuffleCard(event.currentTarget)
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!canArrange || busy != null || dragRef.current) return
    const touch = event.pointerType !== 'mouse'
    if (!touch && event.button !== 0) return
    const target = event.target
    if (!(target instanceof Element)) return
    if (target.closest('button, input, select, textarea, [role="menu"]')) return
    const card = target.closest<HTMLElement>('[data-shelf-id]')
    if (!card || !gridRef.current?.contains(card)) return
    const id = Number(card.dataset.shelfId)
    const rect = card.getBoundingClientRect()
    const drag: ShelfDrag = {
      id,
      pointerId: event.pointerId,
      touch,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      grabX: event.clientX - rect.left,
      grabY: event.clientY - rect.top,
      active: false,
      swapped: false,
      swapX: 0,
      swapY: 0,
      origin: itemsRef.current,
      timer: null,
      frame: null,
    }
    dragRef.current = drag

    // Near the top or bottom of the window the page scrolls under the card.
    const tick = () => {
      if (dragRef.current !== drag) return
      let dy = 0
      if (drag.y < SCROLL_EDGE_PX) dy = -Math.ceil((SCROLL_EDGE_PX - drag.y) / 5)
      else if (drag.y > window.innerHeight - SCROLL_EDGE_PX) {
        dy = Math.ceil((drag.y - (window.innerHeight - SCROLL_EDGE_PX)) / 5)
      }
      if (dy) {
        window.scrollBy({ top: Math.max(-18, Math.min(18, dy)), behavior: 'instant' as ScrollBehavior })
        track()
      }
      drag.frame = window.requestAnimationFrame(tick)
    }

    const lift = () => {
      drag.timer = null
      drag.active = true
      document.documentElement.classList.add('is-shelf-dragging')
      setHeld({ id, phase: 'drag' })
      drag.frame = window.requestAnimationFrame(tick)
    }

    const onMove = (move: PointerEvent) => {
      if (move.pointerId !== drag.pointerId) return
      drag.x = move.clientX
      drag.y = move.clientY
      if (!drag.active) {
        const far = Math.hypot(drag.x - drag.startX, drag.y - drag.startY)
        // A finger that travels before the hold is up is scrolling the page.
        if (drag.touch) {
          if (far > HOLD_SLOP_PX) end(false)
          return
        }
        if (far >= DRAG_START_PX) lift()
        return
      }
      move.preventDefault()
      track()
    }
    const onUp = (up: PointerEvent) => {
      if (up.pointerId === drag.pointerId) end(up.type === 'pointerup')
    }
    const onTouchMove = (move: TouchEvent) => {
      if (drag.active) move.preventDefault()
    }
    const onScroll = () => track()
    const onKey = (key: KeyboardEvent) => {
      if (key.key === 'Escape') end(false)
    }

    const end = (commit: boolean) => {
      if (dragRef.current !== drag) return
      dragRef.current = null
      endDragRef.current = null
      if (drag.timer != null) window.clearTimeout(drag.timer)
      if (drag.frame != null) window.cancelAnimationFrame(drag.frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('keydown', onKey)
      if (!drag.active) return
      document.documentElement.classList.remove('is-shelf-dragging')

      // The click that ends a drag must not open the cover's link.
      const swallow = (click: MouseEvent) => {
        click.preventDefault()
        click.stopPropagation()
      }
      window.addEventListener('click', swallow, { capture: true, once: true })
      window.setTimeout(() => window.removeEventListener('click', swallow, true), 250)

      const next = itemsRef.current
      if (!commit && next !== drag.origin) {
        itemsRef.current = drag.origin
        setItems(drag.origin)
      }
      // Set the card down: glide from the pointer into its cell.
      const el = cardOf(id)
      const from = el?.style.transform
      const done = () => setHeld(now => (now?.id === id && now.phase === 'drop' ? null : now))
      if (el && from) {
        el.style.transform = ''
        setHeld({ id, phase: 'drop' })
        const glide = el.animate([{ transform: from }, { transform: 'none' }], settle())
        glide.onfinish = done
        glide.oncancel = done
        // A card React re-seats mid-glide may never report the finish.
        window.setTimeout(done, 400)
      } else {
        setHeld(null)
      }
      if (commit && next.some((item, index) => item.id !== drag.origin[index]?.id)) {
        void saveOrder(drag.origin, next)
      }
    }
    endDragRef.current = end

    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('keydown', onKey)
    if (touch) drag.timer = window.setTimeout(lift, HOLD_MS)
  }

  const toFront = async (item: ShelfItem) => {
    if (busy != null) return
    setBusy(item.id)
    try {
      const res = await fetch(`/api/quotes/${item.id}/front`, { method: 'POST' })
      if (res.ok) {
        setItems(list => [item, ...list.filter(row => row.id !== item.id)])
        router.refresh()
      }
    } finally {
      setBusy(null)
    }
  }

  const remove = async (item: ShelfItem) => {
    if (busy != null) return
    if (!window.confirm(`Remove “${item.title}” from your shelf?`)) return
    setBusy(item.id)
    try {
      const res = await fetch(`/api/quotes/${item.id}`, { method: 'DELETE' })
      if (res.ok) {
        setItems(list => list.filter(row => row.id !== item.id))
        router.refresh()
      }
    } finally {
      setBusy(null)
    }
  }

  return (
    <div
      ref={gridRef}
      className={`${ns}-grid is-${kind}${preview ? ' is-preview' : ''}${canArrange ? ' is-arrange' : ''}${held?.phase === 'drag' ? ' is-arranging' : ''}`}
      onPointerDown={canArrange ? onPointerDown : undefined}
      // The browser's own link and picture drag would take the gesture.
      onDragStart={canArrange ? event => event.preventDefault() : undefined}
      // A held finger lifts the card. It must not also open the link menu.
      onContextMenu={canArrange ? event => {
        if (dragRef.current?.touch) event.preventDefault()
      } : undefined}
    >
      {addTile ? (
        <button
          type="button"
          className={`${ns}-add-tile`}
          onClick={() => window.dispatchEvent(new CustomEvent(SHELF_ADD_EVENT, { detail: { kind } }))}
        >
          <span className={`${ns}-hi`}>Add {SHELF_LABEL[kind].toLowerCase()}</span>
        </button>
      ) : null}
      {shown.map(item => (
        <article
          key={item.id}
          data-shelf-id={item.id}
          onPointerEnter={shuffle ? onCardEnter : undefined}
          className={`${ns}-card is-${item.kind}${busy === item.id ? ' is-busy' : ''}${held?.id === item.id ? ` is-${held.phase}` : ''}`}
        >
          <ShelfCover item={item} ns={ns} />
          <div className={`${ns}-card-text`}>
            <p className={`${ns}-card-label`}>
              <a
                className={`${ns}-card-title`}
                href={item.href}
                target="_blank"
                rel="noreferrer"
                title={item.title}
              >
                {item.title}
              </a>
              {item.creator ? <span className={`${ns}-card-by`}> {item.creator}</span> : null}
            </p>
            {showOwner ? (
              <Link className={`${ns}-card-owner`} href={`${profileRoot}${oldeProfilePath(item.owner.handle)}`}>
                <span className={`${ns}-card-owner-face`} style={item.owner.crop as CSSProperties}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className={`${ns}-face-img`} src={item.owner.avatar} alt="" loading="lazy" />
                </span>
                <span className={`${ns}-card-owner-name`}>{item.owner.name}</span>
              </Link>
            ) : null}
          </div>
          <ShelfStars quoteId={item.id} rating={item.rating} editable={item.canRate} ns={ns} />
          {/* Lit once the member has said something. Until then only they see its outline. */}
          {remarks && (item.said || item.canRate) ? (
            <span
              className={`${ns}-said ${item.said ? 'is-said' : 'is-unset'}`}
              role={item.said ? 'img' : undefined}
              aria-label={item.said ? `${item.owner.name} wrote about this` : undefined}
              aria-hidden={item.said ? undefined : true}
            >
              <ForumIcon size={18} />
            </span>
          ) : null}
          {manage && item.canManage ? (
            <ShelfCardMenu ns={ns} onFront={() => void toFront(item)} onRemove={() => void remove(item)} />
          ) : null}
        </article>
      ))}
    </div>
  )
}
