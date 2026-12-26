'use client'

import { useEffect, useState } from 'react'
import {
  normalizeAesthetic,
  type MakerAesthetic,
} from '@/lib/makerAesthetic'
import './maker-personality-chat.css'

export default function MakerPersonalityChat({
  handle,
  initialAesthetic,
  onApplied,
}: {
  handle: string
  initialAesthetic: MakerAesthetic
  onApplied?: (aesthetic: MakerAesthetic) => void
}) {
  const [draft, setDraft] = useState(
    () => normalizeAesthetic(initialAesthetic).stylePrompt || '',
  )
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  const aestheticKey = JSON.stringify(initialAesthetic)
  useEffect(() => {
    const next = normalizeAesthetic(JSON.parse(aestheticKey))
    setDraft(next.stylePrompt || '')
  }, [aestheticKey])

  async function save(event?: React.FormEvent) {
    event?.preventDefault()
    const prompt = draft.trim()
    if (!prompt || working) return
    setWorking(true)
    setError('')
    setSaved(false)

    const response = await fetch(`/api/things/${encodeURIComponent(handle)}/aesthetic`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    })
    const data = await response.json().catch(() => ({}))
    setWorking(false)

    if (!response.ok) {
      setError(data.error || 'Could not save profile settings')
      return
    }

    const next = normalizeAesthetic(data.aesthetic)
    // The retained textarea is the canonical prompt that generated the style.
    setDraft(next.stylePrompt || prompt)
    setSaved(true)
    onApplied?.(next)
  }

  return (
    <div className="maker-personality-chat">
      <div className="maker-personality-heading">
        <strong>AI personality notes</strong>
        <p>
          Notes for how this profile&apos;s AI should feel. Page chrome is shared
          across Wvrld; objects can still be styled however you ask when you build them.
        </p>
      </div>
      <form className="maker-personality-form" onSubmit={event => void save(event)}>
        <textarea
          value={draft}
          onChange={event => {
            setDraft(event.target.value)
            setSaved(false)
          }}
          placeholder="Dry, brief, a little wry — answers like a careful editor, never a cheerleader…"
          rows={8}
          disabled={working}
        />
        <div className="maker-personality-actions">
          <small>
            {working ? 'Saving…' : saved ? 'Saved.' : ' '}
          </small>
          <button type="submit" disabled={working || !draft.trim()}>
            {working ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
      {error && <p className="maker-personality-error">{error}</p>}
    </div>
  )
}
