'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Keep the desk at the opening pile. Yes/No refill in place; this
 * tops up whenever the count dips below the target.
 */
export default function OldeQueueFill({
  pending,
  seedTo,
}: {
  pending: number
  seedTo: number
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const running = useRef(false)

  useEffect(() => {
    if (pending >= seedTo) {
      setError('')
      return
    }
    if (running.current) return
    running.current = true

    async function seed() {
      setBusy(true)
      setError('')
      try {
        const rounds = Math.max(8, Math.ceil((seedTo - pending) / 8) + 6)
        for (let round = 0; round < rounds; round++) {
          const res = await fetch('/api/queue', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ seed: true }),
          })
          if (res.status === 401) {
            setError('This page is only for you.')
            return
          }
          const data = (await res.json().catch(() => null)) as {
            ok?: boolean
            error?: string
            pending?: number
            results?: { quoteId?: number }[]
          } | null
          if (!res.ok || !data?.ok) {
            setError(data?.error || 'Could not fill the queue.')
            return
          }
          router.refresh()
          if ((data.pending ?? 0) >= seedTo) return
          const filed = data.results?.some(row => row.quoteId)
          if (!filed) {
            setError('The library had nothing more to suggest.')
            return
          }
        }
      } catch {
        setError('Could not fill the queue.')
      } finally {
        running.current = false
        setBusy(false)
      }
    }
    void seed()
  }, [pending, seedTo, router])

  if (!busy && !error) return null

  return (
    <div className="olde-queue-fill">
      {busy && (
        <p className="olde-empty">Filling the desk from the library…</p>
      )}
      {error && <p className="olde-empty">{error}</p>}
    </div>
  )
}
