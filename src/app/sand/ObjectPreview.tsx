'use client'

import Link from 'next/link'
import { useState, type CSSProperties } from 'react'

/**
 * Object footprint inside a chat bubble — square cover.
 * Headline + type label bottom-left; stacked preview thumbs top-right
 * (far-right tile is on top). Hovering a tile brings it forward.
 */
export default function ObjectPreview({
  href,
  title,
  typeLabel,
  imageUrl,
  imageUrls,
}: {
  href: string
  title: string
  /** Object type shown under the headline (Moodboard, Primer, …). */
  typeLabel?: string | null
  /** @deprecated Prefer imageUrls. */
  imageUrl?: string | null
  /** Up to five images from the published object. */
  imageUrls?: string[] | null
}) {
  const images = (imageUrls?.length
    ? imageUrls
    : imageUrl
      ? [imageUrl]
      : []
  ).slice(0, 5)
  const [front, setFront] = useState(Math.max(0, images.length - 1))

  return (
    <Link
      className="sand-object-preview-link"
      href={href}
      aria-label={`Open ${title}`}
      onClick={() => window.dispatchEvent(new CustomEvent('sand:open-object'))}
    >
      <div className="sand-object-preview">
        <div className="sand-object-preview-copy">
          <h2 className="sand-object-preview-title">{title}</h2>
          {typeLabel ? <p className="sand-object-preview-type">{typeLabel}</p> : null}
        </div>
        {images.length > 0 && (
          <span
            className="sand-object-preview-deck"
            aria-hidden="true"
            style={{ '--stack-n': images.length } as CSSProperties}
          >
            {images.map((url, index) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={`${url}-${index}`}
                className={`sand-object-preview-card${front === index ? ' is-front' : ''}`}
                src={url}
                alt=""
                loading="lazy"
                style={{
                  '--stack-i': index,
                  zIndex: front === index ? images.length + 1 : index + 1,
                } as CSSProperties}
                onMouseEnter={() => setFront(index)}
              />
            ))}
          </span>
        )}
      </div>
    </Link>
  )
}
