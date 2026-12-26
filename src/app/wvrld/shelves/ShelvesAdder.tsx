'use client'

import { useEffect, useRef, useState } from 'react'
import type { OldeFindResult } from '@/lib/oldeFindShared'
import { fileThing, shelveThing } from './ShelvesTerm'

/**
 * A line to type into, on a member's own shelf, that adds to it. As
 * they type, what it could be is listed under the line, from books,
 * music and video together; the one they pick is filed and stood at
 * the front of this shelf.
 */
export default function ShelvesAdder({
  shelf,
  onAdded,
  onClose,
}: {
  /** The title of the shelf being added to. */
  shelf: string
  /** Something was added: the page should read itself again. */
  onAdded: () => void
  onClose: () => void
}) {
  const [typed, setTyped] = useState('')
  const [found, setFound] = useState<{ query: string; state: 'loading' | 'done' | 'error'; results: OldeFindResult[] } | null>(null)
  const [pick, setPick] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  const seq = useRef(0)

  // What is typed is looked up a moment after the typing stops.
  useEffect(() => {
    const query = typed.replace(/\s+/g, ' ').trim()
    if (query.length < 2) {
      seq.current++
      setFound(null)
      return
    }
    const timer = window.setTimeout(async () => {
      const mine = ++seq.current
      setPick(0)
      setFound({ query, state: 'loading', results: [] })
      try {
        const res = await fetch(`/api/quotes/find?desk=all&q=${encodeURIComponent(query)}`, { cache: 'no-store' })
        const data = await res.json().catch(() => null)
        if (mine !== seq.current) return
        setFound({ query, state: res.ok ? 'done' : 'error', results: Array.isArray(data?.results) ? data.results.slice(0, 6) : [] })
      } catch {
        if (mine === seq.current) setFound({ query, state: 'error', results: [] })
      }
    }, 300)
    return () => window.clearTimeout(timer)
  }, [typed])

  const add = async (result: OldeFindResult) => {
    if (busy) return
    setBusy(result.url)
    setSaid('')
    const id = await fileThing(result.url)
    if (id === null) {
      setBusy(null)
      setSaid('That one would not file. Try another.')
      return
    }
    await shelveThing(id, shelf)
    setBusy(null)
    setTyped('')
    setFound(null)
    onAdded()
  }

  const results = found?.results ?? []
  return (
    <>
      <li className="shelves-adder">
        <span aria-hidden>+</span>
        <input
          type="text"
          value={typed}
          maxLength={200}
          autoFocus
          spellCheck={false}
          autoComplete="off"
          aria-label={`Add to ${shelf}`}
          placeholder="Type a book, album or video"
          disabled={Boolean(busy)}
          onChange={event => setTyped(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Escape') onClose()
            else if (event.key === 'ArrowDown') {
              event.preventDefault()
              setPick(now => Math.min(results.length - 1, now + 1))
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              setPick(now => Math.max(0, now - 1))
            } else if (event.key === 'Enter' && results[pick]) {
              event.preventDefault()
              void add(results[pick])
            }
          }}
        />
        <button type="button" className="shelves-adder-close" aria-label="Close" onClick={onClose}>×</button>
      </li>
      {found?.state === 'loading' ? <li className="shelves-adder-note">Looking…</li> : null}
      {found?.state === 'error' ? <li className="shelves-adder-note">The search failed. Try again.</li> : null}
      {found?.state === 'done' && !results.length ? <li className="shelves-adder-note">Nothing by that name.</li> : null}
      {said ? <li className="shelves-adder-note">{said}</li> : null}
      {results.map((result, at) => (
        <li key={result.url} className={`shelves-adder-hit${at === pick ? ' is-pick' : ''}${busy === result.url ? ' is-busy' : ''}`}>
          <button type="button" disabled={Boolean(busy)} onPointerEnter={() => setPick(at)} onClick={() => void add(result)}>
            <span className="shelves-list-cover">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {result.image ? <img src={result.image} alt="" draggable={false} /> : null}
            </span>
            <span className="shelves-list-words">
              <span className="shelves-list-title">{result.title}</span>
              {result.subtitle ? <span className="shelves-list-by">{result.subtitle}</span> : null}
            </span>
            <span className="shelves-adder-do">{busy === result.url ? 'Adding…' : 'Add'}</span>
          </button>
        </li>
      ))}
    </>
  )
}
