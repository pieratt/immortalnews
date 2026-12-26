'use client'

import { Children, useEffect, useRef, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'

/**
 * Left-nav list with a demure previous/next object walker. The full list
 * always remains visible; arrows navigate through individual rows and the
 * fraction reports the active object's position.
 */
export default function NavListPager({
  label,
  ariaLabel,
  children,
}: {
  label: string
  ariaLabel?: string
  children: ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const navRef = useRef<HTMLElement>(null)
  const items = Children.toArray(children)
  const [activeIndex, setActiveIndex] = useState(-1)

  useEffect(() => {
    const links = Array.from(
      navRef.current?.querySelectorAll<HTMLAnchorElement>('a.public-feed-row-hit') || [],
    )
    setActiveIndex(links.findIndex(link => new URL(link.href).pathname === pathname))
  }, [items.length, pathname])

  function step(delta: number) {
    const links = Array.from(
      navRef.current?.querySelectorAll<HTMLAnchorElement>('a.public-feed-row-hit') || [],
    )
    if (!links.length) return
    const current = links.findIndex(link => new URL(link.href).pathname === pathname)
    const next = current < 0
      ? delta > 0 ? 0 : links.length - 1
      : ((current + delta) % links.length + links.length) % links.length
    const target = new URL(links[next].href)
    setActiveIndex(next)
    router.push(`${target.pathname}${target.search}${target.hash}`)
  }

  return (
    <nav ref={navRef} aria-label={ariaLabel || label}>
      <div className="public-projects-label">
        <span>{label}</span>
        <span className="sand-nav-pager">
          <button type="button" onClick={() => step(-1)} disabled={!items.length} aria-label="Previous object" title="Previous object">
            &lt;
          </button>
          <b>{activeIndex >= 0 ? activeIndex + 1 : '—'}<i aria-hidden="true">/</i>{items.length}</b>
          <button type="button" onClick={() => step(1)} disabled={!items.length} aria-label="Next object" title="Next object">
            &gt;
          </button>
        </span>
      </div>
      {items}
      {items.length === 0 && <p className="things-profile-empty">Nothing public yet.</p>}
    </nav>
  )
}
