'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import useSWR from 'swr'
import { useSession } from 'next-auth/react'
import {
  FORUM_CHAT_IDLE_MS,
  FORUM_CHAT_MAX,
  forumChatGlance,
  forumChatParts,
  forumChatText,
  forumChatWait,
  lastForumChatId,
  mergeForumChat,
  refreshForumChat,
  type ForumChatLine,
  type ForumChatReplyTo,
} from '@/lib/forumChat'
import { FORUM_REACTIONS, forumReactionNames, type ForumReaction } from '@/lib/forumReactions'
import { forumEmbedUrls } from '@/lib/forumEmbeds'
import { forumThumb } from '@/lib/forumRows'
import { isImageUrl } from '@/lib/utils'
import { imagesFromClipboard, prepareOldeUpload } from '@/app/wvrld/oldeImageFile'
import { forumLive } from './forumShared'
import { ForumEmbeds } from './ForumLinkEmbed'
import { pressedForumReaction } from './ForumReactions'
import { highlightedIn } from './forumHighlight'
import './forum-row-image.css'
import './forum-chat.css'

// Fetched when a member first opens it, not with the page.
const ForumEmojiPicker = dynamic(() => import('./ForumEmojiPicker'), {
  ssr: false,
  loading: () => <span className="forum-emoji-note">Loading…</span>,
})

/** Room the picker needs above the line. With less, it opens underneath. */
const PICKER_ROOM = 460

const CHAT = '/api/forum/chat'
const OPEN_KEY = 'forum-chat-open'
const SEEN_KEY = 'forum-chat-seen'
const WIDTH_KEY = 'forum-chat-width'
/** The pane can be dragged no narrower than this, and no wider than half the window. */
const CHAT_MIN_W = 280
const chatWidth = (wanted: number) => Math.round(Math.max(CHAT_MIN_W, Math.min(wanted, window.innerWidth / 2)))

function stored(key: string) {
  try { return window.localStorage.getItem(key) } catch { return null }
}
function store(key: string, value: string) {
  try { window.localStorage.setItem(key, value) } catch { /* private window: the room just forgets */ }
}

/** Who is typing. The same request the rail makes, so it is only made once. */
function useChatMe() {
  const { status } = useSession()
  const { data } = useSWR<{ profile?: { username: string; slug: string } }>(
    status === 'authenticated' ? '/api/users/me' : null,
    async (url: string) => {
      const res = await fetch(url)
      return res.ok ? res.json() : {}
    },
    forumLive,
  )
  return data?.profile
}

/** Send one picture to storage and hand back its address. */
async function uploadChatImage(file: File) {
  const form = new FormData()
  form.append('file', await prepareOldeUpload(file))
  const res = await fetch('/api/uploads', { method: 'POST', body: form })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || typeof data.url !== 'string') {
    throw new Error(typeof data.error === 'string' ? data.error : 'That picture did not upload.')
  }
  return data.url as string
}

/** Links that get something drawn under a line: a tweet, a video, a card. */
const CHAT_EMBEDS_A_LINE = 2
const CHAT_PICTURES_A_LINE = 6

function clock(at: string) {
  return new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function day(at: string) {
  const when = new Date(at)
  const today = new Date()
  if (when.toDateString() === today.toDateString()) return 'Today'
  return when.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })
}

/**
 * The chatroom: a pane on the right that a member opens and shuts.
 * Open, it asks the server for new lines every few seconds, slowing as the
 * room goes quiet. Shut, it asks once every ten minutes how many lines are
 * new, and shows the count. A tab out of view does not ask at all; it asks
 * the moment it is looked at again.
 */
