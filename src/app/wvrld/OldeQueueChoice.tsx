'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Hover Yes / No for a waiting archive draft.
 * Either way another item lands in the same mosaic hole.
 * Yes also publishes as the signed-in admin.
 */
export default function OldeQueueChoice({
  quoteId,
  onDone,
}: {
  quoteId: number
  onDone?: () => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  const pick = async (action: 'yes' | 'no') => {
    if (busy) return
    setBusy(true)
    try {
      const res = await fetch(
        action === 'yes' ? `/api/queue/${quoteId}` : `/api/queue/${quoteId}?replace=1`,
        { method: action === 'yes' ? 'POST' : 'DELETE' },
      )
      if (res.ok) {
        onDone?.()
        router.refresh()
      } else {
        setBusy(false)
      }
    } catch {
      setBusy(false)
    }
  }

  return (
    <div
      className={`olde-queue-choice${busy ? ' is-busy' : ''}`}
      role="group"
      aria-label="Keep or drop"
      aria-busy={busy}
    >
      <button
        type="button"
        className="olde-queue-choice-yes"
        disabled={busy}
        title="Post"
        aria-label="Yes, post"
        onClick={event => {
          event.preventDefault()
          event.stopPropagation()
          void pick('yes')
        }}
      >
        Yes
      </button>
      <button
        type="button"
        className="olde-queue-choice-no"
        disabled={busy}
        title="Remove and replace"
        aria-label="No, replace"
        onClick={event => {
          event.preventDefault()
          event.stopPropagation()
          void pick('no')
        }}
      >
        No
      </button>
    </div>
  )
}
