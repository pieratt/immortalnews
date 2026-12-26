'use client'

import { Fragment, useLayoutEffect, useRef } from 'react'
import Link from 'next/link'
import { SHELF_LABEL, shelfHref, type ShelfKind } from '@/lib/shelfShared'

/**
 * The shelf names in a head. They keep the pressed type (half height)
 * and stretch sideways by one shared amount, from the center of each
 * word, until the row meets both edges of the covers. A resize does
 * it again.
 */
export default function PosterShelves({
  base,
  current,
  kinds,
}: {
  base: string
  current: ShelfKind | null
  kinds: readonly ShelfKind[]
}) {
  const row = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const nav = row.current
    if (!nav) return

    const fit = () => {
      const links = [...nav.querySelectorAll<HTMLAnchorElement>(':scope > .poster-shelf')]
      const bars = [...nav.querySelectorAll<HTMLElement>(':scope > .poster-shelf-bar')]
      const words = links.map(link => link.querySelector<HTMLElement>('.poster-shelf-type'))
      if (!links.length || words.some(word => !word)) return

      const style = getComputedStyle(nav)
      const gap = parseFloat(style.columnGap) || 0
      const pad = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)
      const pieces = links.length + bars.length
      const natural = words.map(word => word!.offsetWidth)
      const sum = natural.reduce((total, width) => total + width, 0)
      const barsWidth = bars.reduce((total, bar) => total + bar.offsetWidth, 0)
      // The bars keep their own width. The words stretch through whatever is left.
      const available = nav.clientWidth - pad - barsWidth - gap * Math.max(pieces - 1, 0)
      if (sum <= 0 || available <= 0) return

      const scale = available / sum
      let used = 0
      links.forEach((link, index) => {
        const last = index === links.length - 1
        const width = last ? available - used : Math.round(natural[index] * scale)
        used += width
        link.style.width = `${width}px`
        words[index]!.style.transformOrigin = 'center 84%'
        words[index]!.style.transform = `scaleX(${width / natural[index]}) scaleY(0.5)`
      })
    }

    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(nav)
    document.fonts?.ready.then(() => {
      if (nav.isConnected) fit()
    })
    return () => observer.disconnect()
  }, [base, current, kinds])

  return (
    <nav className="poster-shelves" aria-label="Shelves" ref={row}>
      {kinds.map((kind, index) => (
        <Fragment key={kind}>
          {index > 0 ? (
            <span className="poster-shelf-bar" aria-hidden="true">
              <span className="poster-shelf-type">|</span>
            </span>
          ) : null}
          <Link
            href={shelfHref(base, kind)}
            className={`poster-shelf${current === kind ? ' is-on' : ''}`}
            aria-current={current === kind ? 'page' : undefined}
          >
            <span className="poster-shelf-type">{SHELF_LABEL[kind]}</span>
          </Link>
        </Fragment>
      ))}
    </nav>
  )
}
