'use client'

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { signIn, signOut, useSession } from 'next-auth/react'
import useSWR from 'swr'
import {
  forumFetcher,
  forumLive,
  markForumSeen,
  refreshForumLists,
  useForumPosts,
  useForumPulse,
} from './forumShared'
import ForumBomb from './ForumBomb'
import ForumChat from './ForumChat'
import ForumLinkEmbed, { ForumEmbeds, useForumEmbed } from './ForumLinkEmbed'
import { ForumSettingsLink } from './ForumSettings'
import ForumReactions, { ForumPoint, ForumReactionScope, refreshForumReactionScope, useForumAnnouncedUntil } from './ForumReactions'
import ForumRowImage from './ForumRowImage'
import { publishForumImages, publishForumLink, subscribeForumImages, subscribeForumLinks } from './forumPaste'
import { imagesFromClipboard, prepareOldeUpload } from '@/app/wvrld/oldeImageFile'
import {
  FORUM_SPOILER,
  FORUM_TITLE_LIMIT,
  activityRows,
  discussionRows,
  forumAgo,
  forumQuoteMark,
  forumTime,
  forumTitleLine,
  forumUnread,
  hideForumSpoilers,
  splitForumTitle,
  stripForumQuote,
  type BoardDiscussion,
  type BoardPost,
} from '@/lib/forumRows'
import {
  ForumMarkdown,
  ForumSpoilerLine,
  forumBodyWithoutTitle,
  forumMentionNames,
  type ForumMembers,
} from '@/lib/forumMarkdown'
import { FORUM_TOPICS, FORUM_TOPIC_CHOICES, FORUM_TOPIC_EMOJI, FORUM_TOPIC_LABELS, forumTopic, type ForumTopic } from '@/lib/forumVeil'
import { isImageUrl } from '@/lib/utils'
import { forumEmbedTitle, forumEmbedUrls, forumLinkOnly } from '@/lib/forumEmbeds'
import { FORUM_ANNOUNCE_SPANS, forumAnnounced, type ForumAnnounceSpan } from '@/lib/forumPoints'
import { FORUM_NAME } from '@/lib/siteHosts'
import { readForumEntry } from '@/lib/forumEntry'
import { ForumChangesLink } from './forumChanges'
import { highlightedIn } from './forumHighlight'
import { useForumMentionPicker } from './forumMentionPicker'

function PersonName({
  author,
  className,
}: {
  author: { username: string; slug: string }
  className?: string
}) {
  const classes = ['forum-name', className].filter(Boolean).join(' ')
  if (!author.slug) return <span className={classes}>{author.username}</span>
  return (
    <Link href={`/forum/u/${author.slug}`} className={classes}>
      {author.username}
    </Link>
  )
}

type ForumMe = {
  username: string
  slug: string
  avatarUrl: string | null
}

function useForumMe() {
  const { status } = useSession()
  const { data } = useSWR<{ profile?: ForumMe }>(
    status === 'authenticated' ? '/api/users/me' : null,
    async (url: string) => {
      const res = await fetch(url)
      if (!res.ok) return {}
      return res.json()
    },
    { revalidateOnFocus: false, revalidateIfStale: false, dedupingInterval: 60_000 },
  )
  return { status, profile: data?.profile }
}

/** One box for whichever a person is holding: their address, or an invite link. */
function ForumLogin({ onInvite }: { onInvite: (code: string) => void }) {
  const { status } = useSession()
  const [identity, setIdentity] = useState('')
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const [error, setError] = useState('')

  if (status === 'authenticated') return null

  if (sentTo) {
    return (
      <div className="forum-login">
        <p>Check your inbox.</p>
        <button type="button" className="forum-text-button" onClick={() => setSentTo('')}>
          Try again
        </button>
      </div>
    )
  }

  return (
    <form
      id="forum-login"
      className="forum-login"
      onSubmit={async event => {
        event.preventDefault()
        const entry = readForumEntry(identity)
        if (!entry) {
          setError('Enter an invite link, your email or your username.')
          return
        }
        if (entry.kind === 'invite') {
          onInvite(entry.code)
          return
        }
        setSending(true)
        setError('')
        if (entry.kind === 'word') {
          // A member's name sends the link to the address on their account;
          // anything else that could be an invite code is tried as one.
          try {
            const res = await fetch('/api/forum/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: entry.name }),
            })
            if (res.ok) setSentTo(entry.name)
            else if (res.status === 404 && entry.code) onInvite(entry.code)
            else setError(res.status === 404 ? 'Not on the list.' : 'Could not send a link.')
          } catch {
            setError('Could not send a link.')
          }
          setSending(false)
          return
        }
        try {
          const result = await signIn('email', {
            email: entry.email,
            redirect: false,
            callbackUrl: `${window.location.origin}/forum`,
          })
          if (!result || result.error) {
            setError('Not on the list.')
          } else {
            setSentTo(entry.email)
          }
        } catch {
          setError('Could not send a link.')
        }
        setSending(false)
      }}
    >
      <input
        id="forum-identity"
        type="text"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus
        aria-label="Invite link, email or username"
        value={identity}
        onChange={event => setIdentity(event.target.value)}
        placeholder="Invite link, email or username"
      />
      <button type="submit" className="forum-gate-button" disabled={sending || status === 'loading'}>
        {sending ? '…' : 'Enter'}
      </button>
      {error && <p>{error}</p>}
    </form>
  )
}

/** A guest holding an invite link: a name and an address, and they are in. */
function ForumJoin({ code, onSignIn }: { code: string; onSignIn: () => void }) {
  const [invite, setInvite] = useState<{ open: boolean; inviter: string | null } | null | undefined>(undefined)
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    fetch(`/api/forum/invites/${encodeURIComponent(code)}`)
      .then(res => (res.ok ? res.json() : null))
      .then(data => { if (live) setInvite(data) })
      .catch(() => { if (live) setInvite(null) })
    return () => { live = false }
  }, [code])

  if (invite === undefined) return <p className="forum-gate-error">…</p>

  if (!invite || !invite.open) {
    return (
      <div className="forum-login">
        <p>{invite ? 'This invite link has already been used.' : 'This invite link is not valid.'}</p>
        <button type="button" className="forum-text-button" onClick={onSignIn}>
          Back
        </button>
      </div>
    )
  }

  return (
    <form
      className="forum-login"
      onSubmit={async event => {
        event.preventDefault()
        setSending(true)
        setError('')
        try {
          const res = await fetch('/api/forum/join', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, username, email }),
          })
          const data = await res.json().catch(() => ({}))
          if (!res.ok) {
            setError(typeof data.error === 'string' ? data.error : 'Could not join.')
            setSending(false)
            return
          }
          // Hard load so SessionProvider picks up the new cookie.
          window.location.assign('/forum')
        } catch {
          setError('Could not join.')
          setSending(false)
        }
      }}
    >
      <p>{invite.inviter ? `@${invite.inviter} invited you.` : 'You are invited.'}</p>
      <label htmlFor="forum-join-username">Username</label>
      <input
        id="forum-join-username"
        type="text"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus
        maxLength={24}
        value={username}
        onChange={event => setUsername(event.target.value)}
        placeholder="yourname"
      />
      <label htmlFor="forum-join-email">Email</label>
      <input
        id="forum-join-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        value={email}
        onChange={event => setEmail(event.target.value)}
        placeholder="you@email.com"
      />
      <p>Your email is how you sign in next time, so check the spelling.</p>
      <button type="submit" className="forum-gate-button" disabled={sending}>
        {sending ? '…' : 'Join'}
      </button>
      {error && <p>{error}</p>}
      <button type="button" className="forum-text-button" onClick={onSignIn}>
        Back
      </button>
    </form>
  )
}

function ForumTopics() {
  const pathname = usePathname()
  const params = useSearchParams()
  // Front page (/forum) mixes every topic — only highlight when ?topic= is set.
  const current =
    pathname === '/forum' && params.get('topic')
      ? forumTopic(params.get('topic'))
      : null
  // How many posts sit in each topic, from the same list the front page shows.
  const { data: posts } = useForumPosts()
  const counts = new Map<string, number>()
  for (const row of posts ? discussionRows(posts as BoardPost[]) : []) {
    counts.set(row.topic, (counts.get(row.topic) || 0) + 1)
  }

  return (
    <nav className="forum-topics" aria-label="Topics">
      {/* A retired topic keeps its place only while it still has posts to show. */}
      {FORUM_TOPICS.filter(topic => FORUM_TOPIC_CHOICES.includes(topic) || counts.get(topic)).map(topic => (
        <Link
          key={topic}
          href={`/forum?topic=${topic}`}
          className={current === topic ? 'is-current' : undefined}
          aria-current={current === topic ? 'page' : undefined}
        >
          <span className="forum-mark" aria-hidden>{FORUM_TOPIC_EMOJI[topic]}</span>
          {FORUM_TOPIC_LABELS[topic]}
          {posts && <span className="forum-topic-count">{counts.get(topic) || 0}</span>}
        </Link>
      ))}
    </nav>
  )
}

const HEART_PATH = 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z'

/**
 * Hearts and replies on your posts that you have not been back to see: a mark,
 * a name and a word of time. Each leads to the post, and opening that thread
 * is what clears them.
 */
