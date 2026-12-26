'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { readWvrldAddUrl } from '@/lib/wvrldAcceptedUrls'
import { OLDE_COMPOSE_EVENT } from './oldeCompose'
import { OLDE_LOGIN_EVENT } from './OldeNav'
import { announceOldeFeedInsert } from './oldePendingPost'
import { markOldePosted } from './oldeSubmission'

const EXT_SOURCE = 'wvrld-ext'

function stripAddParam() {
  const url = new URL(window.location.href)
  if (!url.searchParams.has('add')) return
  url.searchParams.delete('add')
  const next = `${url.pathname}${url.search}${url.hash}`
  window.history.replaceState(window.history.state, '', next)
}

/**
 * Extension + `?add=` handoff:
 *  - a toolbar Add opens wvrld with `?add=` when you aren't signed in
 *  - a successful add from another tab injects the new quote into the feed
 */
export default function OldeExtensionHandoff({ enabled }: { enabled: boolean }) {
  const router = useRouter()
  const pathname = usePathname()
  const stagedRef = useRef('')

  useEffect(() => {
    const add = readWvrldAddUrl(window.location.search)
    if (!add || stagedRef.current === add) return
    if (!enabled) {
      window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
      return
    }
    stagedRef.current = add
    stripAddParam()
    window.dispatchEvent(new CustomEvent(OLDE_COMPOSE_EVENT, { detail: { text: add } }))
  }, [enabled, pathname])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window) return
      const msg = event.data
      if (!msg || msg.source !== EXT_SOURCE || msg.type !== 'wvrld/filed') return
      const quote = msg.payload?.quote
      if (!quote || typeof quote !== 'object') {
        router.refresh()
        return
      }
      announceOldeFeedInsert(quote as Record<string, unknown>)
      markOldePosted({ quote: quote as Record<string, unknown>, live: true })
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [router])

  return null
}
