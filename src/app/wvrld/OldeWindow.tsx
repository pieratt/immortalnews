'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Window from '@/components/desktop/Window'
import { getWindowPosition, updateWindowPosition, type WindowLayout } from '@/lib/windowLayout'
import {
  bringOldeWindowFront,
  oldeWindowZ,
  registerOldeWindow,
  subscribeOldeWindows,
  updateOldeWindow,
} from './oldeWindowStack'

function defaultPlace(size: { w: number; h: number }, cascade: number): WindowLayout {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const w = Math.min(size.w, Math.max(280, vw - 48))
  const h = Math.min(size.h, Math.max(160, vh - 80))
  const x = Math.max(24, Math.round((vw - w) / 2) + cascade * 32)
  const y = Math.max(188, Math.round(vh * 0.18) + cascade * 32)
  return { x, y, w, h, collapsed: false }
}

/** Lower-right of the viewport, clear of the corner menu. */
function lowerRightPlace(size: { w: number; h: number }): WindowLayout {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const marginRight = 92
  const marginBottom = 78
  const w = Math.min(size.w, Math.max(300, vw - marginRight - 28))
  const h = Math.min(size.h, Math.max(280, vh - marginBottom - 96))
  const x = Math.max(16, vw - w - marginRight)
  const y = Math.max(88, vh - h - marginBottom)
  return { x, y, w, h, collapsed: false }
}

/** The middle of the viewport; each step of `cascade` sits a little down and right of it. */
function centeredPlace(size: { w: number; h: number }, cascade = 0, toward?: 'right'): WindowLayout {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const w = Math.min(size.w, Math.max(280, vw - 48))
  const h = Math.min(size.h, Math.max(160, vh - 48))
  // Toward the right: half way between the middle and the right edge.
  const middle = toward === 'right' ? Math.round(((vw - w) / 2 + (vw - w)) / 2) : Math.round((vw - w) / 2)
  const x = Math.max(16, Math.min(vw - w - 16, middle + cascade * 28))
  const y = Math.max(16, Math.min(vh - h - 16, Math.round((vh - h) / 2) + cascade * 28))
  return { x, y, w, h, collapsed: false }
}

/**
 * Shared desktop Window for About, Settings, and Add: drag, resize,
 * ratio memory, user-owned no-clamp. ESC closes the topmost.
 */
export default function OldeWindow({
  id,
  title,
  open,
  onClose,
  children,
  defaultSize = { w: 560, h: 480 },
  autoHeight,
  cascade = 0,
  centered = false,
  toward,
  anchor,
  className = 'olde-window',
  ariaLabel,
}: {
  id: string
  title: ReactNode
  open: boolean
  onClose: () => void
  children: ReactNode
  defaultSize?: { w: number; h: number }
  autoHeight?: boolean
  cascade?: number
  /** Sit in the middle of the viewport. Ignores a remembered place. */
  centered?: boolean
  /** With `centered`: sit half way from the middle to this side instead. */
  toward?: 'right'
  /** Fixed corner. Ignores a remembered place. */
  anchor?: 'lower-right'
  className?: string
  /** Dialog name when the title bar is not plain text. */
  ariaLabel?: string
}) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const sizeW = defaultSize.w
  const sizeH = defaultSize.h
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [ready, setReady] = useState(false)
  const [place, setPlace] = useState<WindowLayout | null>(null)
  const [saved, setSaved] = useState(false)
  const [settled, setSettled] = useState(false)
  const [resting, setResting] = useState(false)
  const [, bump] = useState(0)

  useEffect(() => subscribeOldeWindows(() => bump(n => n + 1)), [])

  useEffect(() => {
    if (!open) {
      setResting(false)
      setSettled(false)
      return
    }
    if (!ready || !settled) return
    let cancelInner = () => {}
    const outer = requestAnimationFrame(() => {
      const inner = requestAnimationFrame(() => setResting(true))
      cancelInner = () => cancelAnimationFrame(inner)
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelInner()
    }
  }, [open, ready, settled])

  useEffect(() => {
    if (!open || !ready || settled) return
    const el = document.querySelector(`[data-window-id="${CSS.escape(id)}"]`)
    if (!(el instanceof HTMLElement)) return
    let used = false
    let origin: { x: number; y: number } | null = null
    const settle = () => {
      setSettled(true)
      setResting(true)
    }
    const onEnter = () => { used = true }
    const onLeave = () => { if (used) settle() }
    const onDown = (event: PointerEvent) => {
      used = true
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('.wvrld-window-bar') && !target.closest('[data-close], button, a, input, textarea')) {
        origin = { x: event.clientX, y: event.clientY }
      }
    }
    const onUp = (event: PointerEvent) => {
      if (!origin) return
      const moved = Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 6
      origin = null
      if (moved) settle()
    }
    el.addEventListener('pointerenter', onEnter)
    el.addEventListener('pointerleave', onLeave)
    el.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    return () => {
      el.removeEventListener('pointerenter', onEnter)
      el.removeEventListener('pointerleave', onLeave)
      el.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
    }
  }, [open, ready, settled, id])

  useEffect(() => {
    if (!open) {
      setReady(false)
      setPlace(null)
      return
    }
    const pinned = centered || anchor === 'lower-right'
    const stored = pinned ? undefined : getWindowPosition(id)
    setSaved(Boolean(stored))
    const fresh = anchor === 'lower-right'
      ? lowerRightPlace({ w: sizeW, h: sizeH })
      : centered
        ? centeredPlace({ w: sizeW, h: sizeH }, cascade, toward)
        : defaultPlace({ w: sizeW, h: sizeH }, cascade)
    setPlace(stored ?? fresh)
    setHost((document.querySelector('.olde') as HTMLElement | null) ?? document.body)
    setReady(true)
    return registerOldeWindow({
      id,
      close: () => closeRef.current(),
      locked: false,
    })
  }, [open, id, sizeW, sizeH, cascade, centered, toward, anchor])

  useEffect(() => {
    if (!open) return
    updateOldeWindow(id, { close: () => closeRef.current(), locked: false })
  }, [open, id])

  if (!open || !ready || !host || !place) return null

  return createPortal(
    <Window
      id={id}
      className={`${className}${resting ? ' is-settled' : ''}`}
      title={title}
      ariaLabel={ariaLabel}
      zIndex={oldeWindowZ(id)}
      onFocus={() => bringOldeWindowFront(id)}
      onClose={onClose}
      onLayoutChange={layout => updateWindowPosition(id, layout)}
      defaultPosition={{ x: place.x, y: place.y }}
      defaultSize={{ w: place.w, h: place.h }}
      // A centred window keeps its set height unless it asks to fit what is in it.
      autoHeight={anchor === 'lower-right' ? false : centered ? (autoHeight ?? false) : (autoHeight ?? !saved)}
      persistLayout={!centered && anchor !== 'lower-right'}
      hideCollapseToggle
      idleFill={0.3}
    >
      {children}
    </Window>,
    host,
  )
}
