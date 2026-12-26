'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { OLDE_ABOUT_EVENT } from './OldeNav'
import { OLDE_CHECKER_BANNER, type OldePageView } from '@/lib/oldeTechShared'
import {
  OLDE_WALLPAPER_EVENT,
  oldePageWallClass,
  oldePageWallVars,
  oldeWallpaperFromUnknown,
  type OldePageWallpaper,
} from '@/lib/oldeWallpaper'
import { useOldeView } from './oldeView'
import { useOldeDesk } from './oldeDeskLive'
import OldeNewPosts from './OldeNewPosts'

/**
 * Feed (centered column), grid (column-pack masonry), or mosaic
 * (chrome-stripped packed units, same track as /binary/image).
 */
export default function OldePage({
  view: initialView,
  banner,
  desk,
  overlay,
  wallpaper: initialWallpaper = null,
  wallpaperHandle,
  sinceId,
  fresh: showFresh = true,
  layout,
  product,
  mix = false,
  /** Keep this page on `view` even when the site cookie is Feed. */
  lockView = false,
  children,
}: {
  view: OldePageView
  banner?: ReactNode
  desk?: ReactNode
  /** Height-0 overlay (cloud nav) — does not take layout space. */
  overlay?: ReactNode
  /** Profile owner's page wallpaper (Settings → Background). */
  wallpaper?: OldePageWallpaper | null
  /** Handle that owns `wallpaper`, so Settings can live-update this page. */
  wallpaperHandle?: string
  sinceId: number
  /** Queue (and similar) skip the timeline pill — refresh is enough. */
  fresh?: boolean
  /** Binary lab: spanning top header + masonry board. */
  layout?: 'binary'
  product?: 'text' | 'image'
  /** Hidden /all mash — shared square grid, no folder chrome of its own. */
  mix?: boolean
  lockView?: boolean
  children: ReactNode
}) {
  const { view: liveView } = useOldeView(initialView)
  const view = lockView ? initialView : liveView
  const liveDesk = useOldeDesk()
  const mixLive = liveDesk.stack ? liveDesk.feed === 'all' : mix
  const [wallpaper, setWallpaper] = useState(initialWallpaper)
  useEffect(() => {
    setWallpaper(initialWallpaper)
  }, [initialWallpaper])
  useEffect(() => {
    if (!wallpaperHandle) return
    const onWall = (event: Event) => {
      const detail = (event as CustomEvent<{ handle?: string; wall?: unknown }>).detail
      if (detail?.handle !== wallpaperHandle) return
      setWallpaper(oldeWallpaperFromUnknown(detail.wall))
    }
    window.addEventListener(OLDE_WALLPAPER_EVENT, onWall)
    return () => window.removeEventListener(OLDE_WALLPAPER_EVENT, onWall)
  }, [wallpaperHandle])
  const fresh = showFresh ? <OldeNewPosts sinceId={sinceId} /> : null
  const wall = wallpaper ? (
    <div
      className={`olde-page-wall${wallpaper.url === OLDE_CHECKER_BANNER ? ' is-checker' : ''}`}
      style={oldePageWallVars(wallpaper)}
      aria-hidden
    />
  ) : null
  const pageClass = [
    'olde-page',
    overlay ? 'has-cloud' : '',
    view === 'grid' ? 'is-grid' : '',
    view === 'mosaic' ? 'is-mosaic' : '',
    mixLive ? 'is-all' : '',
    oldePageWallClass(wallpaper),
  ].filter(Boolean).join(' ')

  if (layout === 'binary') {
    return (
      <div className={`olde-page is-binary is-binary-${product ?? 'text'}${overlay ? ' has-cloud' : ''}`}>
        {wall}
        {overlay}
        {desk}
        <div className="olde-binary-content">
          {fresh}
          {children}
        </div>
      </div>
    )
  }

  const mark = (
    <footer className="olde-site-mark">
      <button
        type="button"
        className="olde-site-mark-word"
        aria-label="About wvrld"
        aria-haspopup="dialog"
        onClick={() => window.dispatchEvent(new Event(OLDE_ABOUT_EVENT))}
      >
        WVRLD
      </button>
      <span className="olde-site-mark-sep" aria-hidden="true">•</span>
      <p className="olde-site-mark-tag">beautiful internet</p>
    </footer>
  )

  if (view === 'grid') {
    const head = banner || desk ? (
      <div className="olde-grid-side">
        {banner ? <div className="olde-board-banner">{banner}</div> : null}
        {desk ? <div className="olde-board-desk">{desk}</div> : null}
      </div>
    ) : null
    return (
      <div className={pageClass}>
        {wall}
        {overlay}
        <div className="olde-board">
          {head}
          {fresh}
          {children}
          {mark}
        </div>
      </div>
    )
  }

  return (
    <div className={pageClass}>
      {wall}
      {overlay}
      {banner}
      {desk}
      {fresh}
      {children}
      {mark}
    </div>
  )
}
