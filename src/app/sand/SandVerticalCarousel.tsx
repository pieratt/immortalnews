'use client'

import { useEffect, useRef, useState, type CSSProperties, type TouchEvent } from 'react'
import { artifactRenderUrl } from '@/lib/artifactRender'
import { ProfileArtifactCardMeta } from './ProfileArtifactCard'
import type { SandHomeCarouselItem } from './SandHomeCarousel'

/** Slots rendered around the centered card — ±1 peek, ±2 preload offscreen. */
const SLOT_OFFSETS = [-2, -1, 0, 1, 2]

/** Wheel travel that equals one card step; the lock absorbs momentum tails. */
const WHEEL_STEP_DELTA = 60
const WHEEL_LOCK_MS = 680

function mod(value: number, size: number) {
  return ((value % size) + size) % size
}

/**
 * Vertical twin of SandHomeCarousel (the /stack test pages).
 *
 * Identical mechanics — live render-route iframes, unbounded `current` index,
 * slots keyed by absolute position so survivors glide one step while edge
 * slots mount/unmount in place — sliding along Y instead of X. With `loop`
 * (default) item lookup wraps modulo for a seamless cycle; without it the
 * stack clamps at both ends: nothing renders above the first card, and past
 * the last card wheel/scroll hands off to the page so the content below
 * (front page: members grid + footer) draws up naturally.
 *
 * The feed has a top: cards already seen (above the center) fade to a
 * whisper so masthead/profile chrome can float over them. Prev/next clicks
 * land on two track-level hit zones confined to the card column and stacked
 * ABOVE the slides, so the center iframe's transparent shadow/flip bleed
 * can never swallow them. The centered card itself stays a live iframe
 * (click flips it). Wheel and touch both drive the stack; gestures that
 * begin ON the centered card are forwarded out of its sandboxed iframe by
 * the postcard's own stack script (sand:postcard-swipe / -wheel messages).
 */
