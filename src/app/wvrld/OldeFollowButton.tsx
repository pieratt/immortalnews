'use client'

import { useState } from 'react'
import { OLDE_LOGIN_EVENT } from './OldeNav'

/**
 * Profile follow control. Following is the house default — the button
 * opens as "Following" unless this viewer has muted the person.
 */
export default function OldeFollowButton({
  handle,
  initialFollowing,
  canAct,
}: {
  handle: string
  initialFollowing: boolean
  canAct: boolean
}) {
  const [following, setFollowing] = useState(initialFollowing)
  const [busy, setBusy] = useState(false)

  async function toggle() {
    if (!canAct) {
      window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
      return
    }
    if (busy) return
    setBusy(true)
    const next = !following
    setFollowing(next)
    try {
      const response = await fetch(`/api/follow/${encodeURIComponent(handle)}`, {
        method: 'POST',
      })
      if (response.status === 401) {
        setFollowing(following)
        window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
        return
      }
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setFollowing(following)
        return
      }
      if (typeof data.following === 'boolean') setFollowing(data.following)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      className={`olde-follow${following ? ' is-on' : ''}`}
      disabled={busy}
      onClick={() => void toggle()}
    >
      {following ? 'Following' : 'Follow'}
    </button>
  )
}
