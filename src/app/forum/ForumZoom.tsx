'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

const ZOOMABLE = '.forum-md-image, .forum-embed-image img, .forum-tweet-photos img'

/**
 * Click a picture in a post to see it at full size. One listener for the
 * whole forum, so every image is covered wherever it is drawn. Esc, or a
 * click anywhere, puts it away.
 */
export default function ForumZoom() {
  const [shown, setShown] = useState<{ src: string; alt: string } | null>(null)

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const target = event.target as Element | null
      const image = target?.closest?.(ZOOMABLE) as HTMLImageElement | null
      if (!image || !image.closest('.forum-board')) return
      // A picture the author made into a link still goes where it points.
      const link = image.closest('a')
      if (link && !link.classList.contains('forum-embed-image')) return
      event.preventDefault()
      setShown({ src: image.currentSrc || image.src, alt: image.alt })
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  useEffect(() => {
    if (!shown) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShown(null)
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.documentElement.style.overflow = overflow
    }
  }, [shown])

  if (!shown) return null
  return createPortal(
    <div
      className="forum-zoom"
      role="dialog"
      aria-modal="true"
      aria-label="Image, full size"
      onClick={() => setShown(null)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={shown.src} alt={shown.alt} />
    </div>,
    document.body,
  )
}
