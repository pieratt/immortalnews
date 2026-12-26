'use client'

import { useState } from 'react'

export default function ForkThingButton({ artifactId }: { artifactId: string }) {
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')

  async function fork() {
    setWorking(true)
    setError('')
    const session = await fetch('/api/artifacts/session', { method: 'POST' })
    const sessionData = await session.json().catch(() => ({}))
    if (!session.ok) {
      setError(sessionData.error || 'Could not start a maker session')
      setWorking(false)
      return
    }
    const response = await fetch(`/api/artifacts/${artifactId}/fork`, { method: 'POST' })
    const data = await response.json()
    if (!response.ok) {
      setError(data.error || 'Could not remix this Thing')
      setWorking(false)
      return
    }
    window.location.href = `/make?thing=${encodeURIComponent(data.artifact.id)}`
  }

  return (
    <span className="fork-thing-control">
      <button onClick={fork} disabled={working}>{working ? 'Remixing…' : 'Remix →'}</button>
      {error && <small>{error}</small>}
    </span>
  )
}
