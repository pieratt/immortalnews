'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Ellipsis, Heart, MessageCircle, Star } from 'lucide-react'
import {
  oldeQuotePath,
  OLDE_PICTURE_LAYOUTS,
  OLDE_PICTURE_LAYOUT_LABELS,
  type OldePictureLayout,
} from '@/lib/oldeTechShared'
import { announceOldeDashboard, type OldeDashboardDetail } from '@/lib/oldeDashboardOrder'
import { announceOldeSendBack, announceOldeSendFront } from '@/lib/oldeGridOrder'
import type { OldeQuoteUndoSnapshot } from '@/lib/oldeUndo'
import { announceOldeFeedRemove } from './oldePendingPost'
import { OLDE_LOGIN_EVENT } from './OldeNav'
import { pushOldeUndo } from './oldeUndo'

const SAVE_KEY = 'olde-saves'

/** Same broken-heart path as the Home mark in the west nav. */
function HeartBrokenMark() {
  return (
    <svg className="olde-react-icon olde-react-heart-mark" viewBox="0 0 6.6 5.49" aria-hidden="true">
      <path
        fill="currentColor"
        d="M4.89,0c-.34,0-.66,.11-.93,.28l-1.23,1.93h2.49l-2.46,2.47,1.23-1.97H1.85L3.07,.68c-.31-.41-.8-.68-1.36-.68C.77,0,0,.77,0,1.71c0,2.12,3.3,3.78,3.3,3.78,0,0,3.3-1.76,3.3-3.78,0-.95-.77-1.71-1.71-1.71Z"
      />
    </svg>
  )
}

function readSaves(): number[] {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((id): id is number => typeof id === 'number') : []
  } catch {
    return []
  }
}

export type OldeProfileDeskMenu = {
  handle: string
  /** Set on a dashboard card. Folder cards leave this empty and keep their grid order. */
  cardId?: string | null
  /** This post is already one of the dashboard cards. */
  listed?: boolean
}

function writeSaves(ids: number[]) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(ids))
  } catch {
    /* private mode: the choice just won't persist */
  }
}

