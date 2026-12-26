'use client'

import { FormEvent, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FORUM_NAME } from '@/lib/siteHosts'

export default function ForumGatePage() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const html = document.documentElement
    const previous = {
      c1: html.style.getPropertyValue('--c1'),
      c2: html.style.getPropertyValue('--c2'),
      scheme: html.style.colorScheme,
    }
    html.style.setProperty('--c1', '#0a0a0a')
    html.style.setProperty('--c2', '#ededed')
    html.style.colorScheme = 'dark'
    return () => {
      html.style.setProperty('--c1', previous.c1)
      html.style.setProperty('--c2', previous.c2)
      html.style.colorScheme = previous.scheme
    }
  }, [])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!password.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/forum/gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Wrong password.')
        setBusy(false)
        return
      }
      router.replace('/forum')
      router.refresh()
    } catch {
      setError('Could not sign in.')
      setBusy(false)
    }
  }

  return (
    <main className="forum-gate">
      <form className="forum-gate-card" onSubmit={onSubmit}>
        <p className="forum-gate-mark">{FORUM_NAME}</p>
        <label className="forum-gate-label">
          Password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={event => setPassword(event.target.value)}
            disabled={busy}
          />
        </label>
        {error ? <p className="forum-gate-error">{error}</p> : null}
        <button type="submit" className="forum-gate-button" disabled={busy || !password.trim()}>
          {busy ? '…' : 'Enter'}
        </button>
      </form>
    </main>
  )
}