export default function ForumChat() {
  const profile = useChatMe()
  // On exploders.club the front page is "/"; everywhere else it is "/forum". Topics are the same page.
  const pathname = usePathname()
  const front = pathname === '/' || pathname === '/forum'
  const [open, setOpen] = useState(false)
  const [lines, setLines] = useState<ForumChatLine[]>([])
  const [loaded, setLoaded] = useState(false)
  const [unread, setUnread] = useState(0)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [seen, setSeen] = useState(0)
  const linesRef = useRef<ForumChatLine[]>([])
  const stirredAt = useRef(Date.now())
  const nextTemp = useRef(-1)
  const logRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const pinned = useRef(true)
  const lastTop = useRef(0)
  const pressed = useRef(false)
  const [editing, setEditing] = useState<{ id: number; text: string } | null>(null)
  const [confirming, setConfirming] = useState<number | null>(null)
  const [picking, setPicking] = useState<{ id: number; below: boolean } | null>(null)
  // quote: the words of the line the member highlighted before pressing reply, if any.
  const [replying, setReplying] = useState<(ForumChatReplyTo & { quote?: string }) | null>(null)
  const highlight = useRef<{ id: number; quote: string } | null>(null)
  const [uploading, setUploading] = useState(false)
  const linesBoxRef = useRef<HTMLDivElement>(null)
  const paneRef = useRef<HTMLElement>(null)
  const dragging = useRef(false)

  // The width lives on the board, so the page beside the pane makes the same room.
  const setWidth = useCallback((wanted: number) => {
    const width = chatWidth(wanted)
    const board = paneRef.current?.closest<HTMLElement>('.forum-board')
    board?.style.setProperty('--chat-w', `${width}px`)
    return width
  }, [])

  // The width the member last dragged it to, kept inside half of whatever window this is now.
  const shown = open && Boolean(profile)
  useEffect(() => {
    if (!shown) return
    const fit = () => {
      const kept = Number(stored(WIDTH_KEY))
      if (kept) setWidth(kept)
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [shown, setWidth])
  // Counts this member's own changes, so an answer asked for before one is not laid over it.
  const epoch = useRef(0)
  const lastGot = useRef('')
  const touched = useCallback(() => {
    epoch.current += 1
    lastGot.current = ''
  }, [])

  useEffect(() => {
    setSeen(Number(stored(SEEN_KEY)) || 0)
    setReady(true)
  }, [])

  // The front page has it open unless this member shut it, where there is room to stand beside it.
  // Every other page starts with it shut.
  useEffect(() => {
    const choice = stored(OPEN_KEY)
    setOpen(front && (choice ? choice === '1' : window.matchMedia('(min-width: 1100px)').matches))
  }, [front, pathname])

  const keep = useCallback((update: (have: ForumChatLine[]) => ForumChatLine[]) => {
    linesRef.current = update(linesRef.current)
    setLines(linesRef.current)
  }, [])

  const fetchLines = useCallback(async () => {
    const asked = epoch.current
    const res = await fetch(CHAT)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error || 'The chatroom could not be reached.')
    const got: ForumChatLine[] = Array.isArray(data?.lines) ? data.lines : []
    const mark = JSON.stringify(got)
    // The whole room comes back each time, so edits and deletions by others show up too.
    if (asked === epoch.current && mark !== lastGot.current) {
      lastGot.current = mark
      stirredAt.current = Date.now()
      keep(have => refreshForumChat(have, got))
    }
    setLoaded(true)
    setError('')
  }, [keep])

  // Ask, wait, ask again. The wait grows as the room goes quiet.
  useEffect(() => {
    if (!open) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const turn = async () => {
      if (stopped) return
      if (document.visibilityState === 'visible') {
        try { await fetchLines() } catch (problem) {
          setError(problem instanceof Error ? problem.message : 'The chatroom could not be reached.')
          setLoaded(true)
        }
      }
      if (stopped) return
      timer = setTimeout(turn, forumChatWait(Date.now() - stirredAt.current))
    }
    const onShow = () => {
      if (document.visibilityState !== 'visible') return
      clearTimeout(timer)
      void turn()
    }
    void turn()
    document.addEventListener('visibilitychange', onShow)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [open, fetchLines])

  // A shut room: how many lines have others said since this member last looked?
  const signedIn = Boolean(profile)
  useEffect(() => {
    if (open || !ready || !signedIn) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    let askedAt = 0
    const turn = async () => {
      if (stopped) return
      if (document.visibilityState === 'visible') {
        askedAt = Date.now()
        try {
          const res = await fetch(`${CHAT}?count=1&after=${seen}`)
          const data = await res.json().catch(() => ({}))
          if (!stopped && res.ok) setUnread(Number(data?.count) || 0)
        } catch { /* the count is a nicety */ }
      }
      if (stopped) return
      timer = setTimeout(turn, FORUM_CHAT_IDLE_MS)
    }
    // Coming back to the tab is the moment the count matters.
    const onShow = () => {
      if (document.visibilityState !== 'visible' || Date.now() - askedAt < 60_000) return
      clearTimeout(timer)
      void turn()
    }
    void turn()
    document.addEventListener('visibilitychange', onShow)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [open, ready, signedIn, seen])

  const wake = useCallback(() => {
    stirredAt.current = Date.now()
  }, [])

  const toggle = useCallback(() => {
    // Only the front page remembers: opening it beside one post says nothing about the next.
    if (front) store(OPEN_KEY, open ? '0' : '1')
    pressed.current = !open
    setOpen(!open)
    setUnread(0)
    wake()
  }, [front, open, wake])

  // Whatever is on screen in an open room has been seen.
  const newest = lastForumChatId(lines)
  useEffect(() => {
    if (!open || !newest || newest <= seen) return
    setSeen(newest)
    store(SEEN_KEY, String(newest))
  }, [open, newest, seen])

  // Stay at the bottom as lines arrive, unless the member has scrolled up to read.
  useEffect(() => {
    const log = logRef.current
    if (log && pinned.current) log.scrollTop = log.scrollHeight
  }, [lines, shown, loaded])

  // An embed arrives after its line and makes the room taller, and the pane itself can change
  // size: stay at the bottom through those too. The pane is only there once the profile is.
  useEffect(() => {
    const box = linesBoxRef.current
    const log = logRef.current
    if (!shown || !box || !log || typeof ResizeObserver === 'undefined') return
    lastTop.current = log.scrollTop
    const watch = new ResizeObserver(() => {
      if (pinned.current) log.scrollTop = log.scrollHeight
    })
    watch.observe(box)
    watch.observe(log)
    return () => watch.disconnect()
  }, [shown])

  // A picture pasted or dropped on the box is stored, and its address goes into the line.
  const addPictures = useCallback(async (files: File[]) => {
    if (!files.length) return
    setUploading(true)
    setError('')
    try {
      for (const file of files.slice(0, 4)) {
        const url = await uploadChatImage(file)
        setDraft(current => `${current}${current && !/\s$/.test(current) ? ' ' : ''}${url} `)
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'That picture did not upload.')
    }
    setUploading(false)
    boxRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!open) return
    pinned.current = true
    // Ready to type when the member opened it, not when a page came with it open.
    if (!pressed.current) return
    pressed.current = false
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) boxRef.current?.focus()
  }, [open])

  const send = useCallback(async () => {
    const text = forumChatText(draft)
    if (!text || !profile) return
    const temp = nextTemp.current--
    const replyTo = replying
    setDraft('')
    setReplying(null)
    setError('')
    pinned.current = true
    wake()
    touched()
    keep(have => [...have, {
      id: temp, text, at: new Date().toISOString(), username: profile.username, slug: profile.slug, pending: true,
      ...(replyTo ? { replyTo: { id: replyTo.id, username: replyTo.username, text: replyTo.text } } : {}),
    }])
    try {
      const res = await fetch(CHAT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(replyTo ? { text, replyTo: replyTo.id, ...(replyTo.quote ? { quote: replyTo.quote } : {}) } : { text }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.line) throw new Error(data?.error || 'That did not send. Try again.')
      keep(have => mergeForumChat(have.filter(line => line.id !== temp), [data.line]))
    } catch (problem) {
      keep(have => have.filter(line => line.id !== temp))
      setDraft(current => current || text)
      setReplying(current => current || replyTo)
      setError(problem instanceof Error ? problem.message : 'That did not send. Try again.')
    }
    touched()
  }, [draft, replying, profile, keep, wake, touched])

  /** Note what is highlighted in this line as reply is pressed, before anything can clear it. */
  const noteHighlight = useCallback((line: ForumChatLine, from: Element) => {
    const quote = highlightedInLine(from)
    highlight.current = quote ? { id: line.id, quote } : null
  }, [])

  const replyTo = useCallback((line: ForumChatLine, from: Element) => {
    const noted = highlight.current?.id === line.id ? highlight.current.quote : ''
    highlight.current = null
    const quote = noted || highlightedInLine(from)
    setReplying({
      id: line.id,
      username: line.username,
      text: forumChatGlance(quote || line.text),
      ...(quote ? { quote } : {}),
    })
    window.getSelection()?.removeAllRanges()
    boxRef.current?.focus()
  }, [])

  /** Bring the line being answered into view, if it is still in the room. */
  const showLine = useCallback((id: number) => {
    const log = logRef.current
    const line = log?.querySelector<HTMLElement>(`[data-line="${id}"]`)
    if (!log || !line) return
    const gap = line.getBoundingClientRect().top - log.getBoundingClientRect().top
    log.scrollTo({ top: log.scrollTop + gap - log.clientHeight / 3, behavior: 'smooth' })
  }, [])

  const saveEdit = useCallback(async () => {
    if (!editing) return
    const was = linesRef.current.find(line => line.id === editing.id)
    const text = forumChatText(editing.text)
    setEditing(null)
    if (!was || !text || text === was.text) return
    setError('')
    wake()
    touched()
    keep(have => have.map(line => line.id === was.id ? { ...line, text, edited: true } : line))
    try {
      const res = await fetch(CHAT, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: was.id, text }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.line) throw new Error(data?.error || 'That did not save. Try again.')
      keep(have => have.map(line => line.id === was.id ? data.line : line))
    } catch (problem) {
      keep(have => have.map(line => line.id === was.id ? was : line))
      setError(problem instanceof Error ? problem.message : 'That did not save. Try again.')
    }
    touched()
  }, [editing, keep, wake, touched])

  // The picker shuts when anything else is pressed.
  useEffect(() => {
    if (!picking) return
    const onDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (!target?.closest('.forum-reaction-tray, .forum-reaction-more')) setPicking(null)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPicking(null)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [picking])

  const react = useCallback(async (id: number, emoji: string) => {
    const was = linesRef.current.find(line => line.id === id)
    if (!was || !profile) return
    const put = (reactions: ForumReaction[] | undefined) => keep(have => have.map(line => {
      if (line.id !== id) return line
      return { ...line, reactions: reactions?.length ? reactions : undefined }
    }))
    setPicking(null)
    setError('')
    wake()
    touched()
    put(pressedForumReaction(was.reactions || [], emoji, profile.username))
    try {
      const res = await fetch(CHAT, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, emoji }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !Array.isArray(data?.reactions)) throw new Error(data?.error || 'That did not work. Try again.')
      put(data.reactions)
    } catch (problem) {
      put(was.reactions)
      setError(problem instanceof Error ? problem.message : 'That did not work. Try again.')
    }
    touched()
  }, [profile, keep, wake, touched])

  const remove = useCallback(async (id: number) => {
    const was = linesRef.current
    setConfirming(null)
    setError('')
    wake()
    touched()
    keep(have => have.filter(line => line.id !== id))
    try {
      const res = await fetch(`${CHAT}?id=${id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'That did not delete. Try again.')
    } catch (problem) {
      keep(() => was)
      setError(problem instanceof Error ? problem.message : 'That did not delete. Try again.')
    }
    touched()
  }, [keep, wake, touched])

  if (!profile) return null

  const news = !open && unread > 0

  return (
    <>
      <button
        type="button"
        className={`forum-chat-tab${open ? ' is-open' : ''}${news ? ' has-news' : ''}`}
        aria-expanded={open}
        aria-controls="forum-chat"
        onClick={toggle}
      >
        Chat{news ? (
          <span className="forum-chat-count" aria-label={`${unread} new`}>{unread > 99 ? '99+' : unread}</span>
        ) : null}
      </button>
      {open ? (
        <aside id="forum-chat" className="forum-chat" aria-label="Chatroom" ref={paneRef}>
          {/* The pane's left edge: drag it to make the room wider or narrower. Nothing to see but the hand. */}
          <div
            className="forum-chat-grip"
            role="separator"
            aria-orientation="vertical"
            aria-label="Drag to resize the chatroom"
            onPointerDown={event => {
              if (event.button !== 0) return
              event.preventDefault()
              dragging.current = true
              event.currentTarget.setPointerCapture(event.pointerId)
              event.currentTarget.classList.add('is-dragging')
            }}
            onPointerMove={event => {
              if (dragging.current) setWidth(window.innerWidth - event.clientX)
            }}
            onPointerUp={event => {
              if (!dragging.current) return
              dragging.current = false
              event.currentTarget.classList.remove('is-dragging')
              store(WIDTH_KEY, String(setWidth(window.innerWidth - event.clientX)))
            }}
            onPointerCancel={event => {
              dragging.current = false
              event.currentTarget.classList.remove('is-dragging')
            }}
            onDoubleClick={() => {
              // Back to the width it came with.
              try { window.localStorage.removeItem(WIDTH_KEY) } catch { /* nothing kept */ }
              paneRef.current?.closest<HTMLElement>('.forum-board')?.style.removeProperty('--chat-w')
            }}
          />
          <header className="forum-chat-head">
            <span className="forum-chat-title">Chat</span>
            <button type="button" className="forum-chat-shut" onClick={toggle} aria-label="Close the chatroom" title="Close">→</button>
          </header>
          <div
            className="forum-chat-log"
            ref={logRef}
            role="log"
            aria-live="polite"
            onScroll={event => {
              const log = event.currentTarget
              // Only moving up lets go of the bottom. The room growing underneath does not.
              if (log.scrollHeight - log.scrollTop - log.clientHeight < 48) pinned.current = true
              else if (log.scrollTop < lastTop.current) pinned.current = false
              lastTop.current = log.scrollTop
            }}
          >
            {!loaded ? <p className="forum-chat-note">Loading…</p> : null}
            {loaded && !lines.length && !error ? <p className="forum-chat-note">Nobody has said anything yet.</p> : null}
            <div className="forum-chat-lines" ref={linesBoxRef}>
            {lines.map((line, index) => {
              const links = forumEmbedUrls(line.text, CHAT_PICTURES_A_LINE + CHAT_EMBEDS_A_LINE)
              const pictures = links.filter(isImageUrl).slice(0, CHAT_PICTURES_A_LINE)
              const embeds = links.filter(url => !isImageUrl(url)).slice(0, CHAT_EMBEDS_A_LINE)
              // A picture is shown as a picture, so its address is left out of the words.
              const parts = forumChatParts(line.text).filter(part => !(part.href && isImageUrl(part.href)))
              const hasWords = parts.some(part => part.text.trim())
              const before = lines[index - 1]
              const newDay = !before || day(before.at) !== day(line.at)
              const sameVoice = !newDay && !line.replyTo && before.slug === line.slug
                && new Date(line.at).getTime() - new Date(before.at).getTime() < 5 * 60_000
              return (
                <React.Fragment key={line.id}>
                  {newDay ? <p className="forum-chat-day">{day(line.at)}</p> : null}
                  <div
                    data-line={line.id}
                    className={`forum-chat-line${sameVoice ? ' is-run' : ''}${line.pending ? ' is-pending' : ''}${picking?.id === line.id ? ' is-picking' : ''}`}
                    onMouseLeave={() => { if (confirming === line.id) setConfirming(null) }}
                  >
                    {sameVoice ? null : (
                      <p className="forum-chat-who">
                        {line.slug
                          ? <Link href={`/forum/u/${line.slug}`}>{line.username}</Link>
                          : <span>{line.username}</span>}
                        <time dateTime={line.at}>{clock(line.at)}</time>
                      </p>
                    )}
                    {line.replyTo ? (
                      <button
                        type="button"
                        className="forum-chat-reply-to"
                        onClick={() => showLine(line.replyTo!.id)}
                        aria-label={`In reply to ${line.replyTo.username}: ${line.replyTo.text}`}
                      >
                        <span aria-hidden>↩</span> {line.replyTo.username} <span>{line.replyTo.text}</span>
                      </button>
                    ) : null}
                    {/* What was said, with the hover row on the line above it, so it never covers the words. */}
                    <div className="forum-chat-said">
                    {editing?.id === line.id ? (
                      <form className="forum-chat-edit" onSubmit={event => { event.preventDefault(); void saveEdit() }}>
                        <textarea
                          className="forum-chat-box"
                          rows={1}
                          autoFocus
                          value={editing.text}
                          maxLength={FORUM_CHAT_MAX}
                          aria-label="Change this line"
                          onChange={event => setEditing({ id: line.id, text: event.target.value })}
                          onFocus={event => {
                            const end = event.currentTarget.value.length
                            event.currentTarget.setSelectionRange(end, end)
                          }}
                          onKeyDown={event => {
                            if (event.key === 'Escape') { event.preventDefault(); setEditing(null) }
                            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                              event.preventDefault()
                              void saveEdit()
                            }
                          }}
                        />
                        <span className="forum-chat-edit-acts">
                          <button type="submit" disabled={!forumChatText(editing.text)}>save</button>
                          <button type="button" onClick={() => setEditing(null)}>cancel</button>
                        </span>
                      </form>
                    ) : (
                      <>
                        {hasWords || line.edited ? (
                          <p className="forum-chat-text" title={new Date(line.at).toLocaleString()}>
                            {hasWords ? parts.map((part, at) => part.href
                              ? <a key={at} href={part.href} target="_blank" rel="noopener noreferrer">{part.text}</a>
                              : <React.Fragment key={at}>{part.text}</React.Fragment>) : null}
                            {line.edited ? <span className="forum-chat-edited"> (edited)</span> : null}
                          </p>
                        ) : null}
                        {pictures.length ? (
                          <span className="forum-chat-pictures">
                            {pictures.map(url => (
                              <a key={url} className="forum-row-image" href={url} target="_blank" rel="noopener noreferrer" aria-label="Open the picture">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={forumThumb(url)} alt="" loading="lazy" />
                              </a>
                            ))}
                          </span>
                        ) : null}
                        <ForumEmbeds urls={embeds} />
                      </>
                    )}
                    {line.reactions?.length ? (
                      <span className="forum-reactions forum-chat-reactions">
                        {line.reactions.map(reaction => (
                          <button
                            key={reaction.emoji}
                            type="button"
                            className={`forum-reaction${reaction.mine ? ' is-mine' : ''}`}
                            onClick={() => void react(line.id, reaction.emoji)}
                            aria-pressed={reaction.mine}
                            aria-label={`${reaction.emoji} ${reaction.count}: ${forumReactionNames(reaction)}`}
                            title={forumReactionNames(reaction)}
                          >
                            <span className="forum-reaction-emoji" aria-hidden>{reaction.emoji}</span>
                            <span className="forum-reaction-count">{reaction.count}</span>
                          </button>
                        ))}
                      </span>
                    ) : null}
                    {!line.pending && editing?.id !== line.id ? (
                      <span className="forum-chat-acts">
                        {FORUM_REACTIONS.map(emoji => (
                          <button
                            key={emoji}
                            type="button"
                            className="forum-chat-act-emoji"
                            onClick={() => void react(line.id, emoji)}
                            aria-label={`React with ${emoji}`}
                          >
                            <span className="forum-reaction-emoji" aria-hidden>{emoji}</span>
                          </button>
                        ))}
                        <button
                          type="button"
                          className="forum-reaction-more"
                          onClick={event => {
                            const below = event.currentTarget.getBoundingClientRect().top < PICKER_ROOM
                            setPicking(now => now?.id === line.id ? null : { id: line.id, below })
                          }}
                          aria-expanded={picking?.id === line.id}
                          aria-label="Another emoji"
                          title="Another emoji"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden>
                            <circle cx="12" cy="12" r="9" />
                            <path d="M8.5 14.5c.9 1.1 2.1 1.7 3.5 1.7s2.6-.6 3.5-1.7M9 9.5v.5M15 9.5v.5" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onMouseDown={event => noteHighlight(line, event.currentTarget)}
                          onClick={event => replyTo(line, event.currentTarget)}
                          title="Reply, quoting any words you highlighted"
                        >
                          reply
                        </button>
                        {line.slug === profile.slug ? (
                          <>
                            <button type="button" onClick={() => { setConfirming(null); setEditing({ id: line.id, text: line.text }) }}>edit</button>
                            <button
                              type="button"
                              onClick={() => { if (confirming === line.id) void remove(line.id); else setConfirming(line.id) }}
                            >
                              {confirming === line.id ? 'really delete?' : 'delete'}
                            </button>
                          </>
                        ) : null}
                      </span>
                    ) : null}
                    </div>
                    {picking?.id === line.id ? (
                      <span
                        className={picking.below ? 'forum-reaction-tray is-below' : 'forum-reaction-tray'}
                        role="dialog"
                        aria-label="Another emoji"
                      >
                        <ForumEmojiPicker onPick={emoji => void react(line.id, emoji)} />
                      </span>
                    ) : null}
                  </div>
                </React.Fragment>
              )
            })}
            </div>
          </div>
          {uploading ? <p className="forum-chat-error">Uploading the picture…</p> : null}
          {error ? <p className="forum-chat-error" role="alert">{error}</p> : null}
          {replying ? (
            <p className="forum-chat-replying">
              <span><span aria-hidden>↩</span> {replying.username} <span>{replying.text}</span></span>
              <button type="button" onClick={() => setReplying(null)} aria-label="Do not reply to this">×</button>
            </p>
          ) : null}
          <form
            className="forum-chat-form"
            onSubmit={event => { event.preventDefault(); void send() }}
          >
            <textarea
              ref={boxRef}
              className="forum-chat-box"
              rows={1}
              value={draft}
              maxLength={FORUM_CHAT_MAX}
              placeholder="Say something"
              aria-label="Say something in the chatroom"
              onChange={event => setDraft(event.target.value)}
              onPaste={event => {
                const images = imagesFromClipboard(event.clipboardData)
                if (!images.length) return
                event.preventDefault()
                void addPictures(images)
              }}
              onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault() }}
              onDrop={event => {
                const images = Array.from(event.dataTransfer.files).filter(file => file.type.startsWith('image/'))
                if (!images.length) return
                event.preventDefault()
                void addPictures(images)
              }}
              onKeyDown={event => {
                if (event.key === 'Escape' && replying) setReplying(null)
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  void send()
                }
              }}
            />
            <button type="submit" className="forum-chat-send" disabled={!forumChatText(draft)}>Send</button>
          </form>
        </aside>
      ) : null}
    </>
  )
}

/** The words highlighted in the line this element belongs to; "(edited)" is a note on the line, not part of it. */
function highlightedInLine(from: Element): string {
  const words = from.closest('[data-line]')?.querySelector('.forum-chat-text')
  return highlightedIn(words, words?.querySelector('.forum-chat-edited'))
}