export default function QuoteActions({
  quoteId,
  initialCount,
  initialLiked,
  replyCount,
  repostCount,
  initialReposted,
  canDelete,
  viewerCanAct,
  onEmend,
  queueMode = false,
  onQueueDone,
  onComment,
  commenting = false,
  pictureEditor = null,
  undoSnapshot = null,
  canQueue = false,
  surface = 'feed',
  shareUrl = null,
  onRemoveImage = null,
  onReplaceImage = null,
  imageSetCount = 0,
  arrangeId: arrangeIdProp,
  profileDesk = null,
}: {
  /** The displayed entry: likes, replies, and reposts all act on this id. */
  quoteId: number
  /** Feed row to send front/back — the thread wrapper id, not a nested original. */
  arrangeId?: number
  initialCount: number
  initialLiked: boolean
  replyCount: number
  repostCount: number
  initialReposted: boolean
  canDelete: boolean
  viewerCanAct: boolean
  onEmend?: () => void
  queueMode?: boolean
  onQueueDone?: () => void
  onComment?: () => void
  commenting?: boolean
  /** Off-queue: gallery layout / More live in the ⋯ menu, not on the card. */
  pictureEditor?: {
    layout: OldePictureLayout
    busy?: boolean
    expanding?: boolean
    onLayout: (next: OldePictureLayout) => void
    onMore?: () => void
  } | null
  undoSnapshot?: OldeQuoteUndoSnapshot | null
  /** Pieratt / radios: the overflow can send a live post back to the desk. */
  canQueue?: boolean
  /** Mosaic tiles wear a corner ⋯ (share / delete) instead of the react row. */
  surface?: 'feed' | 'mosaic'
  /** Copy this instead of `/quote/…` — posts open the original source. */
  shareUrl?: string | null
  /** Mosaic photoset: drop this still only. The last remaining still uses Delete. */
  onRemoveImage?: (() => void) | null
  /** Tumblr card: swap this square for the next picture held in reserve. */
  onReplaceImage?: (() => void) | null
  imageSetCount?: number
  /** Profile owner: dashboard front/back, hide, and send to profile. */
  profileDesk?: OldeProfileDeskMenu | null
}) {
  const router = useRouter()
  const [liked, setLiked] = useState(initialLiked)
  const [count, setCount] = useState(initialCount)
  const [saved, setSaved] = useState(false)
  const [reposted, setReposted] = useState(initialReposted)
  const [reposts, setReposts] = useState(repostCount)
  const [busy, setBusy] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const overflowRef = useRef<HTMLSpanElement>(null)
  const showToolsMenu = Boolean(onEmend) && !queueMode
  const mosaic = surface === 'mosaic'
  const arrangeId = arrangeIdProp ?? quoteId

  useEffect(() => {
    if (!menuOpen) return
    const onPointer = (event: MouseEvent) => {
      if (overflowRef.current?.contains(event.target as Node)) return
      setMenuOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  useEffect(() => {
    setMenuOpen(false)
    setCopied(false)
  }, [quoteId])

  useEffect(() => {
    setSaved(readSaves().includes(quoteId))
  }, [quoteId])

  const requestLogin = () => window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))

  const sharePost = async () => {
    const url = shareUrl || window.location.href
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    } catch {
      window.prompt('Copy URL', url)
    }
    setMenuOpen(false)
  }

  const removePost = async () => {
    if (busy) return
    if (!window.confirm('Delete this post?')) return
    setBusy(true)
    setMenuOpen(false)
    try {
      const res = await fetch(`/api/quotes/${quoteId}`, { method: 'DELETE' })
      if (res.ok) {
        announceOldeFeedRemove(quoteId)
        if (undoSnapshot) pushOldeUndo([undoSnapshot])
        onQueueDone?.()
        router.refresh()
      }
    } finally {
      setBusy(false)
    }
  }

  const dashboardOp = async (op: 'front' | 'back' | 'hide' | 'show') => {
    const handle = profileDesk?.handle
    if (busy || !handle) return
    setBusy(true)
    setMenuOpen(false)
    try {
      const res = await fetch(`/api/things/${encodeURIComponent(handle)}/dashboard`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          op,
          cardId: profileDesk?.cardId ?? null,
          quoteId: arrangeId,
        }),
      })
      if (!res.ok) return
      const data = await res.json() as Partial<OldeDashboardDetail>
      if (!Array.isArray(data.order) || !Array.isArray(data.listedIds)) return
      announceOldeDashboard({
        order: data.order,
        hidden: Array.isArray(data.hidden) ? data.hidden.filter(id => typeof id === 'number') : [],
        skipped: Array.isArray(data.skipped) ? data.skipped.filter(id => typeof id === 'string') : [],
        listedIds: data.listedIds.filter(id => typeof id === 'number'),
      })
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const placeOnGrid = async (edge: 'front' | 'back') => {
    if (profileDesk?.cardId) {
      await dashboardOp(edge)
      return
    }
    if (busy) return
    setBusy(true)
    setMenuOpen(false)
    const id = arrangeId
    if (edge === 'front') announceOldeSendFront(id)
    else announceOldeSendBack(id)
    try {
      const res = await fetch(`/api/quotes/${id}/${edge}`, { method: 'POST' })
      if (!res.ok) router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const onDashboard = Boolean(profileDesk?.cardId || profileDesk?.listed)

  const moveToQueue = async () => {
    if (busy) return
    setBusy(true)
    setMenuOpen(false)
    try {
      const res = await fetch(`/api/queue/${quoteId}`, { method: 'PUT' })
      if (res.ok) {
        if (undoSnapshot) pushOldeUndo([undoSnapshot])
        onQueueDone?.()
        router.refresh()
      }
    } finally {
      setBusy(false)
    }
  }

  const toggleLike = async () => {
    if (!viewerCanAct) {
      requestLogin()
      return
    }
    if (busy) return
    setBusy(true)
    // Optimistic flip; reconciled from the server response.
    setLiked(!liked)
    setCount(c => c + (liked ? -1 : 1))
    try {
      const res = await fetch(`/api/quotes/${quoteId}/like`, { method: 'POST' })
      if (res.status === 401) {
        setLiked(liked)
        setCount(c => c + (liked ? 1 : -1))
        requestLogin()
        return
      }
      const data = await res.json().catch(() => null)
      if (data?.ok) {
        setLiked(data.liked)
        setCount(data.count)
      }
    } finally {
      setBusy(false)
    }
  }

  const toggleSave = () => {
    const next = !saved
    setSaved(next)
    const ids = readSaves().filter(id => id !== quoteId)
    if (next) ids.push(quoteId)
    writeSaves(ids)
    window.dispatchEvent(
      new CustomEvent('olde:collected', { detail: { saved: next, count: ids.length } }),
    )
  }

  const toggleRepost = async () => {
    if (!viewerCanAct) {
      requestLogin()
      return
    }
    if (busy) return
    setBusy(true)
    setReposted(!reposted)
    setReposts(c => c + (reposted ? -1 : 1))
    try {
      const res = await fetch(`/api/quotes/${quoteId}/repost`, { method: 'POST' })
      if (res.status === 401) {
        setReposted(reposted)
        setReposts(c => c + (reposted ? 1 : -1))
        requestLogin()
        return
      }
      const data = await res.json().catch(() => null)
      if (data?.ok) {
        setReposted(data.reposted)
        setReposts(data.count)
        router.refresh()
      }
    } finally {
      setBusy(false)
    }
  }

  const overflowMenu = (
    <div className="olde-react-overflow-menu" role="menu">
      {mosaic ? (
        <Link
          href={oldeQuotePath(quoteId)}
          className="olde-react-overflow-edit"
          role="menuitem"
          onClick={() => setMenuOpen(false)}
        >
          Go to page
        </Link>
      ) : null}
      <button
        type="button"
        className="olde-react-overflow-edit"
        role="menuitem"
        onClick={() => void sharePost()}
      >
        {copied ? 'Copied' : 'Share'}
      </button>
      {!mosaic && onEmend ? (
        <button
          type="button"
          className="olde-react-overflow-edit"
          role="menuitem"
          onClick={() => {
            setMenuOpen(false)
            onEmend()
          }}
        >
          Edit
        </button>
      ) : null}
      {!mosaic && pictureEditor ? (
        <div className="olde-pic-layout-row" role="radiogroup" aria-label="Picture layout">
          <div className="olde-pic-layout-group">
            {OLDE_PICTURE_LAYOUTS.map(option => (
              <button
                key={option}
                type="button"
                role="menuitemradio"
                className={`olde-pic-layout${option === pictureEditor.layout ? ' is-on' : ''}`}
                disabled={pictureEditor.busy}
                aria-checked={option === pictureEditor.layout}
                onClick={() => pictureEditor.onLayout(option)}
              >
                {OLDE_PICTURE_LAYOUT_LABELS[option]}
              </button>
            ))}
          </div>
          {pictureEditor.onMore && (
            <button
              type="button"
              role="menuitem"
              className="olde-pic-layout"
              disabled={pictureEditor.busy}
              onClick={() => pictureEditor.onMore?.()}
            >
              {pictureEditor.expanding ? 'More…' : 'More'}
            </button>
          )}
        </div>
      ) : null}
      {!mosaic && canQueue ? (
        <button
          type="button"
          className="olde-react-overflow-edit"
          role="menuitem"
          disabled={busy}
          onClick={() => void moveToQueue()}
        >
          Move to Queue
        </button>
      ) : null}
      {mosaic && canDelete && onReplaceImage ? (
        <button
          type="button"
          className="olde-react-overflow-edit"
          role="menuitem"
          disabled={busy}
          onClick={() => {
            setMenuOpen(false)
            onReplaceImage()
          }}
        >
          Replace
        </button>
      ) : null}
      {canDelete ? (
        <button
          type="button"
          className="olde-react-overflow-edit"
          role="menuitem"
          disabled={busy}
          onClick={() => void placeOnGrid('front')}
        >
          Send to front
        </button>
      ) : null}
      {canDelete ? (
        <button
          type="button"
          className="olde-react-overflow-edit"
          role="menuitem"
          disabled={busy}
          onClick={() => void placeOnGrid('back')}
        >
          Send to back
        </button>
      ) : null}
      {canDelete && profileDesk?.handle ? (
        <button
          type="button"
          className="olde-react-overflow-edit"
          role="menuitem"
          disabled={busy}
          onClick={() => void dashboardOp(onDashboard ? 'hide' : 'show')}
        >
          {onDashboard ? 'Hide from dashboard' : 'Send to profile'}
        </button>
      ) : null}
      {canDelete ? (
        <button
          type="button"
          className="olde-react-overflow-edit olde-react-overflow-delete"
          role="menuitem"
          disabled={busy}
          onClick={() => {
            if (mosaic && imageSetCount > 1 && onRemoveImage) {
              setMenuOpen(false)
              onRemoveImage()
              return
            }
            void removePost()
          }}
        >
          {mosaic && imageSetCount > 1 && onRemoveImage ? 'Delete image' : 'Delete'}
        </button>
      ) : null}
    </div>
  )

  if (mosaic) {
    return (
      <span
        className={`olde-mosaic-tools${menuOpen ? ' is-open' : ''}`}
        ref={overflowRef}
      >
        <button
          type="button"
          className="olde-mosaic-tools-btn"
          onPointerDown={event => {
            event.preventDefault()
            event.stopPropagation()
          }}
          onClick={event => {
            event.preventDefault()
            event.stopPropagation()
            setMenuOpen(open => !open)
          }}
          title="Post tools"
          aria-label={menuOpen ? 'Close post tools' : 'Post tools'}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
        >
          <Ellipsis size={18} strokeWidth={2.25} aria-hidden />
        </button>
        {menuOpen ? overflowMenu : null}
      </span>
    )
  }

  return (
    <footer className="olde-quote-react">
      {/* The run: reply → star spread evenly, sized so the star lands
          directly beneath the source stamp across the way. The ellipsis
          stays outside, flush with the card's right edge. */}
      <span className="olde-react-run">
      {queueMode && onComment ? (
        <button
          type="button"
          className="olde-react"
          data-on={commenting || undefined}
          onClick={onComment}
          title="Comment"
          aria-label="Comment"
          aria-pressed={commenting}
        >
          <MessageCircle className="olde-react-icon" size={20} strokeWidth={2.25} aria-hidden />
          {replyCount > 0 && <span className="olde-react-count">{replyCount}</span>}
        </button>
      ) : (
      <Link
        href={`${oldeQuotePath(quoteId)}#reply`}
        className="olde-react"
        title="Reply"
        aria-label="Reply"
      >
        <MessageCircle className="olde-react-icon" size={20} strokeWidth={2.25} aria-hidden />
        {replyCount > 0 && <span className="olde-react-count">{replyCount}</span>}
      </Link>
      )}
      <button
        type="button"
        className="olde-react"
        data-on={reposted || undefined}
        onClick={toggleRepost}
        title={reposted ? 'Withdraw repost' : 'Repost'}
        aria-label={reposted ? 'Withdraw repost' : 'Repost'}
        aria-pressed={reposted}
      >
        <HeartBrokenMark />
        {reposts > 0 && <span className="olde-react-count">{reposts}</span>}
      </button>
      <button
        type="button"
        className="olde-react"
        data-on={liked || undefined}
        onClick={toggleLike}
        title={liked ? 'Unlike' : 'Like'}
        aria-label={liked ? 'Unlike' : 'Like'}
        aria-pressed={liked}
      >
        <Heart
          className="olde-react-icon"
          size={20}
          strokeWidth={2.25}
          fill={liked ? 'currentColor' : 'none'}
          aria-hidden
        />
        {count > 0 && <span className="olde-react-count">{count}</span>}
      </button>
      <button
        type="button"
        className="olde-react olde-react-save"
        data-on={saved || undefined}
        onClick={toggleSave}
        title={saved ? 'Remove from collection' : 'Collect'}
        aria-label={saved ? 'Remove from collection' : 'Collect'}
        aria-pressed={saved}
      >
        <Star
          className="olde-react-icon"
          size={20}
          strokeWidth={2.25}
          fill={saved ? 'currentColor' : 'none'}
          aria-hidden
        />
      </button>
      </span>
      {onEmend && showToolsMenu && (
        <span className="olde-react-overflow" ref={overflowRef}>
          <button
            type="button"
            className="olde-react"
            onClick={() => setMenuOpen(open => !open)}
            title="Post tools"
            aria-label={menuOpen ? 'Close post tools' : 'Post tools'}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <Ellipsis className="olde-react-icon" size={20} strokeWidth={2.25} aria-hidden />
          </button>
          {menuOpen ? overflowMenu : null}
        </span>
      )}
    </footer>
  )
}
