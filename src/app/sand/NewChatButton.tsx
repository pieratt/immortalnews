'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import SandAccessNotice, { sandAccessMessage } from './SandAccessNotice'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'

/** Opens a blank Text post; its composer contains the five posting formats. */
export default function NewChatButton() {
  const router = useRouter()
  const [working, setWorking] = useState(false)
  const [accessNotice, setAccessNotice] = useState<ReturnType<typeof sandAccessMessage>>(null)

  async function createPost() {
    if (working) return
    setWorking(true)
    setAccessNotice(null)
    const make = () => fetch('/api/artifacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postType: 'text' }),
    })
    try {
      let response = await make()
      let data = await response.json().catch(() => ({}))
      const blocked = sandAccessMessage(data)
      if (blocked) {
        setAccessNotice(blocked)
        return
      }
      if (response.status === 401) {
        const session = await fetch('/api/artifacts/session', { method: 'POST' })
        data = await session.json().catch(() => ({}))
        const sessionBlocked = sandAccessMessage(data)
        if (sessionBlocked) {
          setAccessNotice(sessionBlocked)
          return
        }
        if (!session.ok) return
        response = await make()
        data = await response.json().catch(() => ({}))
        const retryBlocked = sandAccessMessage(data)
        if (retryBlocked) {
          setAccessNotice(retryBlocked)
          return
        }
      }
      if (!response.ok) return
      const artifact = data?.artifact
      if (artifact?.userProfile?.slug && artifact?.slug) {
        router.push(`${WWWISH_PREFIX}/${artifact.userProfile.slug}/${artifact.slug}`)
      }
    } finally {
      setWorking(false)
    }
  }

  return (
    <span className="public-new-chat-wrap">
      <button
        type="button"
        className="public-new-chat"
        onClick={() => void createPost()}
        disabled={working}
        aria-label="Add post"
        title="Add post"
      >
        {working ? '…' : '＋'}
      </button>
      {accessNotice && (
        <SandAccessNotice
          code={accessNotice.code}
          message={accessNotice.message}
          onDismiss={() => setAccessNotice(null)}
        />
      )}
    </span>
  )
}
