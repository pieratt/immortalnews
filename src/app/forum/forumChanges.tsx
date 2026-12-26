'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { FORUM_CHANGES_LATEST, forumChangesNews } from '@/lib/forumChangelog'

const SEEN_KEY = 'forum-changes-seen'
const SEEN_EVENT = 'forum-changes-seen'

/** Whether the changelog has a day this member has not opened it since. Kept on this device only. */
function useChangesNews(): boolean {
  const [news, setNews] = useState(false)
  useEffect(() => {
    const read = () => {
      try {
        setNews(forumChangesNews(localStorage.getItem(SEEN_KEY)))
      } catch {
        setNews(false)
      }
    }
    read()
    window.addEventListener(SEEN_EVENT, read)
    window.addEventListener('storage', read)
    return () => {
      window.removeEventListener(SEEN_EVENT, read)
      window.removeEventListener('storage', read)
    }
  }, [])
  return news
}

/** Opening the changelog counts as having seen everything in it. */
export function useMarkChangesSeen() {
  useEffect(() => {
    try {
      localStorage.setItem(SEEN_KEY, FORUM_CHANGES_LATEST)
    } catch {
      return
    }
    window.dispatchEvent(new Event(SEEN_EVENT))
  }, [])
}

/** The Changelog link, with a small dot while there is something new in it. */
export function ForumChangesLink({ className, current }: { className: string; current: boolean }) {
  const news = useChangesNews()
  return (
    <Link
      href="/forum/changelog"
      className={`${className}${current ? ' is-current' : ''}`}
      aria-label={news ? 'Changelog, something new' : undefined}
    >
      Changelog
      {news ? <span className="forum-news-dot" aria-hidden /> : null}
    </Link>
  )
}
