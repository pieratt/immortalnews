'use client'

import { useRouter } from 'next/navigation'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'

/**
 * Treat a permanent object URL like a lightbox: × returns to the page
 * the card was opened from (front, profile, or another object).
 */
export default function ObjectLightboxClose({
  fallbackHref = WWWISH_PREFIX,
}: {
  fallbackHref?: string
}) {
  const router = useRouter()

  return (
    <button
      type="button"
      className="sand-object-lightbox-close"
      aria-label="Close"
      title="Close"
      onClick={() => {
        const here = window.location.href
        let from = ''
        try {
          if (document.referrer) {
            const ref = new URL(document.referrer)
            const path = ref.pathname.replace(/\/$/, '') || '/'
            if (
              ref.origin === window.location.origin
              && ref.href !== here
              && path !== `${WWWISH_PREFIX}/new`
            ) {
              from = `${ref.pathname}${ref.search}${ref.hash}`
            }
          }
        } catch {
          /* ignore */
        }
        router.push(from || fallbackHref)
      }}
    >
      ×
    </button>
  )
}
