'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import type { ArtifactPostType } from '@/lib/artifactTypes'
import ArtifactTypeIcon from './ArtifactTypeIcon'
import FeedRowTools from './FeedRowTools'
import type { ReactionCounts } from '@/lib/sandReactions'

type Props = {
  href: string
  /** When set, the avatar alone navigates here (usually the maker profile). */
  profileHref?: string
  title: string
  kindLabel: string
  postType: ArtifactPostType | null
  username: string
  /** Compact elapsed time ("3hr", "1d") shown after the username. */
  when?: string
  artifactId: string
  canDelete: boolean
  /** Site admin — Hide / Unhide from front-page nav. */
  canHide?: boolean
  hiddenFromHome?: boolean
  reactions: ReactionCounts
  active?: boolean
  avatar: ReactNode
  /** Open inline instead of navigating — used on type-index pages. */
  onOpen?: () => void
}

/** Two rows: full-width title, then vibe · @user · time + like/save. */
export default function FeedRow({
  href,
  profileHref,
  title,
  kindLabel,
  postType,
  username,
  when,
  artifactId,
  canDelete,
  canHide = false,
  hiddenFromHome = false,
  reactions,
  active = false,
  avatar,
  onOpen,
}: Props) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const skipBlurCommit = useRef(false)
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [displayTitle, setDisplayTitle] = useState(title)
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState(title)
  const [saving, setSaving] = useState(false)
  const [renameError, setRenameError] = useState('')

  useEffect(() => {
    if (!renaming) {
      setDisplayTitle(title)
      setDraft(title)
    }
  }, [title, renaming])

  useEffect(() => {
    if (!renaming) return
    const input = inputRef.current
    if (!input) return
    input.focus()
    input.select()
  }, [renaming])

  useEffect(() => () => {
    if (clickTimer.current) clearTimeout(clickTimer.current)
  }, [])

  function startRename() {
    if (!canDelete) return
    if (clickTimer.current) {
      clearTimeout(clickTimer.current)
      clickTimer.current = null
    }
    setDraft(displayTitle)
    setRenameError('')
    setRenaming(true)
  }

  /** Single click opens; two quick clicks rename (owners / admins). */
  function handleTitleActivate() {
    if (!canDelete) {
      if (onOpen) onOpen()
      else router.push(href)
      return
    }
    if (clickTimer.current) {
      clearTimeout(clickTimer.current)
      clickTimer.current = null
      startRename()
      return
    }
    clickTimer.current = setTimeout(() => {
      clickTimer.current = null
      if (onOpen) onOpen()
      else router.push(href)
    }, 280)
  }

  function cancelRename() {
    skipBlurCommit.current = true
    setRenaming(false)
    setDraft(displayTitle)
    setRenameError('')
  }

  async function commitRename() {
    const next = draft.trim().slice(0, 120)
    if (!next || saving) return
    if (next === displayTitle) {
      setRenaming(false)
      return
    }
    setSaving(true)
    setRenameError('')
    try {
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: next }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not rename this chat')
      const saved = typeof data.artifact?.title === 'string' ? data.artifact.title : next
      setDisplayTitle(saved)
      setDraft(saved)
      setRenaming(false)
      window.dispatchEvent(new CustomEvent('sand:artifact-renamed', {
        detail: {
          artifactId,
          title: saved,
          revisionId: data.artifact?.publishedRevisionId
            || data.artifact?.currentRevisionId
            || data.artifact?.publishedRevision?.id
            || data.artifact?.currentRevision?.id,
        },
      }))
      router.refresh()
    } catch (reason) {
      setRenameError(reason instanceof Error ? reason.message : 'Could not rename this chat')
    } finally {
      setSaving(false)
    }
  }

  const meta = (
    <span className="public-feed-meta">
      {/* Postcard is the only live type — naming it on every row is noise. */}
      {postType && postType !== 'text' && postType !== 'postcard' && (
        <span className={`public-feed-vibe is-${postType}`}>
          <ArtifactTypeIcon type={postType} />
          <em>{kindLabel}</em>
        </span>
      )}
      <span className="public-feed-user">@{username}</span>
      {when && (
        <>
          <span aria-hidden="true"> · </span>
          <time className="public-feed-when">{when}</time>
        </>
      )}
    </span>
  )

  const titleHit = renaming ? (
    <div className="public-feed-row-hit is-renaming">
      {!profileHref && avatar}
      <input
        ref={inputRef}
        className="public-feed-title-input"
        value={draft}
        maxLength={120}
        disabled={saving}
        aria-label="Chat title"
        onChange={event => setDraft(event.target.value)}
        onClick={event => event.stopPropagation()}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault()
            void commitRename()
          } else if (event.key === 'Escape') {
            event.preventDefault()
            cancelRename()
          }
        }}
        onBlur={() => {
          if (skipBlurCommit.current) {
            skipBlurCommit.current = false
            return
          }
          if (!saving) void commitRename()
        }}
      />
    </div>
  ) : canDelete || onOpen ? (
    <button
      type="button"
      className="public-feed-row-hit"
      aria-label={displayTitle}
      title={canDelete ? 'Click to open · double-click to rename' : displayTitle}
      onClick={handleTitleActivate}
    >
      {!profileHref && avatar}
      <strong className="public-feed-title">{displayTitle}</strong>
    </button>
  ) : (
    <Link href={href} className="public-feed-row-hit" aria-label={displayTitle}>
      {!profileHref && avatar}
      <strong className="public-feed-title">{displayTitle}</strong>
    </Link>
  )

  return (
    <div className={`public-feed-row${active ? ' active' : ''}${renaming ? ' is-renaming' : ''}`}>
      {profileHref ? (
        <Link
          href={profileHref}
          className="public-feed-avatar-link"
          aria-label={`@${username}`}
          title={`@${username}`}
        >
          {avatar}
        </Link>
      ) : null}

      <div className="public-feed-row-main">
        {titleHit}
        {renameError && <small className="public-feed-rename-error">{renameError}</small>}
        <div className={`public-feed-meta-row${!profileHref ? ' has-inline-avatar' : ''}`}>
          {meta}
          <FeedRowTools
            artifactId={artifactId}
            href={href}
            title={displayTitle}
            kindLabel={kindLabel}
            postType={postType}
            canDelete={canDelete}
            canRename={canDelete}
            canHide={canHide}
            hiddenFromHome={hiddenFromHome}
            reactions={reactions}
            onRename={startRename}
          />
        </div>
      </div>
    </div>
  )
}
