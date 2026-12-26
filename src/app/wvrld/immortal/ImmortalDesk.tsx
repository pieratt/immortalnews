'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { OLDE_POSTED_EVENT, type OldePostedDetail } from '../oldeSubmission'

/**
 * The editor's hand on the page. Anything pasted here is filed as a
 * Wvrld post the usual way; when it lands, it is put at the top of
 * today's page. A visitor who is not an editor pastes nothing here.
 */
export default function ImmortalDesk({ editor }: { editor: boolean }) {
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (editor) return
    // Before the site's own paste catcher hears it.
    const onPaste = (event: ClipboardEvent) => event.stopPropagation()
    window.addEventListener('paste', onPaste, true)
    return () => window.removeEventListener('paste', onPaste, true)
  }, [editor])

  useEffect(() => {
    if (!editor) return
    const onPosted = (event: Event) => {
      const id = (event as CustomEvent<OldePostedDetail>).detail?.id
      if (typeof id !== 'number') return
      void fetch('/api/immortal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      }).then(res => {
        if (!res.ok) return
        // It lands on today's page, wherever it was pasted.
        if (pathname === '/' || pathname === '/immortal') router.refresh()
        else router.push('/')
      }).catch(() => {})
    }
    window.addEventListener(OLDE_POSTED_EVENT, onPosted)
    return () => window.removeEventListener(OLDE_POSTED_EVENT, onPosted)
  }, [editor, router, pathname])

  return null
}

/** Takes one post off the page. The post itself stays on Wvrld. */
export function ImmortalOff({ id }: { id: number }) {
  const router = useRouter()
  return (
    <button
      type="button"
      className="ot-off"
      aria-label="Take off the page"
      title="Take off the page"
      onClick={() => {
        void fetch('/api/immortal', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        }).then(res => {
          if (res.ok) router.refresh()
        }).catch(() => {})
      }}
    >
      ×
    </button>
  )
}
