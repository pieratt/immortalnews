'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { oldeWriteIndexCookie } from '@/lib/oldeTechShared'
import { OLDE_COMPOSE_EVENT } from './oldeCompose'
import { OLDE_LOGIN_EVENT } from './OldeNav'
import { OLDE_POSTED_EVENT } from './oldeSubmission'
import { BINARY_POSTED_EVENT } from './binary/binarySubmission'
import OldeComposeModal from './OldeComposeModal'
import OldeIndexToggle from './OldeIndexToggle'

/**
 * Full-width record header. One wrapping icon grid: collapsed it is a
 * single clipped row; the caret just makes that same grid taller.
 */
export default function OldeCloudNav({
  folders,
  composer,
  actions,
  indexOpen = false,
  accessLocked = false,
}: {
  folders: ReactNode
  composer?: ReactNode
  actions?: ReactNode
  indexOpen?: boolean
  accessLocked?: boolean
}) {
  const [open, setOpen] = useState(indexOpen)
  const [posting, setPosting] = useState(false)
  const closeCompose = useCallback(() => setPosting(false), [])
  const navRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = navRef.current
    const page = el?.closest('.olde-page')
    if (!el || !(page instanceof HTMLElement)) return
    const apply = () => {
      if (!el.querySelector('.olde-desk-mix.is-profile')) {
        page.style.paddingTop = ''
        return
      }
      page.style.paddingTop = `${Math.ceil(el.getBoundingClientRect().height)}px`
    }
    apply()
    const watch = new ResizeObserver(apply)
    watch.observe(el)
    return () => {
      watch.disconnect()
      page.style.paddingTop = ''
    }
  }, [])

  useEffect(() => {
    setOpen(indexOpen)
  }, [indexOpen])

  useEffect(() => {
    if (composer == null) return
    const onCompose = (event: Event) => {
      setOpen(false)
      if (accessLocked) {
        window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
        return
      }
      const detail = (event as CustomEvent<{ text?: string; image?: File | null; images?: File[] }>)
        .detail
      const hasPaste = Boolean(detail?.text || detail?.image || detail?.images?.length)
      if (hasPaste) return
      setPosting(posting => !posting)
    }
    window.addEventListener(OLDE_COMPOSE_EVENT, onCompose)
    return () => window.removeEventListener(OLDE_COMPOSE_EVENT, onCompose)
  }, [composer, accessLocked])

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

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div ref={navRef} className={`olde-cloud-nav${open ? ' is-open' : ''}`}>
      <div className="olde-cloud-nav-cloud">
        <div
          className={`olde-feed-unit${open ? ' is-index-open' : ''}`}
        >
          <nav className="olde-feed-tabs olde-feed-tabs-folders" aria-label="Record">
            <div className="olde-desk-folders">
              <div className="olde-cloud-nav-dock">
                <div className="olde-cloud-nav-pad" aria-hidden="true" />
                {folders}
              </div>
            </div>
          </nav>
        </div>
        <div className="olde-cloud-nav-tools">
          {actions}
          {composer != null && (
            <button
              type="button"
              className={`olde-feed-tab olde-post-tab${posting ? ' is-open' : ''}`}
              aria-expanded={posting}
              aria-label={posting ? 'Close' : 'Paste'}
              title="⌘v"
              onClick={() => {
                setOpen(false)
                if (accessLocked) {
                  window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
                  return
                }
                setPosting(v => !v)
              }}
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
          <OldeIndexToggle
            open={open}
            onToggle={next => {
              setPosting(false)
              setOpen(next)
              oldeWriteIndexCookie(next)
            }}
          />
        </div>
      </div>
      {composer != null && (
        <OldeComposeModal open={posting} onClose={closeCompose} signedIn={!accessLocked}>
          {composer}
        </OldeComposeModal>
      )}
    </div>
  )
}
