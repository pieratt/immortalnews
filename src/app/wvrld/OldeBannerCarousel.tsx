'use client'

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { oldeBannerCropVars, OLDE_CHECKER_BANNER, type OldeBannerCrop } from '@/lib/oldeTechShared'

/**
 * The profile banner with its history behind it. One quiet dot per banner
 * rides the strip's bottom-right corner — no chrome, just dots. Clicking
 * the painting (or a dot) pages through the member's past banners. Purely
 * a viewing control; the current banner in the DB is untouched.
 *
 * Each banner wears its saved framing (Settings → Banners): the wrapper
 * clips, the img inside pans (object-position) and zooms (scale).
 *
 * Visitors can also drag inside the canvas to look around whenever the
 * picture is bigger than the frame. The pan is view-only (never saved)
 * and a real drag swallows the click so it doesn't page the carousel.
 *
 * Frames stay stacked: the current crop keeps painting until the next
 * image has decoded with ITS crop already applied. Swapping src on one
 * <img> reused the outgoing picture under the incoming crop for a frame
 * (the full image flashing inside the mask).
 */
export default function OldeBannerCarousel({
  banners,
  crops,
}: {
  banners: string[]
  crops?: Record<string, OldeBannerCrop>
}) {
  const [index, setIndex] = useState(0)
  const [painted, setPainted] = useState(0)
  /** Visitor pans, keyed by banner url — view-only overrides. */
  const [pans, setPans] = useState<Record<string, { x: number; y: number }>>({})
  const [panning, setPanning] = useState(false)
  const imgRefs = useRef<(HTMLImageElement | null)[]>([])
  const indexRef = useRef(0)
  const suppressClickRef = useRef(false)
  const dragRef = useRef<{
    id: number
    startX: number
    startY: number
    fromX: number
    fromY: number
    overX: number
    overY: number
    moved: boolean
  } | null>(null)

  const safeIndex = banners.length ? Math.min(index, banners.length - 1) : 0
  const visible = banners.length ? Math.min(painted, banners.length - 1) : 0
  const src = banners[visible] || banners[0]
  const canCycle = banners.length > 1
  const crop = crops?.[src]
  const pan = pans[src]
  indexRef.current = safeIndex

  function revealIfReady(i: number) {
    if (banners[i] === OLDE_CHECKER_BANNER) {
      if (indexRef.current === i) setPainted(i)
      return
    }
    const img = imgRefs.current[i]
    if (img && img.complete && img.naturalWidth > 0 && indexRef.current === i) {
      setPainted(i)
    }
  }

  useEffect(() => {
    revealIfReady(safeIndex)
  }, [safeIndex])

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    const img = imgRefs.current[visible]
    if (!img || !img.naturalWidth || !img.naturalHeight) return
    const box = event.currentTarget.getBoundingClientRect()
    const zoom = crop?.zoom ?? 1
    // Cover scale × saved zoom = the picture as displayed; the overflow
    // on each axis is the room there is to look around in.
    const scale =
      Math.max(box.width / img.naturalWidth, box.height / img.naturalHeight) * zoom
    const overX = img.naturalWidth * scale - box.width
    const overY = img.naturalHeight * scale - box.height
    if (overX < 1 && overY < 1) return
    dragRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      fromX: pan?.x ?? crop?.focusX ?? 50,
      fromY: pan?.y ?? crop?.focusY ?? 50,
      overX,
      overY,
      moved: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.id) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return
    drag.moved = true
    setPanning(true)
    // Focus % maps linearly onto the overflow (0% shows the left/top
    // edge, 100% the right/bottom), so px → % is just dx / overflow.
    const x =
      drag.overX >= 1
        ? Math.min(100, Math.max(0, drag.fromX - (dx * 100) / drag.overX))
        : drag.fromX
    const y =
      drag.overY >= 1
        ? Math.min(100, Math.max(0, drag.fromY - (dy * 100) / drag.overY))
        : drag.fromY
    setPans(prev => ({ ...prev, [src]: { x, y } }))
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.id) return
    suppressClickRef.current = drag.moved
    dragRef.current = null
    setPanning(false)
  }

  return (
    <>
      <div
        className={`olde-banner${canCycle ? ' is-cycle' : ''}${
          panning ? ' is-panning' : ''
        }${src === OLDE_CHECKER_BANNER ? ' is-checker' : ''}`}
        onClick={() => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false
            return
          }
          if (canCycle) setIndex(i => (i + 1) % banners.length)
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        {banners.map((url, i) => {
          if (url === OLDE_CHECKER_BANNER) {
            return (
              <div
                key={`${url}-${i}`}
                className={`olde-banner-img olde-banner-checker${i === visible ? ' is-on' : ''}`}
                aria-hidden
              />
            )
          }
          const frameCrop = crops?.[url]
          const framePan = pans[url]
          const imgStyle = {
            ...oldeBannerCropVars(frameCrop),
            ...(framePan
              ? {
                  '--olde-banner-focus-x': `${framePan.x}%`,
                  '--olde-banner-focus-y': `${framePan.y}%`,
                }
              : {}),
          } as CSSProperties
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${url}-${i}`}
              ref={node => {
                imgRefs.current[i] = node
              }}
              src={url}
              alt=""
              className={`olde-banner-img${i === visible ? ' is-on' : ''}`}
              draggable={false}
              style={imgStyle}
              onLoad={() => revealIfReady(i)}
            />
          )
        })}
      </div>
      <div className="olde-banner-fade" aria-hidden />
      {canCycle && (
        <span className="olde-banner-dots">
          {banners.map((url, i) => (
            <button
              key={`${url}-${i}`}
              type="button"
              className={`olde-banner-dot${i === index ? ' is-on' : ''}`}
              aria-label={`Banner ${i + 1} of ${banners.length}`}
              aria-current={i === index}
              onClick={() => setIndex(i)}
            />
          ))}
        </span>
      )}
    </>
  )
}
