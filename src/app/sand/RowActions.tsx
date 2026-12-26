'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { artifactCardEditHref } from '@/lib/artifactCard'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'

/** The ... menu on feed rows: Share, Rename, Edit card, open, admin Hide, Delete. */
export default function RowActions({
  artifactId,
  href,
  title,
  canDelete,
  canRename = false,
  canEditCard = false,
  canHide = false,
  hiddenFromHome = false,
  onRename,
}: {
  artifactId: string
  href: string
  title: string
  canDelete: boolean
  canRename?: boolean
  /** Maker — open Prompt / HTML editors for the gallery card face. */
  canEditCard?: boolean
  /** Site admin only — omit from front-page nav/feed. */
  canHide?: boolean
  hiddenFromHome?: boolean
  onRename?: () => void
}) {
  const router = useRouter()
  const pathname = usePathname()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [menuAt, setMenuAt] = useState<{ top: number; left: number } | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [isHidden, setIsHidden] = useState(hiddenFromHome)

  useEffect(() => {
    setIsHidden(hiddenFromHome)
  }, [hiddenFromHome])

  function openMenu() {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (!rect) return
    setMenuAt({ top: rect.bottom + 4, left: rect.left })
  }

  async function share() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${href}`)
      setCopied(true)
      setTimeout(() => {
        setCopied(false)
        setMenuAt(null)
      }, 900)
    } catch {
      setError('Could not copy the link')
    }
  }

  async function destroy() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}`, {
        method: 'DELETE',
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(data.error || 'Could not delete this post')
        return
      }
      setConfirming(false)
      setMenuAt(null)
      if (pathname.startsWith(href.split('?')[0])) {
        router.push(WWWISH_PREFIX)
      } else {
        router.refresh()
      }
    } finally {
      setBusy(false)
    }
  }

  async function toggleHiddenFromHome() {
    if (busy) return
    setBusy(true)
    setError('')
    const next = !isHidden
    try {
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hiddenFromHome: next }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(data.error || 'Could not update visibility')
        return
      }
      setIsHidden(next)
      setMenuAt(null)
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="sand-row-actions-btn"
        aria-label={`Actions for ${title}`}
        aria-haspopup="menu"
        onClick={event => {
          event.preventDefault()
          event.stopPropagation()
          openMenu()
        }}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <circle cx="3.5" cy="8" r="1.35" fill="currentColor" />
          <circle cx="8" cy="8" r="1.35" fill="currentColor" />
          <circle cx="12.5" cy="8" r="1.35" fill="currentColor" />
        </svg>
      </button>

      {menuAt && !confirming && (
        <div className="sand-row-menu-backdrop" onClick={() => setMenuAt(null)}>
          <div
            className="sand-row-menu"
            role="menu"
            style={{ top: menuAt.top, left: menuAt.left }}
            onClick={event => event.stopPropagation()}
          >
            <button type="button" role="menuitem" onClick={() => void share()}>
              {copied ? 'Copied!' : 'Share'}
            </button>
            {canRename && onRename && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuAt(null)
                  onRename()
                }}
              >
                Rename
              </button>
            )}
            {canEditCard && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuAt(null)
                  router.push(artifactCardEditHref(href))
                }}
              >
                Edit card
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuAt(null)
                window.open(href, '_blank', 'noopener')
              }}
            >
              Open in new tab
            </button>
            {canHide && (
              <button
                type="button"
                role="menuitem"
                disabled={busy}
                onClick={() => void toggleHiddenFromHome()}
              >
                {isHidden ? 'Unhide from front' : 'Hide from front'}
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                role="menuitem"
                className="danger"
                onClick={() => {
                  setMenuAt(null)
                  setConfirming(true)
                }}
              >
                Delete
              </button>
            )}
            {error && <small className="sand-row-menu-error">{error}</small>}
          </div>
        </div>
      )}

      {confirming && (
        <div className="sand-row-confirm-backdrop" onMouseDown={() => !busy && setConfirming(false)}>
          <div
            className="sand-row-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-label="Delete post"
            onMouseDown={event => event.stopPropagation()}
          >
            <strong>Delete this post?</strong>
            <p>“{title}” and its conversation will be permanently removed. This cannot be undone.</p>
            {error && <small className="sand-row-menu-error">{error}</small>}
            <div className="sand-row-confirm-actions">
              <button type="button" disabled={busy} onClick={() => setConfirming(false)}>
                Cancel
              </button>
              <button type="button" className="danger" disabled={busy} onClick={() => void destroy()}>
                {busy ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
