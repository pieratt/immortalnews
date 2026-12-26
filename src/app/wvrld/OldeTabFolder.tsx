'use client'

import { useCallback, useId, useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import {
  oldeFolderWallBox,
  type OldeBannerCrop,
  type OldeFolderId,
} from '@/lib/oldeTechShared'
import { OldeFolderMark, oldeFolderMarkTone } from './oldeFolderMarks'

/** Tabbed silhouette from the house drawing (80×60). */
export const OLDE_FOLDER_PATH =
  'M0,7.81V52.19c0,4.31,3.5,7.81,7.81,7.81H72.19c4.31,0,7.81-3.5,7.81-7.81V17.81c0-4.31-3.5-7.81-7.81-7.81h-23.81c-1.55,0-3.04-.62-4.14-1.71-2.16-2.16-4.52-4.52-6.57-6.57C36.58,.61,35.09,0,33.54,0H7.81C3.5,0,0,3.5,0,7.81Z'

/** Degrees of rock at the rim. Wider folders take a bit more yaw. */
const TILT_X = 14
const TILT_Y = 18

function canMarbleTilt() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * Desktop-folder pictogram. Flat: one solid color (or a wallpaper),
 * no inner seam. Tabbed silhouette from the house drawing (80×60).
 * X is black and wears a quiet 1px outline so it doesn't melt into
 * the paper. A wallpaper crop pans/zooms the same way banners do.
 * Stock color stays under the wallpaper so a transparent PNG knocks
 * out to the folder, not a forced plate. House drawings (`art`) replace
 * the silhouette entirely — they already are the folder.
 *
 * Desk hover treats a marble under the body center as the fulcrum:
 * pressing one side drops that edge and lifts the opposite.
 */
export default function OldeTabFolder({
  id,
  brand,
  glyph,
  emoji,
  icon,
  art,
  stamp = false,
  wallpaper,
  crop,
  outline = false,
  tilt = true,
  shape = 'folder',
  wash,
  checker = false,
  badge,
}: {
  id: string
  brand: string
  /** Lucide for emoji slots (All / .txt / .jpg). Favicon `icon` wins. */
  glyph?: OldeFolderId
  emoji?: string
  icon?: string
  /** Complete folder PNG from /public/folders. Wins over the SVG + mark. */
  art?: string | null
  /** Sit a white mark on top of `art` (Chat on X's black folder). */
  stamp?: boolean
  wallpaper?: string | null
  crop?: OldeBannerCrop | null
  outline?: boolean
  /** False in settings, where pointer-move already crops wallpaper. */
  tilt?: boolean
  /** Cloud nav types wear a rounded square instead of the folder. */
  shape?: 'folder' | 'lozenge'
  /** Vertical brand wash on a lozenge face. */
  wash?: string
  /** Black-and-white checker face, no mark. */
  checker?: boolean
  /** White circle with a black X, the opposite of a black folder. */
  badge?: 'x-circle'
}) {
  /* Pattern id must be unique PER INSTANCE — settings and the desk
     both render the same folder, and duplicate ids made wallpaper
     fills resolve to the wrong copy. */
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const gid = `olde-folder-${id}-${uid}`
  const rootRef = useRef<HTMLSpanElement>(null)
  const frameRef = useRef(0)
  const edge = outline ? 'rgba(255,255,255,0.22)' : undefined
  const box = wallpaper ? oldeFolderWallBox(crop) : null
  const inkMark = !stamp && oldeFolderMarkTone(brand) === 'ink'
  const mark = badge === 'x-circle' ? (
    <span className="olde-tab-folder-mark olde-x-badge" aria-hidden>
      <span className="olde-x-circle-glyph" />
    </span>
  ) : !checker && (icon || glyph || emoji) ? (
    <span
      className={`olde-tab-folder-mark${inkMark ? ' is-ink' : ''}${stamp ? ' is-stamp' : ''}${!icon && !glyph && emoji ? (Array.from(emoji).length > 1 ? ' is-word' : ' is-symbol') : ''}`}
    >
      {icon ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={icon} alt="" />
      ) : glyph ? (
        <OldeFolderMark id={glyph} />
      ) : (
        emoji
      )}
    </span>
  ) : null

  const pose = useCallback((nx: number, ny: number, hovering: boolean) => {
    const el = rootRef.current
    if (!el) return
    el.style.setProperty('--olde-folder-rx', `${(ny * TILT_X).toFixed(2)}deg`)
    el.style.setProperty('--olde-folder-ry', `${(nx * TILT_Y).toFixed(2)}deg`)
    el.style.setProperty('--olde-folder-nx', nx.toFixed(3))
    el.style.setProperty('--olde-folder-ny', ny.toFixed(3))
    el.classList.toggle('is-tilting', hovering)
  }, [])

  const onPointerMove = (event: PointerEvent<HTMLSpanElement>) => {
    if (!tilt || event.pointerType === 'touch' || !canMarbleTilt()) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width < 1 || rect.height < 1) return
    const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1))
    const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1))
    cancelAnimationFrame(frameRef.current)
    frameRef.current = requestAnimationFrame(() => pose(nx, ny, true))
  }

  const onPointerLeave = () => {
    cancelAnimationFrame(frameRef.current)
    pose(0, 0, false)
  }

  const lozenge = shape === 'lozenge'
  const face: ReactNode =
    lozenge ? (
      mark
    ) : art && !wallpaper ? (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={art} alt="" className="olde-tab-folder-art" />
        {stamp ? mark : null}
      </>
    ) : (
      <>
        <svg viewBox="0 0 80 60" fill="none">
          {wallpaper && box ? (
            <defs>
              <clipPath id={`${gid}-clip`}>
                <path d={OLDE_FOLDER_PATH} />
              </clipPath>
            </defs>
          ) : null}
          <path
            d={OLDE_FOLDER_PATH}
            fill={brand}
            stroke={!wallpaper && outline ? edge : undefined}
            strokeWidth={!wallpaper && outline ? 1 : undefined}
            vectorEffect={!wallpaper && outline ? 'non-scaling-stroke' : undefined}
          />
          {wallpaper && box ? (
            <image
              href={wallpaper}
              x={box.x}
              y={box.y}
              width={box.width}
              height={box.height}
              preserveAspectRatio="xMidYMid slice"
              clipPath={`url(#${gid}-clip)`}
            />
          ) : null}
          {wallpaper && outline ? (
            <path
              d={OLDE_FOLDER_PATH}
              fill="none"
              stroke={edge}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </svg>
        {!wallpaper ? mark : null}
      </>
    )

  const artClass = lozenge
    ? ` is-lozenge${checker ? ' is-checker' : ''}`
    : art && !wallpaper
      ? ` has-art${stamp ? ' has-stamp' : ''}`
      : wallpaper
        ? ' has-wall'
        : ''

  return (
    <span
      ref={rootRef}
      className={`olde-tab-folder${artClass}${tilt ? ' is-marble' : ''}${lozenge && outline ? ' is-outline' : ''}`}
      style={
        lozenge
          ? ({
              '--olde-lozenge': brand,
              ...(wash ? { '--olde-lozenge-wash': wash } : {}),
              ...(icon ? { '--olde-app-mark': `url("${icon}")` } : {}),
            } as CSSProperties)
          : undefined
      }
      aria-hidden="true"
      onPointerMove={tilt ? onPointerMove : undefined}
      onPointerLeave={tilt ? onPointerLeave : undefined}
      onPointerCancel={tilt ? onPointerLeave : undefined}
      onMouseLeave={tilt ? onPointerLeave : undefined}
    >
      <span className="olde-tab-folder-rig">{face}</span>
    </span>
  )
}
