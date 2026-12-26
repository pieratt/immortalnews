'use client'

import {
  Children,
  isValidElement,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { oldeMemberGridSlots, type OldeMemberSlot } from './oldeMembersGrid'
import { oldeWindowCount } from './oldeWindowStack'

const EXIT_MS = 740
const TILT_MAX = 8

function memberFace(card: HTMLElement) {
  return card.querySelector('.olde-user-card') as HTMLElement | null
}

function clearMemberTilt(card: HTMLElement) {
  const face = memberFace(card)
  if (!face) return
  face.style.removeProperty('--olde-tilt-x')
  face.style.removeProperty('--olde-tilt-y')
}

/** Marble under the center: the side under the pointer presses away, the far side rises. */
function paintMemberTilt(card: HTMLElement, clientX: number, clientY: number) {
  const face = memberFace(card)
  if (!face) return
  const rect = card.getBoundingClientRect()
  if (rect.width < 1 || rect.height < 1) return
  const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1))
  const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1))
  face.style.setProperty('--olde-tilt-x', `${(-ny * TILT_MAX).toFixed(2)}deg`)
  face.style.setProperty('--olde-tilt-y', `${(nx * TILT_MAX).toFixed(2)}deg`)
}

function cardTitle(child: ReactNode) {
  if (!isValidElement(child)) return 'Member'
  const label = (child.props as { 'aria-label'?: unknown })['aria-label']
  if (typeof label !== 'string' || !label.trim()) return 'Member'
  if (label === 'Waiting to be invited') return 'Waiting'
  return label
}

function cardId(child: ReactNode, index: number) {
  if (isValidElement(child) && child.key != null) return `member-${String(child.key)}`
  return `member-${index}`
}

function FlatMemberCard({
  slot,
  zIndex,
  label,
  delay,
  onFocus,
  children,
}: {
  slot: OldeMemberSlot
  zIndex: number
  label: string
  delay: number
  onFocus: () => void
  children: ReactNode
}) {
  const router = useRouter()
  const [pos, setPos] = useState({ x: slot.x, y: slot.y })
  const [dragging, setDragging] = useState(false)
  const [homing, setHoming] = useState(false)
  const [tilting, setTilting] = useState(false)
  const owned = useRef(false)
  const moved = useRef(false)
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null)
  const homeTimer = useRef<number | null>(null)

  useEffect(() => {
    if (owned.current) return
    setPos({ x: slot.x, y: slot.y })
  }, [slot.x, slot.y])

  useEffect(() => () => {
    if (homeTimer.current) window.clearTimeout(homeTimer.current)
  }, [])

  const displaced = () => owned.current && Math.hypot(pos.x - slot.x, pos.y - slot.y) > 3

  const returnHome = () => {
    if (homeTimer.current) window.clearTimeout(homeTimer.current)
    homeTimer.current = null
    owned.current = false
    setHoming(true)
    window.requestAnimationFrame(() => {
      setPos({ x: slot.x, y: slot.y })
    })
    window.setTimeout(() => setHoming(false), 540)
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    onFocus()
    moved.current = false
    drag.current = { sx: event.clientX, sy: event.clientY, ox: pos.x, oy: pos.y }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current) {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      paintMemberTilt(event.currentTarget, event.clientX, event.clientY)
      setTilting(true)
      return
    }
    const dx = event.clientX - current.sx
    const dy = event.clientY - current.sy
    if (!moved.current && Math.hypot(dx, dy) < 5) {
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        paintMemberTilt(event.currentTarget, event.clientX, event.clientY)
        setTilting(true)
      }
      return
    }
    if (!moved.current) {
      moved.current = true
      owned.current = true
      setDragging(true)
      setTilting(false)
      clearMemberTilt(event.currentTarget)
    }
    setPos({ x: current.ox + dx, y: Math.max(0, current.oy + dy) })
  }

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    drag.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return (
    <div
      className={`olde-members-card${dragging ? ' is-dragging' : ''}${homing ? ' is-homing' : ''}${tilting ? ' is-tilting' : ''}`}
      role="group"
      aria-label={label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={event => {
        setTilting(false)
        clearMemberTilt(event.currentTarget)
      }}
      onClickCapture={event => {
        if (moved.current) {
          event.preventDefault()
          event.stopPropagation()
          moved.current = false
          return
        }
        if (!displaced()) return
        event.preventDefault()
        event.stopPropagation()
        if (event.detail !== 1) return
        const anchor = event.currentTarget.querySelector('a')
        const href = anchor instanceof HTMLAnchorElement ? anchor.getAttribute('href') : null
        if (!href) return
        if (homeTimer.current) window.clearTimeout(homeTimer.current)
        homeTimer.current = window.setTimeout(() => {
          homeTimer.current = null
          router.push(href)
        }, 280)
      }}
      onDoubleClick={(event: ReactMouseEvent<HTMLDivElement>) => {
        if (!displaced()) return
        event.preventDefault()
        event.stopPropagation()
        returnHome()
      }}
      onTransitionEnd={event => {
        if (!homing) return
        if (event.target !== event.currentTarget) return
        if (event.propertyName !== 'left' && event.propertyName !== 'top') return
        setHoming(false)
      }}
      style={{
        left: pos.x,
        top: pos.y,
        width: slot.w,
        height: slot.h,
        zIndex: tilting && !dragging ? zIndex + 30 : zIndex,
        transitionDelay: homing || dragging ? '0ms' : `${delay}ms`,
      }}
    >
      {children}
    </div>
  )
}

