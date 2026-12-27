'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { immortalWait } from '@/lib/immortalShared'

/**
 * How long until the next page goes out, kept current while the page
 * is open. When the moment comes the page is read again, so whoever
 * was waiting sees the new one arrive.
 */
export default function ImmortalNext({ at, said }: { at: string; said: string }) {
  const router = useRouter()
  const [wait, setWait] = useState<string | null>(said)
  // The moment already asked for, so the page is read again once, not every tick.
  const asked = useRef('')

  useEffect(() => {
    const until = new Date(at)
    const tick = () => {
      const now = new Date()
      if (now < until) return setWait(immortalWait(until, now))
      setWait(null)
      if (asked.current !== at) {
        asked.current = at
        router.refresh()
      }
    }
    tick()
    const timer = window.setInterval(tick, 20_000)
    return () => window.clearInterval(timer)
  }, [at, router])

  return <span className="ot-next">{wait ? `Next page in ${wait}` : 'A new page is out'}</span>
}
