'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { oldeWriteIndexCookie } from '@/lib/oldeTechShared'
import { OLDE_COMPOSE_EVENT } from './oldeCompose'
import { OLDE_POSTED_EVENT } from './oldeSubmission'
import { BINARY_POSTED_EVENT } from './binary/binarySubmission'
import { useOldeView } from './oldeView'
import OldeComposeModal from './OldeComposeModal'
import OldeIndexToggle from './OldeIndexToggle'

/**
 * Shared desk for the home and profile columns: identity (optional),
 * the meta/filter index, then the folder grid. META and ADD sit on
 * one row at the top-right so they share an x-axis.
 */
export default function OldeDesk({
  face,
  identity,
  actions,
  index,
  folders,
  composer,
  settings,
  indexOpen = false,
  lock,
}: {
  /** Avatar in its own cell so the meta can tuck up beside it. */
  face?: ReactNode
  identity?: ReactNode
  /** Page-level buttons (e.g. Follow) seated in the tools row, left of META. */
  actions?: ReactNode
  index: ReactNode
  folders: ReactNode
  composer?: ReactNode
  /** Desk-circle control next to ⌘V — source settings gear, etc. */
  settings?: ReactNode
  indexOpen?: boolean
  lock?: 'feed' | 'head' | 'bare'
}) {
  const [posting, setPosting] = useState(false)
  const closeCompose = useCallback(() => setPosting(false), [])
  const [feedMeta, setFeedMeta] = useState(indexOpen)
  /* Grid view lays the whole record out at once, so its META index
     starts open — the full source/filter grid is the point of the view.
     The fold is per-view: collapsing in grid never writes the cookie,
     so feed keeps its own remembered (collapsed) default. */
  const [gridMeta, setGridMeta] = useState(true)
  const { view } = useOldeView()
  const meta = view === 'grid' ? gridMeta : feedMeta
  const [stuck, setStuck] = useState(false)
  const headRef = useRef<HTMLDivElement>(null)
  const anchorRef = useRef<HTMLDivElement>(null)
  const stuckRef = useRef(false)

  useEffect(() => {
    setFeedMeta(indexOpen)
  }, [indexOpen])

  /* Compact identity is class-driven (`.is-stuck`), not CSS
     scroll-state. Shrinking the sticky bar at the exact stick
     threshold used to jump the document, unstick it, expand it, and
     loop (header epilepsy). A 0-height sentinel sits ABOVE the bar
     so collapsing never moves the measurement; hysteresis keeps the
     class from flipping on a one-pixel bounce. Grid sits the header
     in the board columns, so this accordion stays off. */
  useEffect(() => {
    if (view === 'grid') {
      stuckRef.current = false
      setStuck(false)
      return
    }
    const head = headRef.current
    const anchor = anchorRef.current
    if (!head || !anchor) return

    const STICK_SLOP = 1
    const UNSTICK_GAP = 48
    /* Queue (and any page without a banner) rests the head at the
       viewport top. Once compact, the 48px unstick gap can never fire
       there — the sentinel lives inside that band — so the accordion
       locked on. At true page-top, always restore the full headline. */
    const PAGE_TOP = 8

    let frame = 0
    const measure = () => {
      frame = 0
      if (window.scrollY <= PAGE_TOP) {
        if (!stuckRef.current) return
        stuckRef.current = false
        setStuck(false)
        return
      }
      const stickyTop = Number.parseFloat(getComputedStyle(head).top) || 0
      const anchorTop = anchor.getBoundingClientRect().top
      const next = stuckRef.current
        ? anchorTop <= stickyTop + UNSTICK_GAP
        : anchorTop <= stickyTop + STICK_SLOP
      if (next === stuckRef.current) return
      stuckRef.current = next
      setStuck(next)
    }
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(measure)
    }

    measure()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [view])

  useEffect(() => {
    if (composer == null) return
    const onCompose = (event: Event) => {
      const detail = (event as CustomEvent<{ text?: string; image?: File | null; images?: File[] }>)
        .detail
      const hasPaste = Boolean(detail?.text || detail?.image || detail?.images?.length)
      if (hasPaste) return
      setPosting(posting => !posting)
    }
    window.addEventListener(OLDE_COMPOSE_EVENT, onCompose)
    return () => window.removeEventListener(OLDE_COMPOSE_EVENT, onCompose)
  }, [composer])

  useEffect(() => {
    if (composer == null) return
    const onPosted = () => setPosting(false)
    window.addEventListener(BINARY_POSTED_EVENT, onPosted)
    window.addEventListener(OLDE_POSTED_EVENT, onPosted)
    return () => {
      window.removeEventListener(BINARY_POSTED_EVENT, onPosted)
      window.removeEventListener(OLDE_POSTED_EVENT, onPosted)
    }
  }, [composer])

  return (
    <>
      {/* Identity rides its own sticky block OUTSIDE the grid so it can
          pin after the banner has scrolled off (sticky can't escape its
          container — inside the unit it would unstick as soon as the
          folders scrolled past). Folders stay in the page and scroll away. */}
      <div ref={anchorRef} className="olde-desk-head-anchor" aria-hidden />
      <div
        ref={headRef}
        className={`olde-desk-head${meta ? ' is-index-open' : ''}${
          stuck ? ' is-stuck' : ''
        }`}
      >
        <div className="olde-desk-head-row">
          {face ? <div className="olde-desk-face">{face}</div> : null}
          <div className="olde-profile-copy">
            {identity}
            <div className="olde-desk-tools">
              {actions}
              <OldeIndexToggle
                open={meta}
                onToggle={next => {
                  if (view === 'grid') {
                    setGridMeta(next)
                  } else {
                    setFeedMeta(next)
                    oldeWriteIndexCookie(next)
                  }
                }}
              />
              {composer != null && (
              <button
                type="button"
                className={`olde-feed-tab olde-post-tab${posting ? ' is-open' : ''}`}
                aria-expanded={posting}
                aria-label={posting ? 'Close' : 'Paste'}
                title="⌘v"
                onClick={() => setPosting(v => !v)}
              >
                <span className="olde-post-tab-cmd" aria-hidden="true">
                  ⌘
                </span>
                <span className="olde-post-tab-v" aria-hidden="true">
                  V
                </span>
                <span className="olde-post-tab-close" aria-hidden="true">
                  <svg viewBox="0 0 20 20">
                    <path
                      d="M10 3.2v13.6M3.2 10h13.6"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </svg>
                </span>
              </button>
              )}
              {settings}
            </div>
          </div>
        </div>
      </div>
      <div
        className={`olde-feed-unit${meta ? ' is-index-open' : ''}${
          face || identity ? ' has-identity' : ''
        }`}
      >
        {index}
        <nav
          className={`olde-feed-tabs olde-feed-tabs-folders${
            lock ? ` olde-feed-tabs-lock olde-feed-tabs-lock-${lock}` : ''
          }`}
          aria-label="Record"
        >
          <div className="olde-desk-folders">{folders}</div>
        </nav>
      </div>
      {composer != null && (
        <OldeComposeModal open={posting} onClose={closeCompose}>
          {composer}
        </OldeComposeModal>
      )}
    </>
  )
}
