'use client'

import { useEffect, useState } from 'react'
import { OLDE_LOGIN_EVENT } from './OldeNav'

const SAVE_KEY = 'olde-saves'

function readSaves(): number[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(SAVE_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.filter((id): id is number => typeof id === 'number') : []
  } catch {
    return []
  }
}

/** Like, Save, Share as words at the end of a paper line's meta. */
export default function OldePaperActions({
  id,
  href,
  likes,
  liked: initialLiked,
  canAct,
}: {
  id: number
  href: string
  likes: number
  liked: boolean
  canAct: boolean
}) {
  const [liked, setLiked] = useState(initialLiked)
  const [count, setCount] = useState(likes)
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setSaved(readSaves().includes(id))
  }, [id])

  const like = async () => {
    if (!canAct) {
      window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
      return
    }
    if (busy) return
    setBusy(true)
    setLiked(!liked)
    setCount(value => value + (liked ? -1 : 1))
    try {
      const response = await fetch(`/api/quotes/${id}/like`, { method: 'POST' })
      const data = await response.json().catch(() => null)
      if (data?.ok) {
        setLiked(data.liked)
        setCount(data.count)
      } else {
        setLiked(liked)
        setCount(likes)
        if (response.status === 401) window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
      }
    } finally {
      setBusy(false)
    }
  }

  const save = () => {
    const next = !saved
    const ids = readSaves().filter(value => value !== id)
    if (next) ids.push(id)
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(ids))
    } catch {
      /* private mode: the choice just won't persist */
    }
    setSaved(next)
    window.dispatchEvent(new CustomEvent('olde:collected', { detail: { saved: next, count: ids.length } }))
  }

  const share = async () => {
    const url = new URL(href, window.location.origin).toString()
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    } catch {
      window.prompt('Copy URL', url)
    }
  }

  return (
    <span className="olde-paper-acts">
      <button type="button" className="olde-paper-act" data-on={liked || undefined} aria-pressed={liked} onClick={() => void like()}>
        {liked ? 'Liked' : 'Like'}
        {count > 0 ? <span className="olde-paper-tally">{count}</span> : null}
      </button>
      <button type="button" className="olde-paper-act" data-on={saved || undefined} aria-pressed={saved} onClick={save}>
        {saved ? 'Saved' : 'Save'}
      </button>
      <button type="button" className="olde-paper-act" data-on={copied || undefined} onClick={() => void share()}>
        {copied ? 'Copied' : 'Share'}
      </button>
    </span>
  )
}