function ForumNotes({ className }: { className: string }) {
  const { data } = useForumPulse()
  const notes = data?.notes || []
  if (!notes.length) return null
  return (
    <div className={`forum-active forum-notes ${className}`}>
      <span className="forum-active-label">New for you</span>
      {notes.map(note => {
        const says = note.kind === 'like' ? `${note.username} liked your post` : `${note.username} replied to you`
        return (
          <Link
            key={`${note.kind}-${note.postId}-${note.slug}`}
            href={`/forum/post/${note.threadId}#post-${note.postId}`}
            className="forum-active-row forum-note"
            aria-label={says}
            title={says}
          >
            <span className={`forum-note-mark is-${note.kind}`} aria-hidden>
              {note.kind === 'like'
                ? <svg viewBox="0 0 24 24"><path d={HEART_PATH} /></svg>
                : '↩'}
            </span>
            <span className="forum-active-name">{note.username}</span>
            <span className="forum-active-time">{forumAgo(note.at)}</span>
          </Link>
        )
      })}
    </div>
  )
}

/**
 * Who was last around, yourself included. Quiet by design: a name and a word
 * of time, newest first.
 */
function ForumLastActive({ className }: { className: string }) {
  const { data } = useForumPulse()
  const others = (data?.active || []).slice(0, 6)
  if (!others.length) return null
  return (
    <div className={`forum-active ${className}`}>
      <span className="forum-active-label">Last active</span>
      {others.map(person => {
        const ago = forumAgo(person.at)
        return (
          <Link
            key={person.slug}
            href={`/forum/u/${person.slug}`}
            className={ago === 'now' ? 'forum-active-row is-here' : 'forum-active-row'}
          >
            <span className="forum-active-name">{person.username}</span>
            <span className="forum-active-time">{ago}</span>
          </Link>
        )
      })}
    </div>
  )
}

function ForumRail() {
  const { profile } = useForumMe()
  const { data: pulse } = useForumPulse()
  const points = pulse?.points || 0
  const pathname = usePathname()
  const router = useRouter()
  const onSettings = pathname === '/forum/settings'

  return (
    <aside className="forum-rail">
      <div className="forum-lockup">
        <Link href="/forum" className="forum-lockup-name" aria-label={FORUM_NAME}>
          <svg viewBox="0 0 168 112" aria-hidden>
            <path id="forum-lockup-arc" d="M 22 94 A 62 62 0 0 1 146 94" fill="none" />
            <text className="forum-lockup-arch">
              <textPath href="#forum-lockup-arc" startOffset="50%" textAnchor="middle">EXPLODERS</textPath>
            </text>
            <text className="forum-lockup-year" x="59" y="70" textAnchor="middle">20</text>
            <text className="forum-lockup-year" x="116" y="70" textAnchor="middle">27</text>
            <text className="forum-lockup-club" x="84" y="108" textAnchor="middle">
              CL<tspan rotate="-9">U</tspan><tspan rotate="0">B</tspan>
            </text>
          </svg>
        </Link>
        <ForumBomb small onPress={() => router.push('/forum')} />
      </div>
      <div className="forum-rail-nav">
        <ForumTopics />
        <hr className="forum-rail-rule" />
        <div className="forum-rail-account">
          <Link
            href="/forum/new"
            className={`forum-rail-item${pathname === '/forum/new' ? ' is-current' : ''}`}
          >
            New Post
          </Link>
          {profile?.slug ? (
            <Link
              href={`/forum/u/${profile.slug}`}
              className={`forum-rail-item${pathname === `/forum/u/${profile.slug}` ? ' is-current' : ''}`}
              aria-label={`Profile, @${profile.username}${points ? `, ${points} ${points === 1 ? 'point' : 'points'}` : ''}`}
            >
              Profile
              {points > 0 && <span className="forum-rail-points" title="Points your posts have been given">+{points}</span>}
            </Link>
          ) : (
            <span className="forum-login-wait">…</span>
          )}
          <Link
            href="/forum/invites"
            className={`forum-rail-item${pathname === '/forum/invites' ? ' is-current' : ''}`}
          >
            Invites
          </Link>
          <Link
            href="/forum/members"
            className={`forum-rail-item${pathname === '/forum/members' ? ' is-current' : ''}`}
          >
            Members
          </Link>
          <ForumChangesLink className="forum-rail-item forum-rail-changes" current={pathname === '/forum/changelog'} />
          <ForumSettingsLink current={onSettings} />
          <button
            type="button"
            className="forum-rail-item forum-rail-signout"
            onClick={() => signOut({ callbackUrl: '/forum' })}
          >
            Sign out
          </button>
        </div>
        <ForumNotes className="forum-rail-active" />
        <ForumLastActive className="forum-rail-active" />
      </div>
    </aside>
  )
}

function ForumMark({ topic, large = false }: { topic?: string | null; large?: boolean }) {
  return (
    <span className={large ? 'forum-mark is-large' : 'forum-mark'} aria-hidden>
      {FORUM_TOPIC_EMOJI[forumTopic(topic)]}
    </span>
  )
}

function sameForumPerson(
  a: { username: string; slug?: string },
  b: { username: string; slug?: string },
) {
  if (a.slug && b.slug) return a.slug === b.slug
  return a.username === b.username
}

function authorInitial(name: string) {
  const first = Array.from(name.trim().replace(/^@/, ''))[0]
  return first || '?'
}

function PersonFace({
  author,
}: {
  author: { username: string; slug?: string; avatarUrl: string | null }
}) {
  const face = <AuthorAvatar author={author} size={20} />
  if (!author.slug) return <span className="forum-face">{face}</span>
  return (
    <Link href={`/forum/u/${author.slug}`} className="forum-face" aria-label={author.username}>
      {face}
    </Link>
  )
}

export function AuthorAvatar({ author, size = 40 }: { author: { username: string; avatarUrl: string | null }; size?: number }) {
  if (author.avatarUrl) {
    return (
      <img
        className="forum-avatar"
        src={author.avatarUrl}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <span className="forum-avatar forum-avatar-fallback" style={{ width: size, height: size }} aria-hidden>
      {authorInitial(author.username)}
    </span>
  )
}

export type ForumBannerSlide = {
  id: string
  url: string
  focusY?: number
  username: string | null
}

function clampBannerFocusY(value: unknown, fallback = 50) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(100, Math.max(0, value))
    : fallback
}