/**
 * The members grid as flat cards over a blurred feed.
 * Clicking the blur, or Escape when no other window is in front, closes it.
 */
export default function OldeMembersLayer({
  open,
  onClose,
  children,
}: {
  open: boolean
  onClose: () => void
  children: ReactNode
}) {
  const cards = Children.toArray(children)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [on, setOn] = useState(false)
  const [slots, setSlots] = useState<OldeMemberSlot[]>([])
  const [order, setOrder] = useState<string[]>([])

  useEffect(() => {
    if (open) {
      setHost((document.querySelector('.olde') as HTMLElement | null) ?? document.body)
      return
    }
    setOn(false)
    const done = window.setTimeout(() => setHost(null), EXIT_MS)
    return () => window.clearTimeout(done)
  }, [open])

  useEffect(() => {
    if (!open || !host || !slots.length) return
    let inner = 0
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => setOn(true))
    })
    return () => {
      window.cancelAnimationFrame(outer)
      window.cancelAnimationFrame(inner)
    }
  }, [open, host, slots.length])

  useEffect(() => {
    if (!host) return
    const measure = () => {
      setSlots(oldeMemberGridSlots(cards.length, window.innerWidth, window.innerHeight))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [host, cards.length])

  useEffect(() => {
    if (!open) return
    setOrder(cards.map((child, index) => cardId(child, index)))
  }, [open, cards.length])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (event.defaultPrevented) return
      if (oldeWindowCount() > 0) return
      event.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!host) return null

  const front = (id: string) => {
    setOrder(current => (current[current.length - 1] === id ? current : [...current.filter(item => item !== id), id]))
  }

  return createPortal(
    <div className={`olde-members-layer${on ? ' is-on' : ''}`} role="presentation">
      <div
        className="olde-members-blur"
        onMouseDown={event => {
          if (event.button !== 0) return
          if (event.target !== event.currentTarget) return
          onClose()
        }}
        role="presentation"
      />
      {cards.map((child, index) => {
        const id = cardId(child, index)
        const slot = slots[index]
        if (!slot) return null
        const z = 20 + Math.max(0, order.indexOf(id))
        return (
          <FlatMemberCard
            key={id}
            slot={slot}
            zIndex={z}
            label={cardTitle(child)}
            delay={Math.min(index, 9) * 36}
            onFocus={() => front(id)}
          >
            {child}
          </FlatMemberCard>
        )
      })}
    </div>,
    host,
  )
}
