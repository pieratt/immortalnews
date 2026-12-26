'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * One line of things that runs past the edge of the page. There is no
 * scroll bar: the line ends in two arrows that turn it a page at a
 * time. They appear only when there is more than fits. A swipe or a
 * sideways wheel still moves it.
 *
 * `track` names the element inside `children` that scrolls.
 */
export default function RowsCarousel({
  track,
  children,
}: {
  /** Selector of the scrolling line. */
  track: string
  children: ReactNode
}) {
  const host = useRef<HTMLDivElement>(null)
  const [can, setCan] = useState({ back: false, on: false })

  const line = () => host.current?.querySelector<HTMLElement>(track) ?? null

  useEffect(() => {
    const el = line()
    if (!el) return
    const read = () => {
      const back = el.scrollLeft > 1
      const on = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
      setCan(now => (now.back === back && now.on === on ? now : { back, on }))
    }
    read()
    el.addEventListener('scroll', read, { passive: true })
    const sized = new ResizeObserver(read)
    sized.observe(el)
    // A new sort or a removed thing changes how far the line runs.
    const changed = new MutationObserver(read)
    changed.observe(el, { childList: true })
    return () => {
      el.removeEventListener('scroll', read)
      sized.disconnect()
      changed.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track])

  const turn = (direction: 1 | -1) => {
    const el = line()
    if (!el) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollBy({ left: direction * el.clientWidth, behavior: still ? 'auto' : 'smooth' })
  }

  return (
    <div className="rows-carousel" ref={host}>
      <div className="rows-carousel-line">{children}</div>
      {can.back || can.on ? (
        <div className="rows-carousel-turn" role="group" aria-label="More">
          <button
            type="button"
            className="rows-word"
            aria-label="Back"
            disabled={!can.back}
            onClick={() => turn(-1)}
          >
            ←
          </button>
          <button
            type="button"
            className="rows-word"
            aria-label="Next"
            disabled={!can.on}
            onClick={() => turn(1)}
          >
            →
          </button>
        </div>
      ) : null}
    </div>
  )
}