function ForumHeadline({
  slides,
  canChange = false,
  onUpload,
  onFocusY,
}: {
  slides: ForumBannerSlide[]
  canChange?: boolean
  onUpload?: (file: File) => Promise<void>
  onFocusY?: (id: string, focusY: number) => Promise<void>
}) {
  const [index, setIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  // Only the framing this person is dragging right now (until its save lands).
  // Everything else follows the shared copy, so other members' edits show up.
  const [localFocus, setLocalFocus] = useState<{ id: string; focusY: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [flash, setFlash] = useState<{ n: number; ok: boolean } | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const dragRef = useRef<{
    id: number
    startY: number
    fromY: number
    overY: number
    moved: boolean
    slideId: string
  } | null>(null)
  const suppressClickRef = useRef(false)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingFocusRef = useRef<{ id: string; focusY: number } | null>(null)
  const onFocusYRef = useRef(onFocusY)
  const currentId = slides[0]?.id

  useEffect(() => {
    setIndex(0)
  }, [currentId])

  useEffect(() => {
    onFocusYRef.current = onFocusY
  }, [onFocusY])

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
      // Leaving mid-debounce still saves the last framing.
      const pending = pendingFocusRef.current
      pendingFocusRef.current = null
      if (pending) void onFocusYRef.current?.(pending.id, pending.focusY).catch(() => {})
    }
  }, [])

  const count = slides.length
  const slide = count ? slides[index % count] : null
  const focusY = !slide
    ? 50
    : localFocus?.id === slide.id
      ? localFocus.focusY
      : clampBannerFocusY(slide.focusY)

  const showFlash = (ok: boolean) => {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
    const reveal = () => {
      // New key each time so the fade restarts when saves land back to back.
      setFlash(prev => ({ n: (prev?.n ?? 0) + 1, ok }))
      flashTimerRef.current = setTimeout(() => setFlash(null), 8000)
    }
    // Let the drag settle before the pill shows. Failures show immediately.
    flashTimerRef.current = setTimeout(reveal, ok ? 1400 : 0)
  }

  const scheduleSave = (id: string, nextY: number) => {
    pendingFocusRef.current = { id, focusY: nextY }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(async () => {
      const pending = pendingFocusRef.current
      pendingFocusRef.current = null
      saveTimerRef.current = null
      if (!pending || !onFocusY) return
      try {
        await onFocusY(pending.id, pending.focusY)
        // The shared copy now carries this framing; hand control back to it
        // unless a newer drag has already moved on.
        setLocalFocus(current =>
          current && current.id === pending.id && current.focusY === pending.focusY
            ? null
            : current,
        )
        showFlash(true)
      } catch {
        // Keep the local framing on screen; the next drag retries.
        showFlash(false)
      }
    }, 750)
  }

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!canChange || !onFocusY || !slide || !imgRef.current) return
    if (event.button !== 0) return
    const img = imgRef.current
    const box = event.currentTarget.getBoundingClientRect()
    const naturalW = img.naturalWidth
    const naturalH = img.naturalHeight
    if (!naturalW || !naturalH || box.height < 1) return
    // Width is locked to the frame. Cover scale is whatever axis fills first;
    // the leftover height is the distance a vertical drag can travel.
    const scale = Math.max(box.width / naturalW, box.height / naturalH)
    const overY = Math.max(0, naturalH * scale - box.height)
    dragRef.current = {
      id: event.pointerId,
      startY: event.clientY,
      fromY: focusY,
      overY: Math.max(overY, box.height),
      moved: false,
      slideId: slide.id,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    event.preventDefault()
  }

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.id) return
    const dy = event.clientY - drag.startY
    if (!drag.moved && Math.abs(dy) < 3) return
    drag.moved = true
    setDragging(true)
    const nextY = Math.min(100, Math.max(0, drag.fromY - (dy * 100) / drag.overY))
    setLocalFocus({ id: drag.slideId, focusY: nextY })
    scheduleSave(drag.slideId, nextY)
  }

  const onPointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.id) return
    suppressClickRef.current = drag.moved
    dragRef.current = null
    setDragging(false)
  }

  const advance = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    if (count > 1) setIndex(i => (i + 1) % count)
  }

  const pickImage = async (file: File | undefined) => {
    if (!file || !onUpload || busy) return
    setBusy(true)
    try {
      await onUpload(file)
      showFlash(true)
    } catch {
      showFlash(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className={[
        'forum-banner',
        canChange ? 'is-mutable' : '',
        dragging ? 'is-dragging' : '',
      ].filter(Boolean).join(' ')}
    >
      {slide ? (
        <div
          role={count > 1 ? 'button' : undefined}
          tabIndex={count > 1 ? 0 : undefined}
          className={`forum-banner-face${canChange ? ' is-editable' : ''}`}
          aria-label={count > 1 ? 'Next banner' : undefined}
          onClick={advance}
          onKeyDown={event => {
            if (count > 1 && (event.key === 'Enter' || event.key === ' ')) {
              event.preventDefault()
              advance()
            }
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={slide.url}
            alt=""
            draggable={false}
            style={{ ['--forum-banner-y' as string]: `${focusY}%` }}
          />
        </div>
      ) : (
        <div className="forum-banner-face is-empty" />
      )}
      {(count > 0 || canChange) && (
        <div className="forum-banner-dots">
          {slides.map((item, dot) => (
            <button
              key={item.id}
              type="button"
              className={dot === index % count ? 'is-on' : undefined}
              aria-label={item.username ? `Banner by ${item.username}` : `Banner ${dot + 1}`}
              title={item.username ? `@${item.username}` : undefined}
              onClick={() => setIndex(dot)}
            />
          ))}
          {canChange && (
            <label className="forum-banner-add">
              {busy ? '…' : '+'}
              <input
                type="file"
                accept="image/*"
                disabled={busy}
                aria-label="Add banner image"
                onChange={event => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  void pickImage(file)
                }}
              />
            </label>
          )}
        </div>
      )}
      {flash && (
        <span
          key={flash.n}
          className={`forum-banner-saved${flash.ok ? '' : ' is-error'}`}
          role="status"
        >
          {flash.ok ? 'Saved' : 'Not saved'}
        </span>
      )}
    </div>
  )
}

/**
 * Persistent board chrome. Lives in the forum layout so rail modals
 * (Settings, etc.) stay open across page changes — same idea as wvrld’s west rail.
 * Logged out: only the centered Sign in form. Nothing else.
 */
/** The front door: a bomb. Pressing it asks for an invite link or an address. */
function ForumGate() {
  const { status } = useSession()
  const linked = useSearchParams().get('invite') || ''
  const [inviteCode, setInviteCode] = useState(linked)
  const [open, setOpen] = useState(Boolean(linked))

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <main className="forum-gate">
      <ForumBomb onPress={() => setOpen(true)} />
      {open && status !== 'loading' && (
        <div className="forum-gate-veil" onMouseDown={event => {
          if (event.target === event.currentTarget) setOpen(false)
        }}>
          <div className="forum-gate-card" role="dialog" aria-modal="true" aria-label="Enter">
            {inviteCode ? (
              <ForumJoin code={inviteCode} onSignIn={() => setInviteCode('')} />
            ) : (
              <ForumLogin onInvite={setInviteCode} />
            )}
          </div>
        </div>
      )}
    </main>
  )
}

export function ForumShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { status } = useSession()
  const gated = pathname === '/forum/gate'
  const lockedOut = !gated && status !== 'authenticated'

  useEffect(() => {
    if (status !== 'authenticated') return
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null
      if (target?.closest('.sand-modal, .olde-window, .forum-chat, [role="dialog"]')) return
      const images = imagesFromClipboard(event.clipboardData)
      if (images.length) {
        event.preventDefault()
        const caught = publishForumImages(images)
        if (!caught) router.push('/forum/new')
        return
      }
      // A link pasted onto the page itself, not into a box, starts a post about it.
      if (target?.closest('input, textarea, select, [contenteditable]')) return
      const link = forumLinkOnly(event.clipboardData?.getData('text/plain'))
      if (!link) return
      event.preventDefault()
      const caught = publishForumLink(link)
      if (!caught) router.push('/forum/new')
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [status, router])

  useEffect(() => {
    if (gated) return
    const html = document.documentElement
    const previous = {
      background: html.style.backgroundColor,
      c1: html.style.getPropertyValue('--c1'),
      c2: html.style.getPropertyValue('--c2'),
      scheme: html.style.colorScheme,
    }
    html.style.backgroundColor = '#0a0a0a'
    html.style.setProperty('--c1', '#0a0a0a')
    html.style.setProperty('--c2', '#ededed')
    html.style.colorScheme = 'dark'
    // A phone tints its own bars from this tag, and the host app sets it white.
    const themes = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'))
    const themeWas = themes.map(meta => meta.content)
    for (const meta of themes) meta.content = '#0a0a0a'
    return () => {
      themes.forEach((meta, index) => { meta.content = themeWas[index] })
      html.style.backgroundColor = previous.background
      html.style.setProperty('--c1', previous.c1)
      html.style.setProperty('--c2', previous.c2)
      html.style.colorScheme = previous.scheme
    }
  }, [gated])

  if (gated) return <>{children}</>

  if (lockedOut) {
    return (
      <div className="forum-board">
        <ForumGate />
      </div>
    )
  }

  return (
    <div className="forum-board">
      <main className="forum-board-main">
        <ForumRail />
        <div className="forum-stage">{children}</div>
        {/* Phones: the account links ride a bar along the bottom, and the way out waits down here. */}
        <footer className="forum-foot">
          <ForumNotes className="forum-foot-active" />
          <ForumLastActive className="forum-foot-active" />
          <ForumChangesLink className="forum-foot-changes" current={pathname === '/forum/changelog'} />
          <button
            type="button"
            className="forum-foot-signout"
            onClick={() => signOut({ callbackUrl: '/forum' })}
          >
            Sign out
          </button>
        </footer>
      </main>
      <ForumChat />
    </div>
  )
}

/** Page body inside ForumShell. Rail is owned by the shell. */
export function ForumFrame({
  children,
}: {
  crumb?: { href: string; label: string }
  children: React.ReactNode
}) {
  return <>{children}</>
}

function DiscussionTable({
  rows,
  showReplies = true,
}: {
  rows: BoardDiscussion[]
  showReplies?: boolean
}) {
  const { profile } = useForumMe()
  const { data: pulse } = useForumPulse()
  if (!rows.length) {
    return <p className="forum-empty">Nothing here.</p>
  }

  return (
    <div className="forum-panel">
      <table className="forum-table">
        {showReplies && (
          <thead>
            <tr>
              <th scope="col" aria-label="Thread" />
              <th scope="col" className="forum-col-replies">replies</th>
              <th scope="col" className="forum-col-views">views</th>
              <th scope="col" className="forum-col-last">last post</th>
              <th scope="col" className="forum-col-image">last image</th>
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map(row => {
            const repliers = row.participants.filter(person => !sameForumPerson(person, row.author))
            const views = pulse?.views[String(row.id)] || 0
            const unread = Boolean(showReplies && pulse && profile && forumUnread(row, pulse.seen, profile))
            return (
            <tr key={row.id}>
              <td>
                <div className="forum-discussion">
                  <div className="forum-discussion-copy">
                    {row.parent && (
                      <Link href={`/forum/post/${row.parent.id}`} className="forum-row-crumb">
                        ← {row.parent.title}
                      </Link>
                    )}
                    <div className="forum-discussion-line">
                      {unread && <span className="forum-unread" role="img" aria-label="New since you last read it" />}
                      <PersonFace author={row.author} />
                      <Link
                        href={`/forum/post/${row.hrefId}`}
                        className={forumAnnounced(row.announcedUntil) ? 'forum-discussion-title is-announcement' : 'forum-discussion-title'}
                      >
                        {row.title}
                      </Link>
                    </div>
                    <div className="forum-discussion-meta">
                      {repliers.length > 0 && (
                        <span className="forum-discussion-faces">
                          {repliers.slice(0, 4).map(person => (
                            <PersonFace key={`${row.id}-${person.slug || person.username}`} author={person} />
                          ))}
                          {repliers.length > 4 && (
                            <span className="forum-discussion-more">+{repliers.length - 4}</span>
                          )}
                        </span>
                      )}
                      <ForumMark topic={row.topic} />
                      <span>{FORUM_TOPIC_LABELS[forumTopic(row.topic)]}</span>
                      {/* Phones drop the side columns, so the tally and the time ride along here. */}
                      <span className="forum-discussion-when">
                        {showReplies && row.replies > 0 && (
                          <span>{row.replies} {row.replies === 1 ? 'reply' : 'replies'}</span>
                        )}
                        {showReplies && views > 0 && (
                          <span>{views} {views === 1 ? 'view' : 'views'}</span>
                        )}
                        <span>{forumTime(row.lastAt)}</span>
                      </span>
                    </div>
                    {row.excerpt && <p className="forum-discussion-excerpt">{row.excerpt}</p>}
                  </div>
                </div>
              </td>
              {showReplies && (
                <>
                  <td className="forum-col-replies">
                    <span className="forum-reply-count">{row.replies}</span>
                  </td>
                  <td className="forum-col-views">
                    <span className="forum-reply-count">{pulse ? views : ''}</span>
                  </td>
                </>
              )}
              <td className="forum-col-last">
                <span className="forum-last">
                  <AuthorAvatar author={row.lastAuthor} size={28} />
                  <span>
                    <span className="forum-last-name">{row.lastAuthor.username}</span>
                    <span className="forum-last-time">{forumTime(row.lastAt)}</span>
                  </span>
                </span>
              </td>
              {showReplies && (
                <td className="forum-col-image">
                  <ForumRowImage images={row.images} href={`/forum/post/${row.hrefId}`} title={row.title} />
                </td>
              )}
            </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

type ForumQuote = {
  id: number
  nonce: number
  author: string
  preview: string
  urls: string[]
  /** The words highlighted in the post, when only some of it is being answered. */
  words?: string
}

type ForumDraftImage = {
  id: string
  src: string
  url: string | null
  error: string | null
  /** Posted under a spoiler box. */
  spoiler?: boolean
}

/** A picture as it is written into a post, with spoiler marks round it when it is hidden. */
function pictureMarkdown(alt: string, src: string, spoiler?: boolean) {
  const shown = `![${alt || 'image'}](${src})`
  return spoiler ? `||${shown}||` : shown
}

/** On a picture waiting to be posted: put it under a spoiler box, or take it back out. */
function SpoilerToggle({ on, disabled, onChange }: { on: boolean; disabled: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      className={on ? 'forum-compose-spoil is-on' : 'forum-compose-spoil'}
      aria-pressed={on}
      title={on ? 'Posted behind a spoiler box. Press to post it openly.' : 'Hide this picture behind a spoiler box'}
      onClick={onChange}
      disabled={disabled}
    >
      Spoiler
    </button>
  )
}

/** Send one picture to storage and hand back its address. */
async function uploadForumImage(file: File) {
  const prepared = await prepareOldeUpload(file)
  const form = new FormData()
  form.append('file', prepared)
  const res = await fetch('/api/uploads', { method: 'POST', body: form })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || typeof data.url !== 'string') {
    throw new Error(typeof data.error === 'string' ? data.error : 'Upload failed')
  }
  return data.url as string
}

/** Wrap the selected text of a textarea in markdown marks and keep it selected. */
function wrapFieldSelection(
  field: HTMLTextAreaElement | null,
  text: string,
  setText: (next: string) => void,
  before: string,
  after: string,
  empty: string,
) {
  if (!field) return
  const start = field.selectionStart ?? text.length
  const end = field.selectionEnd ?? text.length
  // A selection dragged a space or a line too far still gets its marks tight against the words:
  // a spoiler's marks have to touch what they hide.
  const picked = text.slice(start, end)
  const lead = picked.match(/^\s*/)?.[0] || ''
  const trail = picked.slice(lead.length).match(/\s*$/)?.[0] || ''
  const selected = picked.slice(lead.length, picked.length - trail.length) || empty
  const cursor = start + lead.length + before.length
  setText(`${text.slice(0, start)}${lead}${before}${selected}${after}${trail}${text.slice(end)}`)
  requestAnimationFrame(() => {
    field.focus()
    field.setSelectionRange(cursor, cursor + selected.length)
  })
}

/** Bold, italic, link, Spoiler and Image. The same row under the composer and the editor. */
function MarkdownTools({
  disabled,
  uploading,
  onWrap,
  onImage,
}: {
  disabled: boolean
  uploading: boolean
  onWrap: (before: string, after: string, empty: string) => void
  onImage: (file: File) => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  return (
    <div className="forum-md-tools" role="group" aria-label="Formatting">
      <button
        type="button"
        className="forum-md-btn"
        title="Bold"
        aria-label="Bold"
        disabled={disabled}
        onClick={() => onWrap('**', '**', 'bold')}
      >
        <span aria-hidden>B</span>
      </button>
      <button
        type="button"
        className="forum-md-btn is-italic"
        title="Italic"
        aria-label="Italic"
        disabled={disabled}
        onClick={() => onWrap('*', '*', 'italic')}
      >
        <span aria-hidden>I</span>
      </button>
      <button
        type="button"
        className="forum-md-btn"
        title="Link"
        aria-label="Link"
        disabled={disabled}
        onClick={() => onWrap('[', '](url)', 'link')}
      >
        <span aria-hidden>↗</span>
      </button>
      <button
        type="button"
        className="forum-compose-image is-word"
        title="Hide the selected words behind a spoiler box"
        disabled={disabled}
        onClick={() => onWrap('||', '||', 'spoiler')}
      >
        Spoiler
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) onImage(file)
        }}
      />
      <button
        type="button"
        className="forum-compose-image"
        disabled={uploading || disabled}
        onClick={() => fileRef.current?.click()}
      >
        {uploading ? '…' : 'Image'}
      </button>
    </div>
  )
}

function ForumComposer({
  parentPostId,
  onPosted,
  label,
  placeholder,
  submitLabel,
  page = false,
  initialTopic = 'discussions',
  quote = null,
}: {
  parentPostId?: number
  onPosted: (postId?: number) => void
  label: string
  placeholder: string
  submitLabel: string
  page?: boolean
  initialTopic?: ForumTopic
  quote?: ForumQuote | null
}) {
  const { status, profile } = useForumMe()
  // A new thread has a title of its own. A reply is only its text.
  const titled = !parentPostId
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [topic, setTopic] = useState<ForumTopic>(initialTopic)
  // Flagged as an announcement, and for how long. Null is an ordinary thread.
  const [announce, setAnnounce] = useState<ForumAnnounceSpan | null>(null)
  const [posting, setPosting] = useState(false)
  const [images, setImages] = useState<ForumDraftImage[]>([])
  const [error, setError] = useState<string | null>(null)
  const [activeQuote, setActiveQuote] = useState<ForumQuote | null>(null)
  // A link pasted on its own into an empty new post: the thread is named after it.
  const [namedFor, setNamedFor] = useState<string | null>(null)
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const mentions = useForumMentionPicker(fieldRef, text, setText)
  const titleRef = useRef<HTMLInputElement>(null)
  const imagesRef = useRef(images)
  imagesRef.current = images
  const fieldId = parentPostId ? 'forum-reply' : 'forum-post'
  const signedOut = status !== 'authenticated' && status !== 'loading'
  const uploading = images.some(image => !image.url && !image.error)
  const readyImages = images.filter(image => image.url)

  const addImage = async (file: File) => {
    if (status !== 'authenticated') return
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const src = URL.createObjectURL(file)
    setImages(current => [...current, { id, src, url: null, error: null }])
    setError(null)
    try {
      const url = await uploadForumImage(file)
      setImages(current => current.map(image => image.id === id ? { ...image, url } : image))
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upload failed'
      setImages(current => current.map(image => image.id === id ? { ...image, error: message } : image))
      setError(message)
    }
  }

  const removeImage = (id: string) => {
    setImages(current => {
      const image = current.find(item => item.id === id)
      if (image) URL.revokeObjectURL(image.src)
      return current.filter(item => item.id !== id)
    })
  }

  useEffect(() => {
    if (status !== 'authenticated') return
    return subscribeForumImages(files => {
      for (const file of files) void addImage(file)
    })
    // addImage only uses functional state updates, so the auth change is the resubscribe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  useEffect(() => {
    return () => {
      for (const image of imagesRef.current) URL.revokeObjectURL(image.src)
    }
  }, [])

  useEffect(() => {
    if (status !== 'authenticated') return
    return subscribeForumLinks(url => {
      setText(current => {
        if (current.includes(url)) return current
        return current.trim() ? `${current.replace(/\s+$/, '')}\n\n${url}` : url
      })
      if (titled) setNamedFor(url)
      const field = titled ? titleRef.current : fieldRef.current
      field?.focus({ preventScroll: true })
      field?.closest('form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }, [status, titled])

  // What the links will look like once posted, shown a moment after the typing stops.
  const [shownText, setShownText] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => setShownText(text), 600)
    return () => window.clearTimeout(timer)
  }, [text])
  const previewUrls = forumEmbedUrls(shownText)

  const { data: namedEmbed } = useForumEmbed(namedFor)
  useEffect(() => {
    if (!namedFor || !namedEmbed) return
    setNamedFor(null)
    const suggested = forumTitleLine(forumEmbedTitle(namedEmbed))
    if (!suggested) return
    let filled = false
    // Only into an empty title: what the member typed meanwhile is theirs.
    setTitle(current => {
      filled = !current.trim()
      return filled ? suggested : current
    })
    // Selected, so typing a title of one's own replaces it.
    window.setTimeout(() => {
      const field = titleRef.current
      if (filled && field && document.activeElement === field) field.select()
    }, 0)
  }, [namedFor, namedEmbed])

  useEffect(() => {
    if (!quote) return
    setActiveQuote(quote)
    setText(current => {
      const block = quote.urls.filter(Boolean).join('\n')
      if (!block) return current
      if (current.includes(block)) return current
      return current.trim() ? `${block}\n${current}` : `${block}\n`
    })
    const field = fieldRef.current
    field?.focus({ preventScroll: true })
    // The composer waits at the foot of the thread, often off the screen: bring it to the reader.
    field?.closest('form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [quote])

  const wrapSelection = (before: string, after: string, empty: string) => {
    if (posting || status !== 'authenticated') return
    wrapFieldSelection(fieldRef.current, text, setText, before, after, empty)
  }

  const submit = async () => {
    const note = text.trim()
    const heading = titled ? forumTitleLine(title) : ''
    const figures = readyImages.map(image => pictureMarkdown('image', image.url || '', image.spoiler))
    // Stored as it always was: the title on the first line, the post under it.
    const rawText = [heading, note, ...figures].filter(Boolean).join('\n\n')
    if (!rawText || (titled && !heading) || posting || uploading) return
    if (status !== 'authenticated') {
      setError('Sign in to post.')
      return
    }
    setPosting(true)
    setError(null)
    try {
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          rawText,
          parentPostId: activeQuote?.id || parentPostId,
          topic,
          quotePostId: activeQuote?.id,
          ...(activeQuote?.words ? { quoteWords: activeQuote.words } : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Failed to post')
      // The thread is made either way; the flag goes on it before the board is read again.
      if (titled && announce && data.post?.id) await announceForumThread(data.post.id, announce).catch(() => undefined)
      setAnnounce(null)
      setTitle('')
      setText('')
      setImages(current => {
        for (const image of current) URL.revokeObjectURL(image.src)
        return []
      })
      setActiveQuote(null)
      void refreshForumLists()
      onPosted(data.post?.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post')
    } finally {
      setPosting(false)
    }
  }

  return (
    <form
      className={page ? 'forum-compose is-page' : 'forum-compose is-reply'}
      onSubmit={event => {
        event.preventDefault()
        submit()
      }}
    >
      <label htmlFor={titled ? `${fieldId}-title` : fieldId}>
        {activeQuote ? `Replying to ${activeQuote.author}` : label}
      </label>
      {activeQuote && (
        <blockquote className="forum-quote is-draft">
          <PersonName author={{ username: activeQuote.author, slug: '' }} />
          {activeQuote.preview && <p>{activeQuote.preview}</p>}
          <button
            type="button"
            className="forum-quote-drop"
            aria-label="Reply without quoting"
            title="Reply without quoting"
            onClick={() => setActiveQuote(null)}
          >
            ×
          </button>
        </blockquote>
      )}
      <div className={profile ? 'forum-compose-entry' : undefined}>
        {profile?.slug && (
          <Link href={`/forum/u/${profile.slug}`} className="forum-compose-avatar" aria-label={`Posting as @${profile.username}`}>
            <AuthorAvatar author={profile} size={36} />
          </Link>
        )}
        <div className="forum-compose-field">
          {titled && (
            <div className="forum-compose-titlerow">
            <input
              ref={titleRef}
              id={`${fieldId}-title`}
              className={announce ? 'forum-compose-title is-announcement' : 'forum-compose-title'}
              type="text"
              value={title}
              onChange={event => setTitle(event.target.value)}
              placeholder="Title"
              aria-label="Title"
              maxLength={FORUM_TITLE_LIMIT}
              autoComplete="off"
              disabled={posting}
              onKeyDown={event => {
                if (event.key !== 'Enter') return
                // Return moves on to the post. It never sends a half-written one.
                event.preventDefault()
                if (event.metaKey || event.ctrlKey) event.currentTarget.form?.requestSubmit()
                else fieldRef.current?.focus()
              }}
            />
            <AnnouncePick span={announce} disabled={posting} onChange={setAnnounce} />
            </div>
          )}
          <textarea
            ref={fieldRef}
            id={fieldId}
            aria-label={titled ? 'Post' : undefined}
            value={text}
            onChange={event => { setText(event.target.value); mentions.look() }}
            onSelect={mentions.look}
            onBlur={mentions.close}
            onPaste={event => {
              // A link pasted on its own into an empty new post names the thread.
              const link = titled && !text.trim() && !title.trim()
                ? forumLinkOnly(event.clipboardData.getData('text/plain'))
                : null
              if (link) setNamedFor(link)
            }}
            placeholder={placeholder}
            rows={page ? 10 : 5}
            disabled={posting}
            onKeyDown={event => {
              if (mentions.keyDown(event)) return
              // ⌘↵ (Ctrl↵ elsewhere) posts without reaching for the button.
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }
            }}
          />
          {mentions.menu}
          {images.length > 0 && (
            <div className="forum-compose-previews">
              {images.map(image => (
                <figure
                  key={image.id}
                  className={`forum-compose-preview${image.url ? '' : ' is-busy'}${image.spoiler ? ' is-spoiler' : ''}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image.src} alt="" />
                  <SpoilerToggle
                    on={Boolean(image.spoiler)}
                    disabled={posting}
                    onChange={() => setImages(current => current.map(item => (
                      item.id === image.id ? { ...item, spoiler: !item.spoiler } : item
                    )))}
                  />
                  <button
                    type="button"
                    aria-label="Remove image"
                    onClick={() => removeImage(image.id)}
                    disabled={posting}
                  >
                    ×
                  </button>
                </figure>
              ))}
            </div>
          )}
          <ForumEmbeds urls={previewUrls} />
        </div>
      </div>
      <div className="forum-compose-row">
        <span className="forum-compose-meta">
          {error || (signedOut ? 'Sign in to post.' : '')}
        </span>
        <div className="forum-compose-tools">
          <MarkdownTools
            disabled={posting || status !== 'authenticated'}
            uploading={uploading}
            onWrap={wrapSelection}
            onImage={file => void addImage(file)}
          />
          {!parentPostId && (
            <TopicPick topic={topic} onChange={setTopic} />
          )}
          <button
            type="submit"
            className="forum-compose-post"
            disabled={
              (titled ? !forumTitleLine(title) : !text.trim() && readyImages.length === 0)
              || posting
              || uploading
              || status !== 'authenticated'
            }
          >
            {posting ? 'Posting…' : submitLabel}
          </button>
        </div>
      </div>
    </form>
  )
}

export function ForumHome({
  posts,
}: {
  posts: BoardPost[]
}) {
  const params = useSearchParams()
  const rawTopic = params.get('topic')
  const topic = rawTopic ? forumTopic(rawTopic) : null
  const rows = discussionRows(posts).filter(row => !topic || row.topic === topic)
  const label = topic ? FORUM_TOPIC_LABELS[topic] : 'All'

  return (
    <ForumFrame>
      <div className="forum-page-head">
        <h1>
          {label}
          <span className="forum-page-count">{rows.length}</span>
        </h1>
        <Link href={topic ? `/forum/new?topic=${topic}` : '/forum/new'} className="forum-page-new">
          + new post
        </Link>
      </div>
      <DiscussionTable rows={rows} />
    </ForumFrame>
  )
}

export function ForumNewDiscussion() {
  const router = useRouter()
  // Arriving from a topic's own page, the post starts filed there.
  const asked = useSearchParams().get('topic')

  return (
    <ForumFrame>
      <div className="forum-page-head">
        <h1>New Post</h1>
      </div>
      <ForumComposer
        page
        initialTopic={asked ? forumTopic(asked) : 'discussions'}
        onPosted={postId => {
          if (postId) router.push(`/forum/post/${postId}`)
          else router.push('/forum')
        }}
        label="Post"
        placeholder="Write the post, or paste a link"
        submitLabel="Post"
      />
    </ForumFrame>
  )
}

export type ForumLineage = {
  invitedBy: { username: string; slug: string } | null
  invited: { username: string; slug: string }[]
  /** Every +1 the member's posts have been given. */
  points?: number
}

const lineageAuthor = (person: { username: string; slug: string }) => ({
  username: `@${person.username}`,
  slug: person.slug,
})

export function ForumProfile({
  name,
  bio,
  avatarUrl,
  title,
  website,
  location,
  posts,
  banners = [],
  lineage,
}: {
  lineage?: ForumLineage | null
  name: string
  bio: string | null
  avatarUrl: string | null
  title: string | null
  website: string | null
  location: string | null
  posts: BoardPost[]
  banners?: ForumBannerSlide[]
}) {
  const rows = activityRows(posts)
  const site = website?.trim() || ''
  const siteHref = site && !/^https?:\/\//i.test(site) ? `https://${site}` : site
  return (
    <ForumFrame>
      <ForumHeadline slides={banners} />
      <header className="forum-bio">
        {(avatarUrl || name.startsWith('@')) && (
          <AuthorAvatar author={{ username: name, avatarUrl }} size={64} />
        )}
        <div className="forum-bio-copy">
          <h1>{name}</h1>
          {title && title !== name.replace(/^@/, '') && <p>{title}</p>}
          {bio && <p className="forum-bio-text">{bio}</p>}
          {location && <p>{location}</p>}
          {siteHref && (
            <a href={siteHref} rel="noreferrer">{site.replace(/^https?:\/\//i, '')}</a>
          )}
          <p>{rows.length}</p>
          {lineage && (
            <p className="forum-bio-points">
              +{lineage.points || 0} {lineage.points === 1 ? 'point' : 'points'}
            </p>
          )}
          {lineage?.invitedBy && (
            <p className="forum-bio-lineage">
              Invited by <PersonName author={lineageAuthor(lineage.invitedBy)} />
            </p>
          )}
          {lineage && lineage.invited.length > 0 && (
            <p className="forum-bio-lineage">
              Invited{' '}
              {lineage.invited.map((person, index) => (
                <React.Fragment key={person.slug || person.username}>
                  {index > 0 && ', '}
                  <PersonName author={lineageAuthor(person)} />
                </React.Fragment>
              ))}
            </p>
          )}
        </div>
      </header>
      <DiscussionTable rows={rows} showReplies={false} />
    </ForumFrame>
  )
}

type ThreadAuthor = {
  username: string
  slug: string
  avatarUrl: string | null
  title: string | null
}

type ThreadUrl = {
  id: number
  url: string
  domain?: string | null
  title?: string | null
  description?: string | null
  image1?: string | null
} | null

export type ThreadComment = {
  id: number
  comment: string | null
  likeCount?: number
  createdAt: string
  parentPostId?: number | null
  userProfile: ThreadAuthor
  url: ThreadUrl
}

/**
 * Which of the @names written in these posts belong to a member, so only those
 * become links. The people posting in the thread are known already; any other
 * name is asked about once, and only when a post actually names someone.
 */
function useForumMembers(comments: ThreadComment[]): ForumMembers {
  const { status } = useSession()
  const authed = status === 'authenticated'
  const members = new Map<string, string>()
  if (authed) {
    for (const { userProfile } of comments) {
      if (!userProfile.slug) continue
      members.set(userProfile.slug.toLowerCase(), userProfile.slug)
      members.set(userProfile.username.toLowerCase(), userProfile.slug)
    }
  }
  const unknown = Array.from(new Set(comments.flatMap(comment => forumMentionNames(comment.comment || ''))))
    .filter(name => !members.has(name))
    .sort()
  const { data } = useSWR<{ members: Record<string, string> }>(
    authed && unknown.length ? `/api/forum/mentions?names=${unknown.join(',')}` : null,
    forumFetcher,
    forumLive,
  )
  for (const [name, slug] of Object.entries(data?.members || {})) members.set(name, slug)
  return members
}

function commentLinks(comment: ThreadComment): string[] {
  const links: string[] = []
  // Pictures stay with the post they are in: quoting one must not paste its address into the reply.
  if (comment.url?.url && !isImageUrl(comment.url.url)) links.push(comment.url.url)
  // A link the author hid is not handed on in the open either.
  const text = hideForumSpoilers(stripForumQuote(comment.comment).text).replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  for (const match of text.matchAll(/https?:\/\/[^\s]+/g)) {
    const url = match[0].replace(/[),.;]+$/, '')
    if (!links.includes(url)) links.push(url)
  }
  return links
}

/** The words highlighted in the post this button belongs to: its text, or a thread's title when that is all it is. */
function highlightedInPost(from: Element): string {
  const card = from.closest('.forum-comment')
  return highlightedIn(card ? card.querySelector('.forum-comment-text') : from.closest('.forum-thread-head')?.querySelector('.forum-thread-title'))
}

/** A quoted post in a line or two. A picture reads as [image], never as its address. */
function quotePreview(comment: string | null | undefined) {
  const text = hideForumSpoilers(stripForumQuote(comment).text)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '[image]')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > 140 ? `${text.slice(0, 140).trim()}…` : text
}

function QuoteEmbed({ comment, words }: { comment: ThreadComment; words?: string | null }) {
  const preview = words || quotePreview(comment.comment)
  return (
    <blockquote className="forum-quote">
      <span className="forum-quote-mark" aria-hidden>↩</span>
      <PersonName author={comment.userProfile} />
      {preview && (
        <p>
          <a href={`#post-${comment.id}`} title="Go to this post">{preview}</a>
        </p>
      )}
    </blockquote>
  )
}

function PostActions({
  comment,
  onReply,
  onEdit,
  own,
}: {
  comment: ThreadComment
  onReply: (comment: ThreadComment, words?: string) => void
  onEdit?: () => void
  /** The reader wrote it: its points are shown, not given. */
  own?: boolean
}) {
  const noted = useRef('')
  return (
    <div className="forum-post-actions">
      <time dateTime={comment.createdAt}>{forumTime(comment.createdAt)}</time>
      <ForumPoint postId={comment.id} own={own} />
      <ForumReactions postId={comment.id} />
      <button
        type="button"
        className="forum-text-button forum-reply-button"
        // What is highlighted is read as the button is pressed, before anything can clear it.
        onMouseDown={event => { noted.current = highlightedInPost(event.currentTarget) }}
        onClick={event => {
          const words = noted.current || highlightedInPost(event.currentTarget)
          noted.current = ''
          onReply(comment, words || undefined)
          if (words) window.getSelection()?.removeAllRanges()
        }}
        title="Reply, quoting any words you highlighted"
      >
        <span aria-hidden>↩</span> Reply
      </button>
      {onEdit && (
        <button type="button" className="forum-text-button" onClick={onEdit}>Edit</button>
      )}
      <a href={`#post-${comment.id}`} aria-label="Link to this post">#</a>
    </div>
  )
}

/** Put the announcement flag on a thread for this long, or take it off. */
async function announceForumThread(postId: number, span: ForumAnnounceSpan | null) {
  const res = await fetch('/api/forum/announce', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postId, span }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error || 'Could not flag it as an announcement')
}

/** Beside a thread's title: flag it as an announcement, then say when that runs out. */
function AnnouncePick({
  span,
  disabled,
  onChange,
}: {
  span: ForumAnnounceSpan | null
  disabled?: boolean
  onChange: (span: ForumAnnounceSpan | null) => void
}) {
  return (
    <div className="forum-announce-pick">
      <button
        type="button"
        role="switch"
        aria-checked={span != null}
        className={span ? 'forum-announce-flag is-on' : 'forum-announce-flag'}
        disabled={disabled}
        onClick={() => onChange(span ? null : 'week')}
      >
        Announcement
      </button>
      {span && (
        <span className="forum-announce-spans" role="radiogroup" aria-label="Expires after">
          <span className="forum-announce-for">for</span>
          {FORUM_ANNOUNCE_SPANS.map(item => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={span === item.id}
              className={span === item.id ? 'is-on' : undefined}
              disabled={disabled}
              onClick={() => onChange(item.id)}
            >
              {item.label}
            </button>
          ))}
        </span>
      )}
    </div>
  )
}

function TopicPick({
  topic,
  disabled,
  onChange,
}: {
  topic: ForumTopic
  disabled?: boolean
  onChange: (topic: ForumTopic) => void
}) {
  const [hover, setHover] = useState<ForumTopic | null>(null)
  const label = hover ? FORUM_TOPIC_LABELS[hover] : 'choose topic:'
  return (
    <div
      className="forum-topic-pick"
      role="radiogroup"
      aria-label="Topic"
      onMouseLeave={() => setHover(null)}
    >
      <span className={hover ? 'forum-topic-choose is-name' : 'forum-topic-choose'}>
        <span>{label}</span>
      </span>
      {/* A post already under a retired topic still shows it, so an edit does not move it by accident. */}
      {FORUM_TOPICS.filter(item => FORUM_TOPIC_CHOICES.includes(item) || item === topic).map(item => (
        <button
          key={item}
          type="button"
          role="radio"
          aria-checked={topic === item}
          aria-label={FORUM_TOPIC_LABELS[item]}
          className={topic === item ? 'is-on' : undefined}
          disabled={disabled}
          onMouseEnter={() => setHover(item)}
          onFocus={() => setHover(item)}
          onBlur={() => setHover(current => current === item ? null : current)}
          onClick={() => onChange(item)}
        >
          <span className="forum-mark" aria-hidden>{FORUM_TOPIC_EMOJI[item]}</span>
        </button>
      ))}
    </div>
  )
}

type PostSaveOptions = {
  removeImage?: boolean
  detachLink?: boolean
  /** Start an announcement for this long, or end the one running. Left out: no change. */
  announce?: ForumAnnounceSpan | null
}

type EditImage = { id: string; src: string; alt: string; busy?: boolean; spoiler?: boolean }

const PICTURE_MARKDOWN = '!\\[([^\\]]*)\\]\\((https?:\\/\\/[^)\\s]+)\\)'

/** Pull picture markdown out of the editor so it can be removed without editing the source. */
function splitEditImages(text: string, linkUrl?: string | null) {
  const images: EditImage[] = []
  const seen = new Set<string>()
  const stripped = text
    .replace(/!\[[^\]]*\]\(\s*\)/g, '')
    .replace(new RegExp(`${FORUM_SPOILER}|${PICTURE_MARKDOWN}`, 'g'), (match, hidden?: string, alt?: string, src?: string) => {
      let spoiler = false
      if (hidden != null) {
        // A hidden picture comes out with its box. Hidden words stay in the text, pictures and all.
        const lone = hidden.trim().match(new RegExp(`^${PICTURE_MARKDOWN}$`))
        if (!lone) return match
        alt = lone[1]
        src = lone[2]
        spoiler = true
      }
      if (src && !seen.has(src)) {
        seen.add(src)
        images.push({ id: `md-${images.length}`, src, alt: alt || 'image', ...(spoiler ? { spoiler } : {}) })
      }
      return ''
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (linkUrl && isImageUrl(linkUrl) && !seen.has(linkUrl)) {
    images.push({ id: 'link', src: linkUrl, alt: 'image' })
  }
  return { text: stripped, images }
}

function PostEditor({
  initial,
  hint,
  title,
  topic,
  imageUrl,
  onCancel,
  announceFor,
  onSave,
  onDelete,
  deleteAsk = 'Delete for good?',
}: {
  initial: string
  hint?: string
  /** The thread's title, when this is the post that opens it: it gets a field of its own. */
  title?: string
  topic?: ForumTopic
  imageUrl?: string | null
  /** The thread whose announcement flag this can set. Leave out where there is no flag to set. */
  announceFor?: number
  onCancel: () => void
  /** Shown faint at the far left; asks once more before it goes. */
  onDelete?: () => Promise<void>
  deleteAsk?: string
  onSave: (text: string, topic?: ForumTopic, options?: PostSaveOptions) => Promise<void>
}) {
  const seeded = splitEditImages(initial, imageUrl)
  // A link an older post carried as an attachment goes back into the text,
  // where it can be changed or removed like anything else.
  const looseLink = imageUrl && !isImageUrl(imageUrl) ? imageUrl : null
  const whole = looseLink && !seeded.text.includes(looseLink)
    ? [seeded.text, looseLink].filter(Boolean).join('\n\n')
    : seeded.text
  const split = title != null ? splitForumTitle(whole, title) : null
  const [heading, setHeading] = useState(split ? split.title : '')
  const [text, setText] = useState(split ? split.body : whole)
  const [images, setImages] = useState<EditImage[]>(seeded.images)
  const [nextTopic, setNextTopic] = useState<ForumTopic | undefined>(topic)
  const announcedUntil = useForumAnnouncedUntil(announceFor ?? 0)
  const announced = announceFor != null ? Boolean(announcedUntil) : undefined
  // 'keep' leaves a running announcement and its time alone; a span starts one; null ends it.
  const [announce, setAnnounce] = useState<ForumAnnounceSpan | 'keep' | null>(announced ? 'keep' : null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sure, setSure] = useState(false)
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const mentions = useForumMentionPicker(fieldRef, text, setText)
  const uploading = images.some(image => image.busy)
  const canSave = Boolean(heading.trim() || text.trim() || images.length) && !uploading

  const addImage = async (file: File) => {
    const id = `up-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const preview = URL.createObjectURL(file)
    setImages(current => [...current, { id, src: preview, alt: 'image', busy: true }])
    setError(null)
    try {
      const url = await uploadForumImage(file)
      setImages(current => current.map(image => (
        image.id === id ? { id, src: url, alt: 'image', spoiler: image.spoiler } : image
      )))
    } catch (err) {
      setImages(current => current.filter(image => image.id !== id))
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      URL.revokeObjectURL(preview)
    }
  }

  return (
    <form
      className="forum-compose is-reply forum-edit"
      onSubmit={async event => {
        event.preventDefault()
        const figures = images
          .filter(image => image.id !== 'link' && !image.busy)
          .map(image => pictureMarkdown(image.alt, image.src, image.spoiler))
        const next = [split ? forumTitleLine(heading) : '', text.trim(), ...figures].filter(Boolean).join('\n\n')
        const removeImage = Boolean(imageUrl && isImageUrl(imageUrl) && !images.some(image => image.src === imageUrl))
        if ((!next && !removeImage) || busy || uploading) return
        setBusy(true)
        setError(null)
        try {
          await onSave(next, nextTopic, {
            removeImage,
            detachLink: Boolean(looseLink),
            ...(announced != null && announce !== 'keep' && (announce || announced) ? { announce } : {}),
          })
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not save')
          setBusy(false)
        }
      }}
    >
      <div className="forum-edit-top">
        <p className="forum-edit-hint">{hint || ''}</p>
        {onDelete && (
          <button
            type="button"
            className={sure ? 'forum-edit-delete is-sure' : 'forum-edit-delete'}
            disabled={busy}
            onBlur={() => setSure(false)}
            onClick={async () => {
              if (!sure) {
                setSure(true)
                return
              }
              setBusy(true)
              setError(null)
              try {
                await onDelete()
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not delete')
                setBusy(false)
                setSure(false)
              }
            }}
          >
            {sure ? deleteAsk : 'Delete Post'}
          </button>
        )}
      </div>
      <div className="forum-compose-field">
        {split && (
          <div className="forum-compose-titlerow">
          <input
            className={announce ? 'forum-compose-title is-announcement' : 'forum-compose-title'}
            type="text"
            value={heading}
            onChange={event => setHeading(event.target.value)}
            placeholder="Title"
            aria-label="Title"
            maxLength={FORUM_TITLE_LIMIT}
            autoComplete="off"
            disabled={busy}
            onKeyDown={event => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              if (event.metaKey || event.ctrlKey) event.currentTarget.form?.requestSubmit()
              else fieldRef.current?.focus()
            }}
          />
          {announced != null && (
            announce === 'keep' ? (
              <div className="forum-announce-pick">
                <button
                  type="button"
                  role="switch"
                  aria-checked
                  className="forum-announce-flag is-on"
                  disabled={busy}
                  onClick={() => setAnnounce(null)}
                >
                  Announcement
                </button>
              </div>
            ) : (
              <AnnouncePick span={announce} disabled={busy} onChange={setAnnounce} />
            )
          )}
          </div>
        )}
        <textarea
          ref={fieldRef}
          value={text}
          onChange={event => { setText(event.target.value); mentions.look() }}
          onSelect={mentions.look}
          onBlur={mentions.close}
          rows={8}
          disabled={busy}
          onKeyDown={event => {
            if (mentions.keyDown(event)) return
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }
          }}
        />
        {mentions.menu}
        {images.length > 0 && (
          <div className="forum-compose-previews">
            {images.map(image => (
              <figure
                key={image.id}
                className={`forum-compose-preview${image.busy ? ' is-busy' : ''}${image.spoiler ? ' is-spoiler' : ''}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.src} alt={image.alt} />
                {image.id !== 'link' && (
                  <SpoilerToggle
                    on={Boolean(image.spoiler)}
                    disabled={busy}
                    onChange={() => setImages(current => current.map(item => (
                      item.id === image.id ? { ...item, spoiler: !item.spoiler } : item
                    )))}
                  />
                )}
                <button
                  type="button"
                  aria-label="Remove image"
                  onClick={() => setImages(current => current.filter(item => item.id !== image.id))}
                  disabled={busy}
                >
                  ×
                </button>
              </figure>
            ))}
          </div>
        )}
      </div>
      <div className="forum-compose-row">
        <span className="forum-compose-meta">
          {error && <span className="forum-edit-error">{error}</span>}
        </span>
        <div className="forum-compose-tools">
          <MarkdownTools
            disabled={busy}
            uploading={uploading}
            onWrap={(before, after, empty) => wrapFieldSelection(fieldRef.current, text, setText, before, after, empty)}
            onImage={file => void addImage(file)}
          />
          {nextTopic && (
            <TopicPick topic={nextTopic} disabled={busy} onChange={setNextTopic} />
          )}
          <button type="button" className="forum-text-button" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="forum-compose-post" disabled={busy || !canSave}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </form>
  )
}

function CommentCard({
  comment,
  members,
  omitText,
  quoted,
  onReply,
  editing,
  canEdit,
  topic,
  announceFor,
  onEdit,
  onCancelEdit,
  onSave,
  onDelete,
}: {
  comment: ThreadComment
  members?: ForumMembers
  omitText?: string
  quoted?: ThreadComment | null
  onReply: (comment: ThreadComment, words?: string) => void
  editing?: boolean
  canEdit?: boolean
  topic?: ForumTopic
  /** For the post that opens a thread: the thread's id, so its announcement flag can be set. */
  announceFor?: number
  onEdit?: () => void
  onCancelEdit?: () => void
  onSave?: (text: string, topic?: ForumTopic, options?: PostSaveOptions) => Promise<void>
  onDelete?: () => Promise<void>
}) {
  const parsed = stripForumQuote(comment.comment)
  const rawBody = omitText ? forumBodyWithoutTitle(parsed.text, omitText) : parsed.text
  const body = rawBody.trim()
  const isRoot = comment.parentPostId == null
  // An older post kept its link beside the text, not in it.
  const attached = comment.url?.url && !isImageUrl(comment.url.url) ? comment.url.url : null
  const embedUrls = forumEmbedUrls(attached ? `${attached}\n${body}` : body)
  return (
    <article className="forum-comment" id={`post-${comment.id}`}>
      <aside className="forum-comment-author">
        <AuthorAvatar author={comment.userProfile} size={64} />
        <PersonName author={comment.userProfile} className="forum-comment-name" />
        {comment.userProfile.title && comment.userProfile.title !== comment.userProfile.username && (
          <span className="forum-comment-role">{comment.userProfile.title}</span>
        )}
      </aside>
      <div className="forum-comment-body">
        {quoted && <QuoteEmbed comment={quoted} words={parsed.words} />}
        {editing && onSave && onCancelEdit ? (
          <PostEditor
            initial={parsed.text}
            title={isRoot ? omitText || '' : undefined}
            topic={isRoot ? topic : undefined}
            announceFor={isRoot ? announceFor : undefined}
            imageUrl={comment.url?.url}
            onCancel={onCancelEdit}
            onSave={onSave}
            onDelete={onDelete}
            deleteAsk={isRoot ? 'Delete the whole thread?' : 'Delete for good?'}
          />
        ) : (
          <>
            {body && (
              <div className="forum-comment-text">
                <ForumMarkdown text={body} members={members} />
              </div>
            )}
            {!body && !comment.url?.url && !omitText && !quoted && <p className="forum-comment-empty">No comment.</p>}
          </>
        )}
        {comment.url?.url && isImageUrl(comment.url.url) && !editing && (
          <ForumLinkEmbed urlData={comment.url} />
        )}
        {comment.url?.url && !isImageUrl(comment.url.url) && !editing && (
          // An older post's attached link: the address, opening in a new tab.
          <p className="forum-comment-link">
            <a href={comment.url.url} target="_blank" rel="noreferrer">{comment.url.url}</a>
          </p>
        )}
        {!editing && <ForumEmbeds urls={embedUrls} />}
        {!editing && (
          <PostActions comment={comment} onReply={onReply} onEdit={canEdit ? onEdit : undefined} own={canEdit} />
        )}
      </div>
    </article>
  )
}

/** A thread's title, in the announcement style while it is flagged. Inside the thread's ForumReactionScope. */
function ThreadTitle({ postId, children }: { postId: number; children: React.ReactNode }) {
  const announced = Boolean(useForumAnnouncedUntil(postId))
  return (
    <h1 className={announced ? 'forum-thread-title is-announcement' : 'forum-thread-title'}>
      {announced ? <span>{children}</span> : children}
    </h1>
  )
}

export function ForumThread({
  title,
  topic,
  post,
  replies,
  onPosted,
}: {
  title: string
  topic?: string | null
  post: ThreadComment
  replies: ThreadComment[]
  onPosted: () => void
}) {
  const { profile } = useForumMe()
  const count = replies.length
  const filed = forumTopic(topic)
  const [quote, setQuote] = useState<ForumQuote | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)
  const router = useRouter()
  const rootText = stripForumQuote(post.comment).text
  // A title with a spoiler in it is listed with that covered. Here the box can be pressed.
  const typedTitle = rootText.split('\n')[0].replace(/\s+/g, ' ').trim()
  const titleHides = typedTitle !== title && hideForumSpoilers(typedTitle) === title
  const rootHasMore = Boolean(post.url?.url)
    || (rootText !== '' && rootText !== title && hideForumSpoilers(rootText) !== title)
  const byId = new Map<number, ThreadComment>([[post.id, post], ...replies.map(reply => [reply.id, reply])])
  const members = useForumMembers([post, ...replies])
  const signedIn = Boolean(profile)
  useEffect(() => {
    if (signedIn) markForumSeen(post.id)
  }, [signedIn, post.id, count])
  // Arriving at a link to one post (…/post/1#post-9): the posts were not on the page yet
  // when the browser went looking for that anchor, so walk there now that they are.
  useEffect(() => {
    const id = window.location.hash.match(/^#(post-\d+)$/)?.[1]
    const target = id ? document.getElementById(id) : null
    if (!target) return
    target.scrollIntoView({ block: 'start' })
    target.classList.add('is-arrived')
  }, [post.id])
  const canEdit = (comment: ThreadComment) => {
    if (!profile) return false
    return comment.userProfile.slug === profile.slug
      || comment.userProfile.username === profile.username
  }
  const replyTo = (comment: ThreadComment, words?: string) => {
    setQuote({
      id: comment.id,
      nonce: Date.now(),
      author: comment.userProfile.username,
      preview: words || quotePreview(comment.comment),
      // Answering a few words is not answering the post's links: those come along only with the whole post.
      urls: words ? [] : commentLinks(comment),
      ...(words ? { words } : {}),
    })
  }
  const saveEdit = async (
    comment: ThreadComment,
    text: string,
    nextTopic?: ForumTopic,
    options?: PostSaveOptions,
  ) => {
    const { quoteId, words } = stripForumQuote(comment.comment)
    const commentText = quoteId ? `${forumQuoteMark(quoteId, words)}\n${text}` : text
    const res = await fetch('/api/posts/edit', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        postId: comment.id,
        title: commentText,
        ...(comment.parentPostId == null && nextTopic ? { topic: nextTopic } : {}),
        ...(options?.removeImage ? { removeImage: true } : {}),
        ...(options?.detachLink ? { detachLink: true } : {}),
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.success) throw new Error(data?.error || 'Could not save')
    if (comment.id === post.id && options && 'announce' in options) {
      await announceForumThread(post.id, options.announce ?? null)
      void refreshForumReactionScope()
    }
    setEditingId(null)
    void refreshForumLists()
    onPosted()
  }
  const removePost = async (comment: ThreadComment) => {
    const res = await fetch(`/api/posts/${comment.id}`, { method: 'DELETE', credentials: 'include' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.success) throw new Error(data?.error || 'Could not delete')
    // The opening post takes the whole thread with it, so there is nothing left to show here.
    if (comment.id === post.id) {
      // Wait for the list, so the board never opens with the dead thread still on it.
      await refreshForumLists().catch(() => undefined)
      router.push('/forum')
      return
    }
    setEditingId(null)
    void refreshForumLists()
    onPosted()
  }
  return (
    <ForumReactionScope postIds={[post.id, ...replies.map(reply => reply.id)]}>
    <ForumFrame>
      <div className="forum-page-head">
        <div className="forum-thread-head">
          <ThreadTitle postId={post.id}>{titleHides ? <ForumSpoilerLine text={typedTitle} /> : title}</ThreadTitle>
          <p className="forum-thread-byline">
            <PersonFace author={post.userProfile} />
            <span className="forum-mark" aria-hidden>{FORUM_TOPIC_EMOJI[filed]}</span>
            <span>{FORUM_TOPIC_LABELS[filed]}</span>
            <span>
              {' · '}
              {count} {count === 1 ? 'reply' : 'replies'}
            </span>
          </p>
          {!rootHasMore && editingId === post.id && (
            <PostEditor
              initial={rootText}
              title={title}
              topic={filed}
              announceFor={post.id}
              imageUrl={post.url?.url}
              onCancel={() => setEditingId(null)}
              onSave={(text, nextTopic, options) => saveEdit(post, text, nextTopic, options)}
              onDelete={() => removePost(post)}
              deleteAsk="Delete the whole thread?"
            />
          )}
          {!rootHasMore && editingId !== post.id && (
            <PostActions
              comment={post}
              onReply={replyTo}
              onEdit={canEdit(post) ? () => setEditingId(post.id) : undefined}
              own={canEdit(post)}
            />
          )}
        </div>
      </div>
      <div className="forum-thread">
        {rootHasMore && (
          <CommentCard
            comment={post}
            members={members}
            omitText={title}
            quoted={null}
            onReply={replyTo}
            editing={editingId === post.id}
            canEdit={canEdit(post)}
            topic={filed}
            announceFor={post.id}
            onEdit={() => setEditingId(post.id)}
            onCancelEdit={() => setEditingId(null)}
            onSave={(text, nextTopic, options) => saveEdit(post, text, nextTopic, options)}
            onDelete={() => removePost(post)}
          />
        )}
        {replies.map(reply => {
          const quoteId = stripForumQuote(reply.comment).quoteId
          return (
            <CommentCard
              key={reply.id}
              comment={reply}
              members={members}
              quoted={quoteId ? byId.get(quoteId) : null}
              onReply={replyTo}
              editing={editingId === reply.id}
              canEdit={canEdit(reply)}
              onEdit={() => setEditingId(reply.id)}
              onCancelEdit={() => setEditingId(null)}
              onSave={(text, _topic, options) => saveEdit(reply, text, undefined, options)}
              onDelete={() => removePost(reply)}
            />
          )
        })}
      </div>
      <ForumComposer
        parentPostId={post.id}
        quote={quote}
        onPosted={onPosted}
        label="Reply"
        placeholder="Write a reply, or paste a link"
        submitLabel="Post"
      />
    </ForumFrame>
    </ForumReactionScope>
  )
}
