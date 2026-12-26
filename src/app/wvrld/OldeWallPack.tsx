'use client'

import {
  Children,
  isValidElement,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import {
  moveOldeListItem,
  oldeArrangeTargetIndex,
  oldeLockedCardAspect,
} from '@/lib/oldeDashboardOrder'
import {
  BINARY_COLUMN_WIDTH,
  packBinaryMasonry,
} from '@/lib/binaryLab'
import { oldeFirstRowGhosts } from './oldeWallGhosts'

export type OldeWallMode = 'images' | 'squares' | 'instagram' | 'music' | 'video' | 'text' | 'plate' | 'profiles' | 'users' | 'tumblr' | 'amazon'

/** Exit animation (0.4s) plus the longest stagger, with a little slack. */
const WALL_EXIT_MS = 680
/** Per-card delay in the entering/leaving sweep. */
const WALL_STAGGER_MS = 14
const WALL_STAGGER_MAX_MS = 220
const USER_CARD_EXTRA_H = 25

const MOSAIC_MOBILE = 720
/** Same seam on every desk, every width. Instagram passes 1.
    Listen is flush so a row of albums is one shelf. */
const TWEET_GAP = 3

function wallRatio(mode: OldeWallMode, width = 0): number | null {
  if (mode === 'instagram') return 3 / 4
  if (mode === 'tumblr') return 3 / 2
  if (mode === 'squares' || mode === 'music' || mode === 'plate' || mode === 'profiles' || mode === 'amazon') return 1
  if (mode === 'users') return 4 / 5
  if (mode === 'video') return width > 0 && width < MOSAIC_MOBILE ? 2.1 : 16 / 9
  return null
}

function isFixedWall(mode: OldeWallMode) {
  return wallRatio(mode) != null
}

/** Amazon's column steps. Tumblr shares them so a card is the same width. */
function textColumns(width: number) {
  if (width < 560) return 1
  if (width < 820) return 2
  if (width < 1100) return 3
  return 4
}

/** All is 7-up so the mixed tiles stay small. Listen is five across. Watch is three. */
function mosaicColumns(width: number, mode: OldeWallMode) {
  if (mode === 'text' || mode === 'plate' || mode === 'tumblr' || mode === 'amazon') return textColumns(width)
  if (mode === 'squares') return width < 640 ? 4 : 7
  if (mode === 'users' || mode === 'profiles') return width < 640 ? 3 : 5
  if (mode === 'video') return width < 640 ? 2 : 3
  if (mode === 'instagram') return width < 640 ? 3 : 5
  if (mode === 'music') return width < 640 ? 3 : 5
  return width < MOSAIC_MOBILE ? 3 : 4
}

/**
 * Listen rows keep one cover size. The first and last plates are wider
 * so the space outside the end covers matches the space between covers.
 */
function widenMusicEnds<T extends { x: number; y: number; width: number; height: number }>(
  items: T[],
  columns: number,
  colWidth: number,
  totalWidth: number,
): { items: T[]; height: number } {
  if (columns < 2 || colWidth <= 0 || totalWidth <= 0) {
    const height = items.reduce((bottom, item) => Math.max(bottom, item.y + item.height), 0)
    return { items, height }
  }
  const grow = 0.08
  const rowGap = 40
  const middle = totalWidth / (columns + grow * 2)
  const end = middle * (1 + grow)
  const next = items.map(item => {
    const col = Math.min(columns - 1, Math.max(0, Math.round(item.x / colWidth)))
    const row = Math.max(0, Math.round(item.y / colWidth))
    const edge = col === 0 || col === columns - 1
    return {
      ...item,
      x: col === 0 ? 0 : end + (col - 1) * middle,
      y: row * (middle + rowGap),
      width: edge ? end : middle,
      height: middle,
      shelfNudge: col === 0 ? (end - middle) / 2 : col === columns - 1 ? -(end - middle) / 2 : 0,
    }
  })
  const height = next.reduce((bottom, item) => Math.max(bottom, item.y + item.height), 0)
  return { items: next, height }
}

function mosaicGap(_width: number, gap: number | undefined, mode: OldeWallMode) {
  if (gap != null) return gap
  if (mode === 'music') return 0
  return TWEET_GAP
}

/** A mosaic tile with no still / player is a leftover hole. */
function wallUnitMediaState(el: HTMLElement): 'pending' | 'ready' | 'empty' {
  if (el.querySelector('.olde-user-card, .olde-radio-card, .is-title-page, .is-kindle-page')) return 'ready'
  if (el.querySelector('.olde-spotify-cover, .olde-youtube-cover, .olde-tweet-cover')) return 'ready'
  const kind = el.querySelector('[data-olde-kind]')?.getAttribute('data-olde-kind')
  if (
    (kind === 'amazon' || kind === 'words')
    && el.querySelector('.olde-quote-text, .is-kindle-page')
  ) {
    return 'ready'
  }
  const nodes = [...el.querySelectorAll('img, video, iframe')].filter(
    node => !node.closest('.olde-mosaic-source, .olde-mosaic-poster, .olde-mosaic-kind, .olde-mosaic-x, .olde-mosaic-tools, .olde-pic-remove, .olde-credit, .olde-amazon-cover'),
  )
  if (!nodes.length) return 'empty'
  let ready = false
  for (const node of nodes) {
    if (node instanceof HTMLImageElement) {
      if (!node.complete) return 'pending'
      if (node.naturalWidth) ready = true
      continue
    }
    if (node instanceof HTMLVideoElement) {
      if (node.readyState < 1) return 'pending'
      ready = true
      continue
    }
    ready = true
  }
  return ready ? 'ready' : 'empty'
}

const RATIO_EPS = 0.004

type WallSlot = { left: number; top: number; width: number; height: number }
type ExitUnit = { key: string; node: ReactNode; slot: WallSlot; delay: number }

function wallStagger(index: number) {
  return Math.min(index * WALL_STAGGER_MS, WALL_STAGGER_MAX_MS)
}

function wallLockSpan(item: ReactNode): 1 | 2 | null {
  if (!isValidElement(item)) return null
  const span = (item.props as { 'data-lock-span'?: unknown })['data-lock-span']
  if (span === 2 || span === '2') return 2
  if (span === 1 || span === '1') return 1
  return null
}

function wallUnitKey(item: ReactNode, index: number) {
  if (isValidElement(item)) {
    const id = (item.props as { 'data-arrange-id'?: unknown })['data-arrange-id']
    if (typeof id === 'string' && id) return id
    if (item.key != null) return String(item.key)
  }
  return `wall-${index}`
}

/** Leading cards marked `data-arrange-pinned` hold their seats while arranging. */
function pinnedLead(items: ReactNode[]) {
  let count = 0
  for (const item of items) {
    if (!isValidElement(item)) break
    if ((item.props as { 'data-arrange-pinned'?: unknown })['data-arrange-pinned'] == null) break
    count += 1
  }
  return count
}

type ArrangeDrag = {
  id: string
  pointerId: number
  startX: number
  startY: number
  grabX: number
  grabY: number
  width: number
  height: number
  active: boolean
  swapped: boolean
  swapX: number
  swapY: number
  origin: string[]
}

/** Title and Kindle plates share one ratio. Measured desks fall back to a square. */
const TEXT_GHOST_ASPECT = 2 / ((4 / 3) + (9 / 16))

function ghostAspect(mode: OldeWallMode, width: number) {
  return wallRatio(mode, width) ?? (mode === 'text' ? TEXT_GHOST_ASPECT : 1)
}

/**
 * Binary-style vertical masonry: each child (a post) is one unit, so a
 * photo grid or player stays together. Default gutter matches Twitter;
 * Instagram keeps a 1px seam.
 */
export default function OldeWallPack({
  children,
  wide = true,
  mode = 'images',
  gap,
  blankSeats = true,
  arrange = false,
  lockHeights = false,
  onArrange,
  onArrangeEnd,
}: {
  children: ReactNode
  /** False keeps every tile one column — Amazon/text must not go 2-up. */
  wide?: boolean
  mode?: OldeWallMode
  /** Defaults to the Twitter gutter (tighter on phones). Instagram passes 1. */
  gap?: number
  /** False leaves a short row short. Mixed masonry has no aligned rows to finish. */
  blankSeats?: boolean
  /** The owner can pick a card up and drop it on another card. */
  arrange?: boolean
  /** Dashboard: every card is one square tall, or two squares plus the gutter. */
  lockHeights?: boolean
  onArrange?: (ids: string[]) => void
  onArrangeEnd?: (ids: string[]) => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [ready, setReady] = useState(false)
  const [ratios, setRatios] = useState<Record<string, number>>({})
  const [dead, setDead] = useState<Record<string, true>>({})
  const [exiting, setExiting] = useState<ExitUnit[]>([])
  const [entering, setEntering] = useState<Map<string, number>>(() => new Map())
  const items = Children.toArray(children)
  const keys = items.map((item, index) => wallUnitKey(item, index))
  const pinnedRef = useRef(0)
  pinnedRef.current = pinnedLead(items)
  const arrangeSlotsRef = useRef<{ key: string; x: number; y: number; width: number; height: number }[]>([])
  const arrangeKeysRef = useRef(keys)
  const onArrangeRef = useRef(onArrange)
  const onArrangeEndRef = useRef(onArrangeEnd)
  const dragRef = useRef<ArrangeDrag | null>(null)
  const detachArrange = useRef<(() => void) | null>(null)
  const suppressClick = useRef(false)
  const [dragBox, setDragBox] = useState<{
    id: string
    left: number
    top: number
    width: number
    height: number
  } | null>(null)
  onArrangeRef.current = onArrange
  onArrangeEndRef.current = onArrangeEnd
  arrangeKeysRef.current = keys
  const keyList = keys.join('|')
  const lockSpanList = items.map(item => {
    const span = wallLockSpan(item)
    return span == null ? '' : String(span)
  }).join(',')
  const prevKeysRef = useRef<string[]>([])
  const nodesRef = useRef(new Map<string, ReactNode>())
  const slotsRef = useRef(new Map<string, WallSlot>())
  const primedRef = useRef(false)
  const exitTimers = useRef(new Map<string, number>())
  const raiseTimers = useRef(new Map<string, number>())
  const [raised, setRaised] = useState<Set<string>>(() => new Set())

  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return
    const read = () => {
      const styles = getComputedStyle(el)
      const pad = Number.parseFloat(styles.paddingLeft) + Number.parseFloat(styles.paddingRight)
      setWidth(Math.max(0, el.clientWidth - (Number.isFinite(pad) ? pad : 0)))
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    if (width > 0) setReady(true)
  }, [width])

  const report = useCallback((key: string, ratio: number) => {
    if (!Number.isFinite(ratio) || ratio <= 0) return
    setRatios(prev => {
      const current = prev[key]
      if (current && Math.abs(current - ratio) < RATIO_EPS) return prev
      return { ...prev, [key]: ratio }
    })
  }, [])

  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root || typeof ResizeObserver === 'undefined') return
    const observers: ResizeObserver[] = []
    const mutations: MutationObserver[] = []
    const frames = new Set<number>()
    const mediaCleanups: Array<() => void> = []
    const units = [...root.querySelectorAll<HTMLElement>('[data-wall-key]:not(.is-exit)')]
    for (const el of units) {
      const key = el.getAttribute('data-wall-key')
      if (!key) continue
      const measure = () => {
        const w = el.offsetWidth
        const h = el.offsetHeight
        /* The unit's own box is the packed slot, so measuring it feeds
           the slot height back in as the ratio and locks text cards
           square. The child's scroll height is the content. */
        const content = el.firstElementChild
        const contentHeight = content instanceof HTMLElement && content.scrollHeight > 0
          ? content.scrollHeight
          : h
        const media =
          mode === 'images' || mode === 'tumblr' || isFixedWall(mode)
            ? wallUnitMediaState(el)
            : 'ready'
        if (
          mode !== 'users'
          && (!el.querySelector('.olde-quote') || media === 'empty')
        ) {
          setDead(prev => (prev[key] ? prev : { ...prev, [key]: true }))
          return
        }
        /* A locked dashboard is squares, plus the one double avatar.
           Measuring the picture would stretch a portrait into a tall card. */
        if (lockHeights) return
        if (!isFixedWall(mode) && w > 0 && contentHeight > 0) report(key, w / contentHeight)
      }
      const remasure = () => {
        measure()
        const frame = window.requestAnimationFrame(measure)
        frames.add(frame)
      }
      remasure()
      const onMedia = () => remasure()
      const mediaNodes = [...el.querySelectorAll('img, video')]
      for (const node of mediaNodes) {
        node.addEventListener('load', onMedia)
        node.addEventListener('error', onMedia)
        node.addEventListener('loadedmetadata', onMedia)
      }
      mediaCleanups.push(() => {
        for (const node of mediaNodes) {
          node.removeEventListener('load', onMedia)
          node.removeEventListener('error', onMedia)
          node.removeEventListener('loadedmetadata', onMedia)
        }
      })
      const observer = new ResizeObserver(remasure)
      observer.observe(el)
      observers.push(observer)
      const mutation = new MutationObserver(remasure)
      mutation.observe(el, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['src'],
      })
      mutations.push(mutation)
    }
    return () => {
      for (const observer of observers) observer.disconnect()
      for (const observer of mutations) observer.disconnect()
      for (const cleanup of mediaCleanups) cleanup()
      for (const frame of frames) window.cancelAnimationFrame(frame)
    }
  }, [keyList, width, report, mode, lockHeights])

  const pack = useMemo(() => {
    const list = (keyList.length ? keyList.split('|') : keys).filter(key => !dead[key])
    const measure = width || BINARY_COLUMN_WIDTH
    const columns = mosaicColumns(measure, mode)
    const seam = mosaicGap(measure, gap, mode)
    const colWidth = columns > 0 ? (measure - seam * (columns - 1)) / columns : measure
    const spanByKey = new Map<string, 1 | 2>()
    const spanFlags = lockSpanList.split(',')
    keys.forEach((key, index) => {
      const flag = spanFlags[index]
      if (flag === '2') spanByKey.set(key, 2)
      else if (flag === '1') spanByKey.set(key, 1)
    })
    const packed = packBinaryMasonry(
      list.map(key => {
        const forced = spanByKey.get(key)
        return {
          key,
          aspects: [
            lockHeights
              ? oldeLockedCardAspect(forced === 2 ? 0.5 : 2, colWidth, seam)
              : (wallRatio(mode, measure) ?? (ratios[key] ?? 1)),
          ],
        }
      }),
      measure,
      {
        gap: seam,
        columns,
        wide: (mode === 'images' || mode === 'tumblr') && wide,
        emphasis: false,
      },
    )
    const seated = mode === 'users'
      ? {
          ...packed,
          height: packed.height + Math.ceil(list.length / columns) * USER_CARD_EXTRA_H,
          slots: packed.slots.map((slot, index) => {
            const row = Math.floor(index / columns)
            return {
              ...slot,
              y: slot.y + row * USER_CARD_EXTRA_H,
              height: slot.height + USER_CARD_EXTRA_H,
            }
          }),
        }
      : packed
    const ghosts = blankSeats
      ? oldeFirstRowGhosts({
          columns: seated.columns,
          width: measure,
          gap: seam,
          colWidth: seated.colWidth,
          aspect: ghostAspect(mode, measure),
          slots: seated.slots,
        })
      : []
    const ghostBottom = ghosts.reduce((bottom, slot) => Math.max(bottom, slot.y + slot.height), 0)
    if (mode === 'music') {
      const slots = widenMusicEnds(seated.slots, seated.columns, seated.colWidth, measure)
      const blank = widenMusicEnds(ghosts, seated.columns, seated.colWidth, measure)
      return {
        ...seated,
        slots: slots.items,
        ghosts: blank.items,
        height: Math.max(slots.height, blank.height),
      }
    }
    return {
      ...seated,
      height: Math.max(seated.height, ghostBottom),
      ghosts,
    }
  }, [keyList, keys, ratios, width, wide, mode, dead, gap, blankSeats, lockHeights, lockSpanList])

  const slotByKey = useMemo(() => {
    const map = new Map<string, (typeof pack.slots)[number]>()
    for (const slot of pack.slots) map.set(slot.key, slot)
    return map
  }, [pack])

  useLayoutEffect(() => {
    const current = new Set(keys)
    const prev = prevKeysRef.current
    if (primedRef.current) {
      /* Leaving cards hold their last slot and settle away in a sweep
         ordered by where they sat (top-left first), so the departure
         reads as one scene giving way, not a blink. */
      const leavers: ExitUnit[] = []
      for (const key of prev) {
        if (current.has(key)) continue
        const node = nodesRef.current.get(key)
        const slot = slotsRef.current.get(key)
        if (node && slot) leavers.push({ key, node, slot, delay: 0 })
      }
      leavers.sort((a, b) => (a.slot.top - b.slot.top) || (a.slot.left - b.slot.left))
      leavers.forEach((unit, index) => {
        unit.delay = wallStagger(index)
      })
      if (leavers.length) {
        setExiting(held => {
          const next = new Map(held.map(unit => [unit.key, unit]))
          for (const unit of leavers) next.set(unit.key, unit)
          for (const key of current) next.delete(key)
          return [...next.values()]
        })
        for (const unit of leavers) {
          const prior = exitTimers.current.get(unit.key)
          if (prior) window.clearTimeout(prior)
          const timer = window.setTimeout(() => {
            exitTimers.current.delete(unit.key)
            setExiting(held => held.filter(row => row.key !== unit.key))
          }, WALL_EXIT_MS)
          exitTimers.current.set(unit.key, timer)
        }
      } else {
        setExiting(held => (held.some(unit => current.has(unit.key))
          ? held.filter(unit => !current.has(unit.key))
          : held))
      }
      /* Fresh cards rise into their slots in document order. The class
         stays on — the mount animation runs once per new DOM node. */
      const fresh = keys.filter(key => !prev.includes(key))
      if (fresh.length) {
        setEntering(new Map(fresh.map((key, index) => [key, wallStagger(index)])))
      }
      /* Send-to-front (and any other earlier-in-pack move) has to ride
         above the cards it is gliding over, or the pile swallows it. */
      const prevIndex = new Map(prev.map((key, index) => [key, index]))
      const advanced = keys.filter((key, index) => {
        const was = prevIndex.get(key)
        return was != null && index < was
      })
      if (advanced.length) {
        setRaised(held => {
          const next = new Set(held)
          for (const key of advanced) next.add(key)
          return next
        })
        for (const key of advanced) {
          const prior = raiseTimers.current.get(key)
          if (prior) window.clearTimeout(prior)
          const timer = window.setTimeout(() => {
            raiseTimers.current.delete(key)
            setRaised(held => {
              if (!held.has(key)) return held
              const next = new Set(held)
              next.delete(key)
              return next
            })
          }, 520)
          raiseTimers.current.set(key, timer)
        }
      }
    } else {
      primedRef.current = true
    }
    prevKeysRef.current = keys
  }, [keyList, keys])

  useLayoutEffect(() => {
    items.forEach((node, index) => nodesRef.current.set(keys[index], node))
    for (const slot of pack.slots) {
      slotsRef.current.set(slot.key, {
        left: slot.x,
        top: slot.y,
        width: slot.width,
        height: slot.height,
      })
    }
  })

  useLayoutEffect(() => () => {
    for (const timer of exitTimers.current.values()) window.clearTimeout(timer)
    for (const timer of raiseTimers.current.values()) window.clearTimeout(timer)
    detachArrange.current?.()
  }, [])

  useLayoutEffect(() => {
    const stopClick = (event: MouseEvent) => {
      if (!suppressClick.current) return
      event.preventDefault()
      event.stopPropagation()
      suppressClick.current = false
    }
    window.addEventListener('click', stopClick, true)
    return () => window.removeEventListener('click', stopClick, true)
  }, [])

  arrangeSlotsRef.current = pack.slots

  const endArrange = (commit: boolean) => {
    const drag = dragRef.current
    if (!drag) return
    detachArrange.current?.()
    detachArrange.current = null
    dragRef.current = null
    document.documentElement.classList.remove('olde-arranging')
    setDragBox(null)
    if (!drag.active) {
      suppressClick.current = false
      return
    }
    window.setTimeout(() => {
      suppressClick.current = false
    }, 400)
    if (!commit) {
      onArrangeRef.current?.(drag.origin)
      return
    }
    const next = arrangeKeysRef.current
    if (next.join('|') !== drag.origin.join('|')) onArrangeEndRef.current?.(next)
  }

  const onArrangePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!arrange || event.button !== 0 || dragRef.current) return
    const target = event.target
    if (!(target instanceof Element)) return
    if (target.closest('button, input, textarea, select, [contenteditable="true"], .olde-mosaic-tools, .olde-pic-remove')) {
      return
    }
    const unit = target.closest<HTMLElement>('.olde-wall-unit[data-wall-key]')
    if (!unit || !rootRef.current?.contains(unit)) return
    if (unit.classList.contains('is-exit') || unit.classList.contains('is-ghost')) return
    const id = unit.getAttribute('data-wall-key')
    if (!id || arrangeKeysRef.current.indexOf(id) < pinnedRef.current) return
    const rect = unit.getBoundingClientRect()
    dragRef.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      grabX: event.clientX - rect.left,
      grabY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      active: false,
      swapped: false,
      swapX: event.clientX,
      swapY: event.clientY,
      origin: arrangeKeysRef.current.slice(),
    }
    const onMove = (move: PointerEvent) => {
      const drag = dragRef.current
      if (!drag || move.pointerId !== drag.pointerId) return
      const dx = move.clientX - drag.startX
      const dy = move.clientY - drag.startY
      if (!drag.active) {
        if (dx * dx + dy * dy < 64) return
        drag.active = true
        suppressClick.current = true
        document.documentElement.classList.add('olde-arranging')
      }
      move.preventDefault()
      const root = rootRef.current
      if (!root) return
      const rootRect = root.getBoundingClientRect()
      setDragBox({
        id: drag.id,
        left: move.clientX - rootRect.left - drag.grabX,
        top: move.clientY - rootRect.top - drag.grabY,
        width: drag.width,
        height: drag.height,
      })
      if (drag.swapped) {
        const sx = move.clientX - drag.swapX
        const sy = move.clientY - drag.swapY
        if (sx * sx + sy * sy < 144) return
      }
      const to = oldeArrangeTargetIndex(
        arrangeSlotsRef.current,
        arrangeKeysRef.current,
        drag.id,
        move.clientX - rootRect.left,
        move.clientY - rootRect.top,
      )
      if (to == null || to < pinnedRef.current) return
      const from = arrangeKeysRef.current.indexOf(drag.id)
      if (from < 0 || from === to) return
      const next = moveOldeListItem(arrangeKeysRef.current, from, to)
      if (next === arrangeKeysRef.current) return
      drag.swapped = true
      drag.swapX = move.clientX
      drag.swapY = move.clientY
      onArrangeRef.current?.(next)
    }
    const onUp = (up: PointerEvent) => {
      const drag = dragRef.current
      if (drag && up.pointerId !== drag.pointerId) return
      endArrange(true)
    }
    const onKey = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== 'Escape') return
      keyEvent.preventDefault()
      endArrange(false)
    }
    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('keydown', onKey)
    detachArrange.current = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('keydown', onKey)
    }
  }

  const liveKeys = new Set(keys)
  const ghosts = exiting.filter(unit => !liveKeys.has(unit.key))
  const prevPack = prevKeysRef.current
  const lifting = new Set(raised)
  if (primedRef.current) {
    const prevIndex = new Map(prevPack.map((key, index) => [key, index]))
    keys.forEach((key, index) => {
      const was = prevIndex.get(key)
      if (was != null && index < was) lifting.add(key)
    })
  }

  return (
    <div
      ref={rootRef}
      className={`olde-wall-masonry${ready ? ' is-ready' : ''}${mode === 'music' ? ' is-music' : ''}${mode === 'amazon' ? ' is-amazon' : ''}${arrange ? ' is-arrange' : ''}${lockHeights ? ' is-locked' : ''}${dragBox ? ' is-dragging' : ''}`}
      style={{ height: pack.height }}
      onPointerDown={arrange ? onArrangePointerDown : undefined}
      onDragStart={arrange ? event => event.preventDefault() : undefined}
    >
      {items.map((item, index) => {
        const key = keys[index]
        const slot = slotByKey.get(key)
        const delay = entering.get(key)
        const held = dragBox?.id === key
        return (
          <div
            key={key}
            data-wall-key={key}
            className={`olde-wall-unit${delay != null ? ' is-enter' : ''}${held ? ' is-dragging' : ''}`}
            style={
              dead[key]
                ? { display: 'none' }
                : held
                  ? {
                      left: dragBox.left,
                      top: dragBox.top,
                      width: dragBox.width,
                      height: dragBox.height,
                      zIndex: 40,
                    }
                  : slot
                  ? {
                      left: slot.x,
                      top: slot.y,
                      width: slot.width,
                      height: slot.height,
                      ...(lifting.has(key) ? { zIndex: 24 } : {}),
                      ...((slot as { shelfNudge?: number }).shelfNudge
                        ? ({ '--shelf-nudge': `${(slot as { shelfNudge?: number }).shelfNudge}px` } as CSSProperties)
                        : {}),
                      ...(delay != null
                        ? ({ '--wall-stagger': `${delay}ms` } as CSSProperties)
                        : {}),
                    }
                  : undefined
            }
          >
            {item}
          </div>
        )
      })}
      {pack.ghosts.map(slot => (
        <div
          key={slot.key}
          className="olde-wall-unit is-ghost"
          aria-hidden="true"
          style={{ left: slot.x, top: slot.y, width: slot.width, height: slot.height }}
        >
          <div className="olde-wall-ghost" />
        </div>
      ))}
      {ghosts.map(unit => (
        <div
          key={`exit-${unit.key}`}
          data-wall-key={unit.key}
          className="olde-wall-unit is-exit"
          style={{
            ...unit.slot,
            ...({ '--wall-stagger': `${unit.delay}ms` } as CSSProperties),
          }}
        >
          {unit.node}
        </div>
      ))}
    </div>
  )
}
