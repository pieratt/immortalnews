'use client'

import { useEffect, useRef } from 'react'

/**
 * 1px sentinel placed at the very top of the scrolling left column. The
 * masthead below it is sticky; once this sentinel scrolls out of view the
 * column gets `.is-condensed`, which collapses the masthead into a slim bar.
 */
export default function MastheadShrink() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const sentinel = ref.current
    const scrollRoot = sentinel?.closest('.sand-projects-scroll')
      || sentinel?.closest('.public-thing-projects')
    const column = sentinel?.closest('.public-thing-projects')
    if (!sentinel || !scrollRoot || !column) return
    const observer = new IntersectionObserver(
      ([entry]) => column.classList.toggle('is-condensed', !entry.isIntersecting),
      { root: scrollRoot, threshold: 0 },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [])

  return <div ref={ref} aria-hidden="true" style={{ height: 1, flex: 'none', marginBottom: -1 }} />
}
