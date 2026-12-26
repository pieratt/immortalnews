'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { readSandBookmarks, setSandBookmark, type SandBookmark } from '@/lib/sandBookmarks'

export default function LocalBookmarks({ excludeKeys = [] }: { excludeKeys?: string[] }) {
  const [bookmarks, setBookmarks] = useState<SandBookmark[]>([])
  const visible = bookmarks.filter(bookmark => !excludeKeys.includes(bookmark.key))

  useEffect(() => {
    const refresh = () => setBookmarks(readSandBookmarks())
    refresh()
    window.addEventListener('sand-bookmarks-change', refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener('sand-bookmarks-change', refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  if (!visible.length && excludeKeys.length) return null

  if (!visible.length) {
    return <p className="sand-bookmarks-empty">Nothing bookmarked yet. Star anything on Wvrld and it lands here.</p>
  }

  return (
    <section className="sand-site-section" aria-label="Bookmarks saved in this browser">
      <h2>Bookmarks</h2>
      {visible.map(bookmark => (
        <article key={bookmark.key} className="sand-site-row">
          <span className="sand-site-row-icon is-library" aria-hidden="true">★</span>
          <div className="sand-site-row-copy">
            {bookmark.href.startsWith('/') ? (
              <Link href={bookmark.href}>{bookmark.title}</Link>
            ) : (
              <a href={bookmark.href} target="_blank" rel="noopener noreferrer">{bookmark.title}</a>
            )}
            <small>{bookmark.target === 'url' ? 'Link' : bookmark.target === 'message' ? 'Comment' : 'Object'}</small>
          </div>
          <button
            type="button"
            className="sand-reaction-btn active"
            aria-label="Remove bookmark"
            title="Remove bookmark"
            onClick={() => setSandBookmark(bookmark, false)}
          >
            <span aria-hidden="true">★</span>
          </button>
        </article>
      ))}
    </section>
  )
}
