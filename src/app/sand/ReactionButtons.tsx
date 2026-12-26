'use client'

import { useEffect, useMemo, useState } from 'react'
import { hasSandBookmark, setSandBookmark } from '@/lib/sandBookmarks'
import SandHeartIcon from './SandHeartIcon'

type ReactionTarget =
  | { target: 'artifact'; artifactId: string }
  | { target: 'url'; url: string }
  | { target: 'message'; messageId: string }

type Props = ReactionTarget & {
  likes: number
  saves: number
  likedByMe: boolean
  savedByMe: boolean
  bookmarkHref?: string
  bookmarkTitle?: string
}

/**
 * Heart (like) + star (save) pair with live counts. Optimistic: flips
 * immediately, settles on the server's counts, reverts on failure. A 401
 * briefly shows "sign in" instead of pretending the reaction stuck.
 */
export default function ReactionButtons(props: Props) {
  const bookmarkKey = useMemo(() => (
    props.target === 'artifact'
      ? `artifact:${props.artifactId}`
      : props.target === 'message'
        ? `message:${props.messageId}`
        : `url:${props.url}`
  ), [props])
  const [likes, setLikes] = useState(props.likes)
  const [saves, setSaves] = useState(props.saves)
  const [liked, setLiked] = useState(props.likedByMe)
  const [saved, setSaved] = useState(props.savedByMe)
  const [hint, setHint] = useState('')

  useEffect(() => {
    if (hasSandBookmark(bookmarkKey)) setSaved(true)
  }, [bookmarkKey])

  useEffect(() => {
    if (props.target !== 'artifact') return
    const artifactId = props.artifactId
    function onReacted(event: Event) {
      const detail = (event as CustomEvent<{
        artifactId?: string
        source?: string
        likes?: number
        saves?: number
        likedByMe?: boolean
        savedByMe?: boolean
      }>).detail
      if (!detail || detail.artifactId !== artifactId || detail.source === 'chrome') return
      setLikes(detail.likes ?? 0)
      setSaves(detail.saves ?? 0)
      setLiked(Boolean(detail.likedByMe))
      setSaved(Boolean(detail.savedByMe))
    }
    window.addEventListener('sand:artifact-reacted', onReacted)
    return () => window.removeEventListener('sand:artifact-reacted', onReacted)
  }, [props])

  async function toggle(kind: 'like' | 'save') {
    const wasLiked = liked
    const wasSaved = saved
    const wasLikes = likes
    const wasSaves = saves
    const on = kind === 'like' ? !liked : !saved
    if (kind === 'like') {
      setLiked(on)
      setLikes(count => Math.max(0, count + (on ? 1 : -1)))
    } else {
      setSaved(on)
      setSaves(count => Math.max(0, count + (on ? 1 : -1)))
      setSandBookmark({
        key: bookmarkKey,
        target: props.target,
        href: props.bookmarkHref || (props.target === 'url' ? props.url : window.location.pathname),
        title: props.bookmarkTitle || (props.target === 'url' ? props.url : document.title),
        savedAt: new Date().toISOString(),
      }, on)
    }

    try {
      const payload = props.target === 'artifact'
        ? { target: 'artifact', artifactId: props.artifactId, kind, on }
        : props.target === 'message'
          ? { target: 'message', messageId: props.messageId, kind, on }
          : { target: 'url', url: props.url, kind, on }
      const response = await fetch('/api/sand/reactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        // Bookmarking is deliberately local-first and available to everyone.
        // Signed-in invited members also sync to Postgres; anonymous visitors
        // keep the local bookmark when that optional sync is rejected.
        if (kind === 'save' && (response.status === 401 || response.status === 403)) return
        if (response.status === 401) {
          setHint('sign in')
          setTimeout(() => setHint(''), 2400)
        }
        throw new Error(`reaction failed (${response.status})`)
      }
      const data = await response.json()
      const nextLikes = data.likes ?? wasLikes
      const nextSaves = data.saves ?? wasSaves
      const nextLiked = Boolean(data.likedByMe)
      const nextSaved = kind === 'save' ? on : Boolean(data.savedByMe)
      setLikes(nextLikes)
      setSaves(nextSaves)
      setLiked(nextLiked)
      setSaved(nextSaved)
      if (props.target === 'artifact') {
        window.dispatchEvent(new CustomEvent('sand:artifact-reacted', {
          detail: {
            artifactId: props.artifactId,
            source: 'chrome',
            likes: nextLikes,
            saves: nextSaves,
            likedByMe: nextLiked,
            savedByMe: nextSaved,
          },
        }))
      }
    } catch {
      setLiked(wasLiked)
      setLikes(wasLikes)
      if (kind !== 'save') {
        setSaved(wasSaved)
        setSaves(wasSaves)
      }
    }
  }

  return (
    <span className="sand-reactions">
      {hint && <em className="sand-reactions-hint">{hint}</em>}
      <button
        type="button"
        className={`sand-reaction-btn ${liked ? 'active' : ''}`}
        onClick={() => void toggle('like')}
        aria-label={liked ? 'Unlike' : 'Like'}
        aria-pressed={liked}
        title={liked ? 'Unlike' : 'Like'}
      >
        <span aria-hidden="true"><SandHeartIcon /></span>
        <b className={likes > 0 ? '' : 'is-empty'}>{likes > 0 ? likes : ''}</b>
      </button>
      <button
        type="button"
        className={`sand-reaction-btn ${saved ? 'active' : ''}`}
        onClick={() => void toggle('save')}
        aria-label={saved ? 'Remove bookmark' : 'Bookmark'}
        aria-pressed={saved}
        title={saved ? 'Remove bookmark' : 'Bookmark'}
      >
        <span aria-hidden="true">{'\u2605'}</span>
        <b className={saves > 0 ? '' : 'is-empty'}>{saves > 0 ? saves : ''}</b>
      </button>
    </span>
  )
}
