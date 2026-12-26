'use client'

import { useEffect, useRef, useState } from 'react'
import { OLDE_COMPOSE_EVENT } from './oldeCompose'

/**
 * The tab row doubles as the composer's front door. Clicking the row's
 * empty paper — anywhere that isn't a tab — reads as clicking into a
 * text input: the tabs stand down, the composer takes the row, and the
 * caret is already in place for a paste. ESC or the × (the + turned)
 * folds it back into tabs. The composer stays mounted while hidden so
 * an ESC never eats a draft.
 */
export default function OldePostDrawer({
  navClassName,
  tabs,
  composer,
  preButton,
}: {
  navClassName: string
  tabs: React.ReactNode
  composer?: React.ReactNode
  /** Rendered just before the + (the index caret) — hidden while posting. */
  preButton?: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const navRef = useRef<HTMLElement>(null)

  // Opening the drawer puts the pen in hand.
  useEffect(() => {
    if (!open) return
    const el = document.getElementById('olde-quote-text') as HTMLTextAreaElement | null
    el?.focus()
  }, [open])

  // A site-wide paste (or any compose request) unfolds the row.
  useEffect(() => {
    if (composer == null) return
    const onCompose = (event: Event) => {
      const detail = (event as CustomEvent<{ text?: string; image?: File | null; images?: File[] }>)
        .detail
      if (detail?.text || detail?.image || detail?.images?.length) return
      setOpen(true)
    }
    window.addEventListener(OLDE_COMPOSE_EVENT, onCompose)
    return () => window.removeEventListener(OLDE_COMPOSE_EVENT, onCompose)
  }, [composer])

  // ESC folds the row back into tabs — from inside the input or anywhere.
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // A press on neutral ground outside the row reads as ESC. mousedown —
  // not click — so a text-selection drag that ends outside stays open,
  // and the draft survives either way (the composer only hides).
  useEffect(() => {
    if (!open) return
    const onPress = (event: MouseEvent) => {
      const target = event.target as Node
      if (navRef.current && !navRef.current.contains(target)) setOpen(false)
    }
    document.addEventListener('mousedown', onPress)
    return () => document.removeEventListener('mousedown', onPress)
  }, [open])

  return (
    <nav
      ref={navRef}
      className={`${navClassName}${composer != null ? ' olde-feed-tabs-writable' : ''}${
        open ? ' is-posting' : ''
      }`}
      aria-label="Record"
      onClick={
        composer != null && !open
          ? event => {
              // Tabs keep their filter job; the paper between them is the input.
              if ((event.target as HTMLElement).closest('a, button')) return
              setOpen(true)
            }
          : undefined
      }
    >
      {!open && tabs}
      {composer != null && (
        <div className="olde-post-drawer" hidden={!open}>
          {composer}
        </div>
      )}
      {!open && preButton}
      {composer != null && (
        <button
          type="button"
          className={`olde-feed-tab olde-post-tab${open ? ' is-open' : ''}`}
          aria-expanded={open}
          aria-label={open ? 'Close' : 'Paste'}
          title="⌘V"
          onClick={() => setOpen(v => !v)}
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
    </nav>
  )
}
