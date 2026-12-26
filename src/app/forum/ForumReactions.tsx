'use client'

import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { useSession } from 'next-auth/react'
import useSWR, { mutate as mutateAll } from 'swr'
import {
  FORUM_REACTIONS,
  forumReactionNames,
  type ForumReaction,
} from '@/lib/forumReactions'
import { forumAnnounced, NO_FORUM_POINTS, pressedForumPoint, type ForumPointTally } from '@/lib/forumPoints'
import { forumFetcher } from './forumShared'
import './forum-reactions.css'

// Fetched when a member first opens it, not with the page.
const ForumEmojiPicker = dynamic(() => import('./ForumEmojiPicker'), {
  ssr: false,
  loading: () => <span className="forum-emoji-note">Loading…</span>,
})

/** Room the picker needs above the button. With less, it opens underneath. */
const PICKER_ROOM = 430

type Answer = {
  reactions: Record<number, ForumReaction[]>
  /** The +1s on each post. */
  points?: Record<number, ForumPointTally>
  /** The threads flagged as announcements, and until when. */
  announced?: Record<number, string>
}

const SCOPE_KEY = '/api/forum/reactions?posts='
const scopeOptions = { revalidateOnFocus: false, revalidateIfStale: false, dedupingInterval: 30_000 } as const

/** Ask again for what sits around the open thread: after its announcement flag changes, say. */
export function refreshForumReactionScope() {
  return mutateAll(key => typeof key === 'string' && key.startsWith(SCOPE_KEY))
}

/** Until when this thread is an announcement, or null. Inside a ForumReactionScope. */
export function useForumAnnouncedUntil(postId: number): string | null {
  const key = useContext(Scope)
  const { data } = useSWR<Answer>(key, forumFetcher, scopeOptions)
  const until = data?.announced?.[postId] || null
  return forumAnnounced(until) ? until : null
}

/**
 * +1 on a post: press to give the author a point, press again to take it back.
 * On one's own post it only shows what the post has been given.
 */
export function ForumPoint({ postId, own }: { postId: number; own?: boolean }) {
  const key = useContext(Scope)
  const { status } = useSession()
  const { data, mutate } = useSWR<Answer>(key, forumFetcher, scopeOptions)
  const [problem, setProblem] = useState('')
  const tally = data?.points?.[postId] || NO_FORUM_POINTS
  const can = status === 'authenticated' && Boolean(key) && !own

  useEffect(() => {
    if (!problem) return
    const timer = window.setTimeout(() => setProblem(''), 4000)
    return () => window.clearTimeout(timer)
  }, [problem])

  const press = () => {
    if (!can) return
    setProblem('')
    const put = (point: ForumPointTally) => (current?: Answer): Answer => ({
      reactions: current?.reactions || {},
      announced: current?.announced,
      points: { ...(current?.points || {}), [postId]: point },
    })
    void mutate(
      async current => {
        const res = await fetch('/api/forum/points', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ postId }),
        })
        const body = await res.json().catch(() => null)
        if (!res.ok || typeof body?.point?.count !== 'number') throw new Error(body?.error || 'That did not work. Try again.')
        return put(body.point)(current)
      },
      { optimisticData: put(pressedForumPoint(tally)), rollbackOnError: true, revalidate: false },
    ).catch(error => setProblem(error instanceof Error ? error.message : 'That did not work. Try again.'))
  }

  // A member's own post with no points yet has nothing to show and nothing to press.
  if (own && !tally.count) return null
  const label = own
    ? `${tally.count} ${tally.count === 1 ? 'point' : 'points'}`
    : tally.mine ? 'Take your point back' : 'Give this post a point'
  return (
    <span className="forum-point-wrap">
      <button
        type="button"
        className={`forum-point${tally.mine ? ' is-mine' : ''}${tally.count ? '' : ' is-unused'}`}
        onClick={press}
        disabled={!can}
        aria-pressed={own ? undefined : tally.mine}
        aria-label={label}
        title={label}
      >
        {/* The tally once there is one; until then, the +1 on offer. */}
        +{tally.count || 1}
      </button>
      {problem && <span className="forum-reaction-problem" role="alert">{problem}</span>}
    </span>
  )
}

const Scope = createContext<string | null>(null)

/** Around a thread: its posts ask for their reactions together, in one request. */
export function ForumReactionScope({ postIds, children }: { postIds: number[]; children: React.ReactNode }) {
  const { status } = useSession()
  const key = status === 'authenticated' && postIds.length
    ? `${SCOPE_KEY}${[...postIds].sort((a, b) => a - b).join(',')}`
    : null
  return <Scope.Provider value={key}>{children}</Scope.Provider>
}

