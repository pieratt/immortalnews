'use client'

import { useState } from 'react'
import {
  IMMORTAL_META,
  IMMORTAL_PORTALS,
  immortalLines,
  type ImmortalFooterChange,
  type ImmortalFooterEdits,
  type ImmortalLine,
  type ImmortalList,
} from '@/lib/immortalFooter'

const NAMES: Record<ImmortalList, string> = { books: 'Books', people: 'People', meta: 'Meta' }

/** What a list makes of itself, before an editor's changes. */
export type ImmortalMade = Record<'books' | 'people', Omit<ImmortalLine, 'mine'>[]>

/** Two boxes and a button, at the head of a list, where the line will stand. Says whether it was taken. */
function NewLine({ list, add }: { list: ImmortalList; add: (text: string, href: string) => Promise<boolean> }) {
  const [text, setText] = useState('')
  const [href, setHref] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="ot-new-line"
      onSubmit={async event => {
        event.preventDefault()
        if (busy || (!text.trim() && !href.trim())) return
        setBusy(true)
        if (await add(text, href)) {
          setText('')
          setHref('')
        }
        setBusy(false)
      }}
    >
      <input value={text} onChange={event => setText(event.target.value)} placeholder={list === 'people' ? 'Text, or @name' : 'Text'} aria-label={`${NAMES[list]}: text`} maxLength={300} />
      <input value={href} onChange={event => setHref(event.target.value)} placeholder="Link, if any" aria-label={`${NAMES[list]}: link`} inputMode="url" autoCapitalize="none" />
      <button type="submit" className="ot-link" disabled={busy}>Add</button>
    </form>
  )
}

/**
 * The editor's hand on the foot of the page: each of its lists, with a
 * way to add a line of words, or a link, and to take any line off; then
 * the windows onto the other sites, and whose work Graphics from Earth
 * shows. A line the page made itself can be brought back after; one an
 * editor wrote is gone. Every change is saved as it is made.
 */
export default function ImmortalFootDesk({ start, made, artists }: {
  start: ImmortalFooterEdits
  made: ImmortalMade
  artists: { id: string; name: string }[]
}) {
  const [edits, setEdits] = useState(start)
  const [said, setSaid] = useState('')

  const change = async (asked: ImmortalFooterChange) => {
    setSaid('')
    try {
      const res = await fetch('/api/immortal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'footer', change: asked }),
      })
      const answer = (await res.json().catch(() => null)) as { footer?: ImmortalFooterEdits; error?: string } | null
      if (!res.ok || !answer?.footer) throw new Error(answer?.error)
      setEdits(answer.footer)
      return true
    } catch (error) {
      setSaid((error instanceof Error && error.message) || 'That did not save. Try again.')
      return false
    }
  }

  const meta = IMMORTAL_META.map(name => ({ key: name, text: name, href: null }))
  const lists: [ImmortalList, Omit<ImmortalLine, 'mine'>[]][] = [['books', made.books], ['people', made.people], ['meta', meta]]
  const portalsOff = new Set(edits.off.portals)

  return (
    <div className="ot-desk">
      {said ? <p className="ot-failed" role="alert">{said}</p> : null}
      {lists.map(([list, lines]) => {
        const { on, off } = immortalLines(list, lines, edits)
        return (
          <section key={list}>
            <h2>{NAMES[list]}</h2>
            <NewLine list={list} add={(text, href) => change({ do: 'add', list, text, href })} />
            <ul>
              {on.map(line => (
                <li key={line.key}>
                  {line.href ? <a href={line.href} target="_blank" rel="noreferrer">{line.text}</a> : <span>{line.text}</span>}
                  <button type="button" className="ot-link" aria-label={`Remove ${line.text}`} onClick={() => change({ do: 'off', list, key: line.key })}>Remove</button>
                </li>
              ))}
              {off.map(line => (
                <li key={line.key} className="ot-line-off">
                  <span>{line.text}</span>
                  <button type="button" className="ot-link" aria-label={`Bring back ${line.text}`} onClick={() => change({ do: 'on', list, key: line.key })}>Bring back</button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      <section>
        <h2>Our other sites</h2>
        <ul>
          {IMMORTAL_PORTALS.map(portal => {
            const off = portalsOff.has(portal.id)
            return (
              <li key={portal.id} className={off ? 'ot-line-off' : undefined}>
                <a href={portal.href} target="_blank" rel="noreferrer">{portal.name}</a>
                <button type="button" className="ot-link" aria-label={`${off ? 'Bring back' : 'Remove'} ${portal.name}`} onClick={() => change({ do: off ? 'on' : 'off', list: 'portals', key: portal.id })}>
                  {off ? 'Bring back' : 'Remove'}
                </button>
              </li>
            )
          })}
        </ul>
        <label>
          Graphics from Earth shows{' '}
          <select value={edits.artist ?? ''} onChange={event => change({ do: 'artist', artist: event.target.value || null })}>
            <option value="">whoever is newest{artists[0] ? ` (${artists[0].name})` : ''}</option>
            {artists.map(artist => <option key={artist.id} value={artist.id}>{artist.name}</option>)}
          </select>
        </label>
      </section>
    </div>
  )
}
