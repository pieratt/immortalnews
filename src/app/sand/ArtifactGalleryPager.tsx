'use client'

import { Children, useEffect, useRef, useState, type ReactNode } from 'react'

const INITIAL_ROWS = 3
const MORE_ROWS = 10

export default function ArtifactGalleryPager({ children }: { children: ReactNode }) {
  const gridRef = useRef<HTMLDivElement>(null)
  const [rows, setRows] = useState(INITIAL_ROWS)
  const [columns, setColumns] = useState(1)
  const items = Children.toArray(children)

  useEffect(() => {
    const grid = gridRef.current
    if (!grid) return

    const measure = () => {
      const template = window.getComputedStyle(grid).gridTemplateColumns
      setColumns(Math.max(1, template.split(' ').filter(Boolean).length))
    }

    measure()
    const resizeObserver = new ResizeObserver(measure)
    resizeObserver.observe(grid)
    return () => {
      resizeObserver.disconnect()
    }
  }, [])

  const visibleCount = rows * columns
  const hasMore = items.length > visibleCount

  return (
    <div className={`sand-gallery-pager${hasMore ? ' has-more' : ''}`}>
      <div
        ref={gridRef}
        className="sand-profile-gallery"
      >
        {items.slice(0, visibleCount)}
      </div>
      {hasMore && (
        <>
          <span className="sand-gallery-fade" aria-hidden="true" />
          <button
            type="button"
            className="sand-gallery-more"
            onClick={() => setRows(value => value + MORE_ROWS)}
          >
            Show more
          </button>
        </>
      )}
    </div>
  )
}
