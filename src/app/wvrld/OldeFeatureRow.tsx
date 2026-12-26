'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

export type OldeFeatureTile = {
  src: string
  href: string | null
  /** Picture URL before a display derivative, for per-tile chrome. */
  raw?: string
}

/** A frame that holds this row at its natural ratio, inside the viewport. */
export function oldePictureFrame(sum: number, count: number): { w: number; h: number } {
  const gap = 3
  const safe = sum > 0 ? sum : Math.max(count, 1)
  const seams = gap * Math.max(0, count - 1)
  if (typeof window === 'undefined') return { w: 880, h: 520 }
  const maxW = Math.min(1120, Math.max(320, window.innerWidth - 48))
  const maxH = Math.min(820, Math.max(220, window.innerHeight - 72))
  let h = Math.min(maxH, (maxW - seams) / safe)
  let w = h * safe + seams
  if (w > maxW) {
    w = maxW
    h = (w - seams) / safe
  }
  return { w: Math.max(280, Math.round(w)), h: Math.max(160, Math.round(h)) }
}

/**
 * The permalink's picture row. Every still reports its natural ratio as
 * it loads; once the whole set is known the row becomes one justified
 * strip — equal heights, each picture at its own width, the set capped
 * at the stage track — the way a tweet carousel reads. Until then the
 * CSS fallback sizes each picture on its own so nothing waits on the
 * network to paint.
 */
export default function OldeFeatureRow({
  tiles,
  alt,
  desk,
  marks,
  renderMarks,
  onTileClick,
  onMeasure,
}: {
  tiles: OldeFeatureTile[]
  alt: string
  desk: string
  /** Corner chrome rendered once per tile (avatar, checker, ellipse). */
  marks?: ReactNode
  /** Per-tile chrome when each still carries its own marks. */
  renderMarks?: (tile: OldeFeatureTile) => ReactNode
  /** Picture click. Replaces opening the source link. */
  onTileClick?: (tile: OldeFeatureTile) => void
  /** Sum of natural width/height ratios, once every still has reported. */
  onMeasure?: (sum: number) => void
}) {
  const [ratios, setRatios] = useState<Record<string, number>>({})
  const imgs = useRef(new Map<string, HTMLImageElement>())

  const record = useCallback((src: string, img: HTMLImageElement) => {
    if (!img.naturalWidth || !img.naturalHeight) return
    const ratio = img.naturalWidth / img.naturalHeight
    setRatios(prev => (prev[src] === ratio ? prev : { ...prev, [src]: ratio }))
  }, [])

  /* Cached pictures finish before hydration, so their load event is
     gone by the time React attaches a listener. Read them back here. */
  useEffect(() => {
    for (const [src, img] of imgs.current) {
      if (img.complete) record(src, img)
    }
  }, [record, tiles])

  const measured = tiles.every(tile => ratios[tile.src] != null)
  const sum = measured ? tiles.reduce((total, tile) => total + ratios[tile.src], 0) : 0

  useEffect(() => {
    if (!measured) return
    onMeasure?.(sum)
  }, [measured, sum, onMeasure])

  return (
    <div
      className="olde-post-feature"
      data-desk={desk}
      data-count={tiles.length}
      data-measured={measured ? '1' : '0'}
      style={{
        '--feature-n': String(tiles.length),
        ...(measured ? { '--feature-sum': sum.toFixed(4) } : {}),
      } as CSSProperties}
    >
      {tiles.map(tile => {
        const ratio = ratios[tile.src]
        const img = (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="olde-post-still"
            src={tile.src}
            alt={alt}
            ref={node => {
              if (node) imgs.current.set(tile.src, node)
              else imgs.current.delete(tile.src)
            }}
            onLoad={event => record(tile.src, event.currentTarget)}
          />
        )
        return (
          <span
            key={tile.src}
            className="olde-post-tile"
            style={ratio ? ({ '--tile-ratio': ratio.toFixed(4) } as CSSProperties) : undefined}
          >
            {onTileClick ? (
              <button
                type="button"
                className="olde-post-still-hit"
                aria-label="Close"
                onClick={() => onTileClick(tile)}
              >
                {img}
              </button>
            ) : tile.href ? (
              <a href={tile.href} target="_blank" rel="noreferrer" aria-label="Open original">
                {img}
              </a>
            ) : img}
            {renderMarks ? renderMarks(tile) : marks}
          </span>
        )
      })}
    </div>
  )
}
