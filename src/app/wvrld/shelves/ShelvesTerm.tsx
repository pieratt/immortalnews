'use client'

import { useEffect, useRef, useState } from 'react'
import { OLDE_POSTED_EVENT, submitOldeQuote, type OldePostedDetail } from '../oldeSubmission'

/**
 * The front page's large type as a terminal, for someone who has just
 * come in with the invite code. It prints a line; they type a line back.
 * A small model answers (`/api/shelves/wizard`), and walks them through
 * a username, a first thing, and a shelf to put it on.
 *
 * The model claims the name and saves the bio itself. A thing to add
 * comes back as an action, and is filed here the way the Add window
 * files one, then stood on its shelf.
 */

type Turn = { role: 'user' | 'assistant'; content: string }
type Action = { type: 'add'; url: string; title: string; shelf: string }

const HELLO = "You're in. What should we call you? Type a username."

/** File a url as a post, and say which post it became. Null if it was not filed. */
export function fileThing(url: string): Promise<number | null> {
  return new Promise(resolve => {
    let done = false
    const settle = (id: number | null) => {
      if (done) return
      done = true
      window.removeEventListener(OLDE_POSTED_EVENT, onPosted)
      resolve(id)
    }
    const onPosted = (event: Event) => {
      const id = (event as CustomEvent<OldePostedDetail>).detail?.id
      if (typeof id === 'number') settle(id)
    }
    window.addEventListener(OLDE_POSTED_EVENT, onPosted)
    void submitOldeQuote({ text: url, links: true })
      .then(outcome => {
        // Posted: the event says which. Give it a moment to arrive.
        if (outcome === 'posted') window.setTimeout(() => settle(null), 4000)
        else settle(null)
      })
      .catch(() => settle(null))
  })
}

/** Stand a post at the front of the shelf with this title, making the shelf if there is none. */
export async function shelveThing(id: number, shelf: string) {
  const known = await fetch('/api/shelves/place').then(res => (res.ok ? res.json() : null)).catch(() => null)
  const match = (Array.isArray(known?.shelves) ? known.shelves : [])
    .find((one: { at: number; title: string }) => one.title.trim().toLowerCase() === shelf.trim().toLowerCase())
  await fetch('/api/shelves/place', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(match ? { id, at: [match.at], titles: [] } : { id, at: [], titles: [shelf] }),
  }).catch(() => {})
}

export default function ShelvesTerm({
  mode = 'setup',
  onHandle,
  onChanged,
}: {
  /**
   * `setup`: someone just in with the code, walked through a name, a
   * first thing and a shelf. `member`: a member on their own page, who
   * types what they want done; nothing is said until they do.
   */
  mode?: 'setup' | 'member'
  /** They have a username now, or a new one. */
  onHandle: (handle: string) => void
  /** Something on the page changed: a name was claimed, or a thing added. */
  onChanged: () => void
}) {
  const [turns, setTurns] = useState<Turn[]>(mode === 'setup' ? [{ role: 'assistant', content: HELLO }] : [])
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const foundRef = useRef<string[]>([])
  const handleRef = useRef<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Setting up, the line is typed into the moment it is on the page. Either way it is again after each answer.
  const spoken = useRef(false)
  useEffect(() => {
    if (busy) return
    if (mode === 'setup' || spoken.current) inputRef.current?.focus({ preventScroll: true })
  }, [busy, mode])

  const say = async () => {
    const line = typed.replace(/\s+/g, ' ').trim()
    if (!line || busy) return
    const next: Turn[] = [...turns, { role: 'user', content: line }]
    setTurns(next)
    setTyped('')
    spoken.current = true
    setBusy(true)
    try {
      const res = await fetch('/api/shelves/wizard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next, found: foundRef.current, mode }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || typeof data?.reply !== 'string') {
        setTurns([...next, { role: 'assistant', content: 'The line dropped. Say that again?' }])
        return
      }
      if (Array.isArray(data.found)) foundRef.current = data.found
      setTurns([...next, { role: 'assistant', content: data.reply || 'Go on.' }])
      if (typeof data.handle === 'string' && data.handle !== handleRef.current) {
        // The first answer only says who they are already.
        const known = handleRef.current !== null || mode === 'setup'
        handleRef.current = data.handle
        // Still the placeholder a new account is given: nothing has been claimed.
        if (known && !/^new-[0-9a-f]{6}$/.test(data.handle)) {
          onHandle(data.handle)
          onChanged()
        }
      }
      // A shelf was retitled, or the like: the page reads itself again.
      if (data.changed) onChanged()
      for (const action of (Array.isArray(data.actions) ? data.actions : []) as Action[]) {
        if (action?.type !== 'add' || typeof action.url !== 'string') continue
        const id = await fileThing(action.url)
        if (id === null) {
          setTurns(now => [...now, { role: 'assistant', content: 'That one would not file. Try naming it again.' }])
          continue
        }
        await shelveThing(id, action.shelf)
        onChanged()
      }
    } catch {
      setTurns([...next, { role: 'assistant', content: 'The line dropped. Say that again?' }])
    } finally {
      setBusy(false)
    }
  }

  const last = [...turns].reverse().find(turn => turn.role === 'assistant')?.content ?? (mode === 'setup' ? HELLO : '')
  return (
    <>
      {/* What it last said. Read out as it changes. */}
      {last ? <span className="shelves-term-says" aria-live="polite">{last} </span> : null}
      {busy ? (
        <span className="shelves-term-wait" aria-label="Thinking">…</span>
      ) : (
        <input
          ref={inputRef}
          className="shelves-term-line"
          type="text"
          value={typed}
          maxLength={200}
          aria-label={mode === 'setup' ? 'Type your answer' : 'Type what to add or change'}
          placeholder={mode === 'setup' ? 'Type here' : 'Type to add or rename'}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          onChange={event => setTyped(event.target.value)}
          onKeyDown={event => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            void say()
          }}
        />
      )}
    </>
  )
}
