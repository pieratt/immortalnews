'use client'

import { useEffect, useRef, useState, type CSSProperties, type TouchEvent } from 'react'
import { artifactRenderUrl } from '@/lib/artifactRender'
import type { ReactionCounts } from '@/lib/sandReactions'
import { ProfileArtifactCardMeta } from './ProfileArtifactCard'

export type SandHomeCarouselItem = {
  artifactId: string
  revisionId: string
  href: string
  title: string
  typeLabel: string
  byline: string
  profileHref: string
  avatarSrc: string | null
  aura: string
  when: string
  canDelete: boolean
  canHide: boolean
  hiddenFromHome: boolean
  reactions: ReactionCounts
}

/** Slots rendered around the centered card — ±1 peek, ±2 preload offscreen. */
const SLOT_OFFSETS = [-2, -1, 0, 1, 2]

function mod(value: number, size: number) {
  return ((value % size) + size) % size
}

/**
 * Featured postcard carousel on the front page.
 *
 * Every slide is the LIVE object document (the same render-route iframe the
 * object page uses), so clicking the centered card flips it — the postcard's
 * own stack script handles the turn, no bridge needed. Side cards wear a
 * transparent veil that shifts the carousel to them instead.
 *
 * Infinite forward loop with no rewind: `current` is an unbounded index and
 * each slot is keyed by its absolute position, so advancing re-offsets the
 * surviving slots (they glide one step) while the far edge unmounts and a
 * fresh slot mounts already in place. Item lookup wraps with modulo, so the
 * sequence just keeps going in the same direction past the end.
 */
export default function SandHomeCarousel({ items }: { items: SandHomeCarouselItem[] }) {
  const [current, setCurrent] = useState(0)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const count = items.length

  // Swipes that begin ON the centered card land inside its sandboxed iframe,
  // which swallows the touch — so the postcard's own stack script detects the
  // gesture and forwards it here as a sand:postcard-swipe message.
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      const data = event.data as { type?: string; direction?: string } | null
      if (!data || data.type !== 'sand:postcard-swipe') return
      // The card script also reports up/down (for the vertical /stack page).
      if (data.direction !== 'left' && data.direction !== 'right') return
      setCurrent(value => value + (data.direction === 'left' ? 1 : -1))
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  if (count === 0) return null

  const offsets = count === 1 ? [0] : SLOT_OFFSETS
  const active = items[mod(current, count)]

  // Swipes that begin on the side veils (or the strip's dead space) never
  // reach an iframe, so plain touch handlers on the track cover them. A tap
  // stays a veil click — real swipe movement suppresses the synthetic click.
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
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    setCurrent(value => value + (dx < 0 ? 1 : -1))
  }

  return (
    <section className="sand-hero-carousel" aria-label="Featured postcards">
      <div
        className="sand-hero-carousel-track"
        onTouchStart={onTrackTouchStart}
        onTouchEnd={onTrackTouchEnd}
      >
        {offsets.map(offset => {
          const slot = current + offset
          const item = items[mod(slot, count)]
          return (
            <div
              key={slot}
              className={`sand-hero-slide${offset === 0 ? ' is-center' : ''}`}
              // Overlapping pile: center on top, then ±1, then the edges.
              style={{ '--slide-offset': offset, zIndex: 10 - Math.abs(offset) } as CSSProperties}
            >
              <iframe
                className="sand-hero-slide-frame"
                src={artifactRenderUrl(item.artifactId, item.revisionId)}
                title={item.title}
                tabIndex={-1}
                sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
                scrolling="no"
              />
              {offset !== 0 && (
                <button
                  type="button"
                  className="sand-hero-slide-veil"
                  aria-label={`Show ${item.title}`}
                  onClick={() => setCurrent(slot)}
                />
              )}
            </div>
          )
        })}
      </div>
      <div className="sand-hero-meta" key={`${active.artifactId}:${mod(current, count)}`}>
        <ProfileArtifactCardMeta
          href={active.href}
          title={active.title}
          typeLabel={active.typeLabel}
          // Hero row shows only @user + tools (avatar/title/time are CSS-hidden
          // or omitted) — the card itself is the title.
          when=""
          byline={active.byline}
          artifactId={active.artifactId}
          postType="postcard"
          profileHref={active.profileHref}
          avatar={(
            <span
              className="public-feed-avatar"
              aria-hidden="true"
              style={{ background: active.aura }}
            >
              {active.avatarSrc && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={active.avatarSrc} alt="" loading="lazy" />
              )}
            </span>
          )}
          canDelete={active.canDelete}
          canHide={active.canHide}
          hiddenFromHome={active.hiddenFromHome}
          reactions={active.reactions}
        />
      </div>
    </section>
  )
}
