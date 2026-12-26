'use client'

import { useEffect } from 'react'

const SCROLLING_CLASS = 'is-scrolling'
/** Stay visible a beat after scroll stops, then the CSS fade runs ~2.4s. */
const IDLE_MS = 2200

/**
 * Fades scrollbars in while the nearest Sand scroll surface is moving, then
 * out again after idle — so the left rail can read as part of the stage until
 * the user scrolls.
 */
export default function SandAutoHideScroll() {
  useEffect(() => {
    const roots = Array.from(document.querySelectorAll<HTMLElement>(
      '.sand-projects-scroll, .public-chat-stage',
    ))
    if (!roots.length) return

    const timers = new WeakMap<HTMLElement, number>()
    const onScroll = (event: Event) => {
      const root = event.currentTarget as HTMLElement
      root.classList.add(SCROLLING_CLASS)
      const prior = timers.get(root)
      if (prior) window.clearTimeout(prior)
      timers.set(root, window.setTimeout(() => {
        root.classList.remove(SCROLLING_CLASS)
        timers.delete(root)
      }, IDLE_MS))
    }

    for (const root of roots) {
      root.classList.add('sand-autohide-scroll')
      root.addEventListener('scroll', onScroll, { passive: true })
    }
    return () => {
      for (const root of roots) {
        root.removeEventListener('scroll', onScroll)
        root.classList.remove(SCROLLING_CLASS, 'sand-autohide-scroll')
        const prior = timers.get(root)
        if (prior) window.clearTimeout(prior)
      }
    }
  }, [])

  return null
}
