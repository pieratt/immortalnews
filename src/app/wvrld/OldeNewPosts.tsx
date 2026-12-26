'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { oldeNewPostsLabel } from '@/lib/oldeTechShared'
import { lastOldePostedAt, OLDE_POSTED_EVENT } from './oldeSubmission'

/** App routes live under /wvrld; the browser URL has no prefix. */
function oldePublicPath(pathname: string) {
  if (pathname === '/wvrld/home' || pathname === '/wvrld/home/') return '/'
  if (pathname.startsWith('/wvrld/')) return pathname.slice('/wvrld'.length) || '/'
  return pathname
}

function seenStorageKey(pathname: string) {
  return `olde-seen:${oldePublicPath(pathname)}`
}

function readSeen(pathname: string) {
  try {
    const value = Number(sessionStorage.getItem(seenStorageKey(pathname)))
    return Number.isInteger(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

function writeSeen(pathname: string, id: number) {
  try {
    sessionStorage.setItem(seenStorageKey(pathname), String(id))
  } catch {
    /* private mode */
  }
}

function freshQuery(pathname: string, search: URLSearchParams, sinceId: number) {
  const params = new URLSearchParams()
  params.set('since', String(sinceId))
  for (const key of ['tab', 'kind', 'src', 'member', 'era'] as const) {
    const value = search.get(key)
    if (value) params.set(key, value)
  }

  const path = oldePublicPath(pathname)
  const parts = path.split('/').filter(Boolean)
  const reserved = new Set(['library', 'quote', 'source', 'queue', 'home', 'all', 'users', 'about'])
  if (parts[0] === 'source' && parts[1]) {
    params.set('author', parts[1])
    if (parts[2]) params.set('work', parts[2])
  } else if (path !== '/' && parts.length === 1 && !reserved.has(parts[0])) {
    params.set('handle', parts[0])
  }

  return params.toString()
}

/**
 * Twitter-style pill: new posts accumulate while you read, then one
 * click expands them into the feed.
 */
export default function OldeNewPosts({ sinceId }: { sinceId: number }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const filterQuery = searchParams.toString()
  const [count, setCount] = useState(0)
  const latestIdRef = useRef(sinceId)
  const seenRef = useRef(0)
  const pollGenRef = useRef(0)
  const refreshedAt = useRef(0)

  useEffect(() => {
    const seen = Math.max(readSeen(pathname), sinceId)
    seenRef.current = seen
    if (seen > 0) writeSeen(pathname, seen)
    latestIdRef.current = Math.max(latestIdRef.current, sinceId)
  }, [pathname, sinceId])

  const poll = useCallback(async () => {
    if (document.visibilityState === 'hidden') return
    const gen = pollGenRef.current
    const since = Math.max(sinceId, seenRef.current)
    const query = freshQuery(pathname, new URLSearchParams(filterQuery), since)
    try {
      const res = await fetch(`/api/quotes/fresh?${query}`, { cache: 'no-store' })
      if (!res.ok || gen !== pollGenRef.current) return
      const data = (await res.json()) as { count?: number; latestId?: number }
      if (gen !== pollGenRef.current) return
      const latest = typeof data.latestId === 'number' && data.latestId > 0 ? data.latestId : 0
      if (latest > 0) latestIdRef.current = Math.max(latestIdRef.current, latest)
      const next = typeof data.count === 'number' && data.count > 0 ? data.count : 0
      const unseen = Math.max(sinceId, seenRef.current) >= latest && latest > 0 ? 0 : next
      // A file we just made should land in the wall, not wait on the pill.
      // One refresh for the post just filed. Repeating it re-reads the
      // library from the database on every pass.
      if (
        unseen > 0
        && lastOldePostedAt > refreshedAt.current
        && Date.now() - lastOldePostedAt < 60_000
      ) {
        refreshedAt.current = lastOldePostedAt
        const seen = Math.max(sinceId, seenRef.current, latestIdRef.current)
        seenRef.current = seen
        writeSeen(pathname, seen)
        setCount(0)
        router.refresh()
        return
      }
      setCount(unseen)
    } catch {
      /* keep the last known count */
    }
  }, [filterQuery, pathname, router, sinceId])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void poll()
    }
    void poll()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener(OLDE_POSTED_EVENT, poll)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener(OLDE_POSTED_EVENT, poll)
    }
  }, [poll])

  if (count <= 0) return null

  return (
    <button
      type="button"
      className="olde-new-posts"
      onClick={() => {
        const seen = Math.max(sinceId, seenRef.current, latestIdRef.current)
        seenRef.current = seen
        writeSeen(pathname, seen)
        pollGenRef.current += 1
        setCount(0)
        window.scrollTo(0, 0)
        router.refresh()
      }}
    >
      {oldeNewPostsLabel(count)}
    </button>
  )
}
