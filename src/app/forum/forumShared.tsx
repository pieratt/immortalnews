'use client'

import React from 'react'
import useSWR, { mutate } from 'swr'
import { useSession } from 'next-auth/react'
import type { PostData } from '@/app/api/posts/route'
import type { ForumPulse } from '@/lib/forumPulse'
import { ForumFrame, ForumHome } from './ForumBoard'

export async function forumFetcher<T>(url: string): Promise<T> {
  const res = await fetch(url)
  const data = await res.json()
  if (!res.ok || (data && typeof data === 'object' && 'error' in data && !('username' in data))) {
    throw new Error((data as { error?: string })?.error || `Request failed (${res.status})`)
  }
  return data as T
}

/** Don't refetch when the window regains focus. That loop was a Neon bill. */
export const forumLive = {
  revalidateOnFocus: false,
  revalidateIfStale: false,
  dedupingInterval: 60_000,
} as const

/**
 * Refetch every forum list (the board, topic counts, profile pages) now.
 * The lists never refresh on their own, so anything that posts, edits or
 * deletes calls this, or the change would sit unseen until a reload.
 */
export function refreshForumLists() {
  return mutate(key => typeof key === 'string' && key.startsWith('/api/posts?forum=true'))
}

export function useForumPosts() {
  return useSWR<PostData[]>('/api/posts?forum=true&discussions=true', forumFetcher, forumLive)
}

const FORUM_PULSE = '/api/forum/pulse'

/**
 * View counts, what this member has read, and who was last around. Asked for
 * when a page that shows them opens, never on a timer, and at most once a minute.
 */
export function useForumPulse() {
  const { status } = useSession()
  return useSWR<ForumPulse>(status === 'authenticated' ? FORUM_PULSE : null, forumFetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 60_000,
  })
}

/** The member has a thread open: count the view, and clear its unread mark here and now. */
export function markForumSeen(postId: number) {
  void fetch(FORUM_PULSE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postId }),
  }).catch(() => undefined)
  void mutate<ForumPulse>(
    FORUM_PULSE,
    current => current && {
      ...current,
      seen: { ...current.seen, [String(postId)]: new Date().toISOString() },
      // Being in the thread is how its hearts and replies stop being news.
      notes: (current.notes || []).filter(note => note.threadId !== postId),
    },
    { revalidate: false },
  )
}

/** The posts this member has hearted. */
export function useForumLikes() {
  const { status } = useSession()
  return useSWR<{ likedPostIds: (number | null)[] }>(
    status === 'authenticated' ? '/api/likes' : null,
    forumFetcher,
    forumLive,
  )
}

export function ForumFeedShell() {
  const { data: posts, error, isLoading } = useForumPosts()

  if (error) {
    return (
      <ForumFrame>
        <p className="forum-empty">Failed to load discussions. {error.message}</p>
      </ForumFrame>
    )
  }

  if (isLoading || !posts) {
    return (
      <ForumFrame>
        <p className="forum-empty">Loading discussions…</p>
      </ForumFrame>
    )
  }

  return <ForumHome posts={posts} />
}