export default function SandVerticalCarousel({
  items,
  loop = true,
}: {
  items: SandHomeCarouselItem[]
  loop?: boolean
}) {
  const [current, setCurrent] = useState(0)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const currentRef = useRef(0)
  const wheelAcc = useRef(0)
  const wheelLockUntil = useRef(0)
  const count = items.length
  currentRef.current = current

  function stepBy(dir: number) {
    setCurrent(value => {
      const next = value + dir
      return loop ? next : Math.max(0, Math.min(count - 1, next))
    })
  }

  // Ask the centered card's own document to turn over — the flip lives in
  // the postcard's stack script, which listens for this message.
  function flipCenter() {
    const frame = trackRef.current?.querySelector<HTMLIFrameElement>('.sand-vstack-slide.is-center iframe')
    frame?.contentWindow?.postMessage({ type: 'sand:postcard-flip' }, '*')
  }

  // One wheel impulse = one card. Returns 'pass' when the gesture should
  // scroll the page instead (already scrolled down, or clamped at an end).
  function wheelStep(deltaY: number): 'consumed' | 'pass' {
    if (window.scrollY > 8) return 'pass'
    const dir = deltaY > 0 ? 1 : -1
    if (!loop) {
      const cur = currentRef.current
      if ((dir > 0 && cur >= count - 1) || (dir < 0 && cur <= 0)) return 'pass'
    }
    const now = Date.now()
    if (now < wheelLockUntil.current) return 'consumed'
    if (Math.sign(wheelAcc.current) !== Math.sign(deltaY)) wheelAcc.current = 0
    wheelAcc.current += deltaY
    if (Math.abs(wheelAcc.current) < WHEEL_STEP_DELTA) return 'consumed'
    wheelAcc.current = 0
    wheelLockUntil.current = now + WHEEL_LOCK_MS
    stepBy(dir)
    return 'consumed'
  }

  // Gestures that begin ON the centered card land inside its sandboxed
  // iframe — the postcard's own stack script forwards them as messages.
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      const data = event.data as { type?: string; direction?: string; delta?: number; key?: string } | null
      if (!data) return
      if (data.type === 'sand:postcard-swipe') {
        if (data.direction !== 'up' && data.direction !== 'down') return
        stepBy(data.direction === 'up' ? 1 : -1)
      }
      if (data.type === 'sand:postcard-wheel' && typeof data.delta === 'number') {
        // Hovering the card, the iframe swallowed the native wheel — when
        // the stack is done with it, replay it as page scroll by hand.
        if (wheelStep(data.delta) === 'pass') window.scrollBy(0, data.delta)
      }
      if (data.type === 'sand:postcard-key') {
        // Arrow keys pressed while focus sits INSIDE a card iframe: the card
        // handles left/right (flip) itself and forwards up/down here.
        if (data.key === 'ArrowUp') stepBy(-1)
        if (data.key === 'ArrowDown') stepBy(1)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, loop])

  // Arrow keys on the page itself: up/down cycle the stack, left/right flip
  // the focused card (relayed into its iframe).
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const key = event.key
      if (key !== 'ArrowUp' && key !== 'ArrowDown' && key !== 'ArrowLeft' && key !== 'ArrowRight') return
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      event.preventDefault()
      if (key === 'ArrowUp') stepBy(-1)
      else if (key === 'ArrowDown') stepBy(1)
      else flipCenter()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, loop])

  // Wheel over the track (zones, gaps, side space). Needs a native
  // passive:false listener — React's onWheel can't preventDefault.
  useEffect(() => {
    const node = trackRef.current
    if (!node) return
    function onWheel(event: WheelEvent) {
      if (wheelStep(event.deltaY) === 'consumed') event.preventDefault()
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, loop])

  if (count === 0) return null

  const offsets = count === 1 ? [0] : SLOT_OFFSETS
  const atStart = !loop && current <= 0
  const atEnd = !loop && current >= count - 1
  const prevItem = items[mod(current - 1, count)]
  const nextItem = items[mod(current + 1, count)]

  function onTrackTouchStart(event: TouchEvent<HTMLDivElement>) {
    touchStart.current = event.touches.length === 1
      ? { x: event.touches[0].clientX, y: event.touches[0].clientY }
      : null
  }

  function onTrackTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStart.current
    touchStart.current = null
    if (!start) return
    const dx = event.changedTouches[0].clientX - start.x
    const dy = event.changedTouches[0].clientY - start.y
    if (Math.abs(dy) < 44 || Math.abs(dy) < Math.abs(dx) * 1.5) return
    stepBy(dy < 0 ? 1 : -1)
  }

  return (
    <section className="sand-vstack" aria-label="Postcard stack">
      <div
        ref={trackRef}
        className="sand-vstack-track"
        onTouchStart={onTrackTouchStart}
        onTouchEnd={onTrackTouchEnd}
      >
        {offsets.map(offset => {
          const slot = current + offset
          // Clamped stack: nothing above the first card or below the last.
          if (!loop && (slot < 0 || slot >= count)) return null
          const item = items[loop ? mod(slot, count) : slot]
          const state = offset === 0
            ? ' is-center'
            : offset === -1
              ? ' is-past'
              : offset < -1 ? ' is-far' : ''
          return (
            <div
              key={slot}
              className={`sand-vstack-slide${state}`}
              style={{ '--slide-offset': offset, zIndex: 10 - Math.abs(offset) } as CSSProperties}
            >
              <iframe
                className="sand-hero-slide-frame"
                src={artifactRenderUrl(item.artifactId, item.revisionId, { tilt: 'soft' })}
                title={item.title}
                tabIndex={-1}
                sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
                scrolling="no"
              />
              {/* Each card carries its own attribution row, riding along on
                  every glide and dimming with the slide. Only the centered
                  one is interactive (the next zone starts below this band). */}
              <div className="sand-hero-meta sand-vstack-meta">
                <ProfileArtifactCardMeta
                  href={item.href}
                  title={item.title}
                  typeLabel={item.typeLabel}
                  when=""
                  byline={item.byline}
                  artifactId={item.artifactId}
                  postType="postcard"
                  profileHref={item.profileHref}
                  avatar={(
                    <span
                      className="public-feed-avatar"
                      aria-hidden="true"
                      style={{ background: item.aura }}
                    >
                      {item.avatarSrc && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.avatarSrc} alt="" loading="lazy" />
                      )}
                    </span>
                  )}
                  canDelete={item.canDelete}
                  canHide={item.canHide}
                  hiddenFromHome={item.hiddenFromHome}
                  reactions={item.reactions}
                />
              </div>
            </div>
          )
        })}
        {count > 1 && !atStart && (
          <button
            type="button"
            className="sand-vstack-zone is-prev"
            aria-label={`Show ${prevItem.title}`}
            onClick={() => stepBy(-1)}
          />
        )}
        {count > 1 && !atEnd && (
          <button
            type="button"
            className="sand-vstack-zone is-next"
            aria-label={`Show ${nextItem.title}`}
            onClick={() => stepBy(1)}
          />
        )}
        {/* Circular up/down steppers just outside the column's right rule. */}
        {count > 1 && (
          <div className="sand-vstack-arrows">
            <button
              type="button"
              aria-label="Previous card"
              disabled={atStart}
              onClick={() => stepBy(-1)}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path d="M8 12.5v-9M3.8 7.7 8 3.5l4.2 4.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <button
              type="button"
              aria-label="Next card"
              disabled={atEnd}
              onClick={() => stepBy(1)}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path d="M8 3.5v9M3.8 8.3 8 12.5l4.2-4.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