/** What the member's press will come to, shown before the server answers. */
export function pressedForumReaction(list: ForumReaction[], emoji: string, me: string): ForumReaction[] {
  const there = list.find(item => item.emoji === emoji)
  if (!there) return [...list, { emoji, count: 1, mine: true, names: me ? [me] : [] }]
  if (!there.mine) {
    return list.map(item => item === there
      ? { ...item, count: item.count + 1, mine: true, names: me ? [...item.names, me] : item.names }
      : item)
  }
  return list
    .map(item => item === there
      ? { ...item, count: item.count - 1, mine: false, names: item.names.filter(name => name !== me) }
      : item)
    .filter(item => item.count > 0)
}

/**
 * The emoji under a post: the house row, always there, then any others that
 * were used, each with its count. Pressing one adds yours or takes it back,
 * and the face at the end opens a picker with every emoji in it.
 */
export default function ForumReactions({ postId }: { postId: number }) {
  const key = useContext(Scope)
  const { data: session, status } = useSession()
  const { data, mutate } = useSWR<Answer>(key, forumFetcher, {
    revalidateOnFocus: false,
    revalidateIfStale: false,
    dedupingInterval: 30_000,
  })
  const [open, setOpen] = useState(false)
  const [below, setBelow] = useState(false)
  const [problem, setProblem] = useState('')
  const trayRef = useRef<HTMLSpanElement>(null)
  const list = data?.reactions?.[postId] || []
  const me = session?.user?.name || ''
  const can = status === 'authenticated' && Boolean(key)

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent | TouchEvent) => {
      if (!trayRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    if (!problem) return
    const timer = window.setTimeout(() => setProblem(''), 4000)
    return () => window.clearTimeout(timer)
  }, [problem])

  const press = (emoji: string) => {
    if (!can) return
    setOpen(false)
    setProblem('')
    const put = (reactions: ForumReaction[]) => (current?: Answer): Answer => ({
      ...current,
      reactions: { ...(current?.reactions || {}), [postId]: reactions },
    })
    void mutate(
      async current => {
        const res = await fetch('/api/forum/reactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ postId, emoji }),
        })
        const body = await res.json().catch(() => null)
        if (!res.ok || !Array.isArray(body?.reactions)) throw new Error(body?.error || 'That did not work. Try again.')
        return put(body.reactions)(current)
      },
      { optimisticData: put(pressedForumReaction(list, emoji, me)), rollbackOnError: true, revalidate: false },
    ).catch(error => setProblem(error instanceof Error ? error.message : 'That did not work. Try again.'))
  }

  // The house row is always there to press. Anything else follows, in the order it first appeared.
  const house: readonly string[] = FORUM_REACTIONS
  const shown: ForumReaction[] = [
    ...house.map(emoji => list.find(item => item.emoji === emoji) || { emoji, count: 0, mine: false, names: [] }),
    ...list.filter(item => !house.includes(item.emoji)),
  ]

  return (
    <span className="forum-reactions">
      {shown.map(reaction => (
        <button
          key={reaction.emoji}
          type="button"
          className={`forum-reaction${reaction.mine ? ' is-mine' : ''}${reaction.count ? '' : ' is-unused'}`}
          onClick={() => press(reaction.emoji)}
          disabled={!can}
          aria-pressed={reaction.mine}
          aria-label={reaction.count ? `${reaction.emoji} ${reaction.count}: ${forumReactionNames(reaction)}` : reaction.emoji}
          title={reaction.count ? forumReactionNames(reaction) : undefined}
        >
          <span className="forum-reaction-emoji" aria-hidden>{reaction.emoji}</span>
          {reaction.count > 0 && <span className="forum-reaction-count">{reaction.count}</span>}
        </button>
      ))}
      <span className="forum-reaction-add" ref={trayRef}>
        <button
          type="button"
          className="forum-reaction-more"
          onClick={event => {
            setBelow(event.currentTarget.getBoundingClientRect().top < PICKER_ROOM)
            setOpen(shown => !shown)
          }}
          disabled={!can}
          aria-expanded={open}
          aria-label="Another emoji"
          title="Another emoji"
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M8.5 14.5c.9 1.1 2.1 1.7 3.5 1.7s2.6-.6 3.5-1.7M9 9.5v.5M15 9.5v.5" />
          </svg>
        </button>
        {open && (
          <span className={below ? 'forum-reaction-tray is-below' : 'forum-reaction-tray'} role="dialog" aria-label="Another emoji">
            <ForumEmojiPicker onPick={press} />
          </span>
        )}
      </span>
      {problem && <span className="forum-reaction-problem" role="alert">{problem}</span>}
    </span>
  )
}
