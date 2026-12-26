'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import {
  clearGenerationActivity,
  readGenerationActivities,
  startGenerationActivity,
} from '@/lib/generationActivity'
import { OLDE_COMPOSE_EVENT, type OldeComposeDetail } from './oldeCompose'
import { OLDE_LOGIN_EVENT } from './OldeNav'
import {
  newOldeArtifactId,
  oldeActivityToken,
  submitOldeQuote,
} from './oldeSubmission'
import {
  clearOldePending,
  OLDE_PENDING_CONFIRM_EVENT,
  oldeKindFromPaste,
  oldePendingIsLinks,
  oldePendingReadyStatus,
  oldePendingTitle,
  peekOldePending,
  stageOldePending,
  takeOldePending,
} from './oldePendingPost'
import {
  extractOldeUrls,
  isOldePrivateChatGptUrl,
  OLDE_CHAT_UNSHAREABLE,
  OLDE_CHAT_UNSHAREABLE_CODE,
} from '@/lib/oldeLinks'

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target.closest('input, textarea, select, [contenteditable="true"]')) return true
  return false
}

function composeModalOpen() {
  return Boolean(document.querySelector('[data-window-id="add"]'))
}

function composeHasContent(detail?: OldeComposeDetail | null) {
  return Boolean(detail?.text?.trim() || detail?.image || detail?.images?.length)
}

/**
 * Page-level paste: stage a glowing utility-bar chip and wait for Enter.
 * The compose modal stays closed. The folder is chosen when the post
 * lands, not when the link is recognized.
 */
export default function OldePendingPoster({ enabled }: { enabled: boolean }) {
  const pathname = usePathname()
  const confirmingRef = useRef(false)

  useEffect(() => {
    for (const row of readGenerationActivities()) {
      if (row.state === 'ready' && oldeActivityToken(row.artifactId) && !peekOldePending()) {
        clearGenerationActivity(row.artifactId)
      }
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    const onCompose = (event: Event) => {
      const detail = (event as CustomEvent<OldeComposeDetail>).detail
      if (!composeHasContent(detail)) return
      if (composeModalOpen()) return
      if (pathname.includes('/binary')) return

      const text = detail?.text ?? ''
      const images = detail?.images?.length
        ? detail.images
        : detail?.image
          ? [detail.image]
          : []
      const kind = oldeKindFromPaste(text, images.length > 0)
      const named = extractOldeUrls(text).length > 0 || images.length > 0
      const previous = peekOldePending()
      if (previous) clearGenerationActivity(previous.artifactId)
      const artifactId = newOldeArtifactId()
      if (extractOldeUrls(text).some(isOldePrivateChatGptUrl)) {
        if (previous) clearOldePending(previous.artifactId)
        startGenerationActivity({
          artifactId,
          href: window.location.pathname,
          title: 'ChatGPT',
          status: OLDE_CHAT_UNSHAREABLE,
          state: 'failed',
          errorCode: OLDE_CHAT_UNSHAREABLE_CODE,
          desk: 'chat',
        })
        return
      }
      stageOldePending({ artifactId, text, images, kind })
      startGenerationActivity({
        artifactId,
        href: window.location.pathname,
        title: oldePendingTitle(text, images.length > 0),
        status: oldePendingReadyStatus(text, images.length > 0),
        state: 'ready',
        ...(named ? { desk: kind } : {}),
      })
    }
    window.addEventListener(OLDE_COMPOSE_EVENT, onCompose)
    return () => window.removeEventListener(OLDE_COMPOSE_EVENT, onCompose)
  }, [enabled, pathname])

  useEffect(() => {
    if (!enabled) return
    const confirm = () => {
      const held = peekOldePending()
      if (!held || confirmingRef.current) return false
      confirmingRef.current = true
      takeOldePending(held.artifactId)
      void submitOldeQuote(
        {
          text: held.text,
          image: held.images[0] ?? null,
          images: held.images,
          ...(oldePendingIsLinks(held.text, held.kind) ? { links: true } : {}),
        },
        held.artifactId,
      ).then(outcome => {
        confirmingRef.current = false
        if (outcome === 'login') {
          clearGenerationActivity(held.artifactId)
          window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
        }
      })
      return true
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && peekOldePending()) {
        const held = peekOldePending()
        if (!held) return
        event.preventDefault()
        clearOldePending(held.artifactId)
        clearGenerationActivity(held.artifactId)
        return
      }
      if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
      if (composeModalOpen()) return
      if (isTypingTarget(event.target)) return
      if (!peekOldePending()) return
      event.preventDefault()
      confirm()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener(OLDE_PENDING_CONFIRM_EVENT, confirm)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener(OLDE_PENDING_CONFIRM_EVENT, confirm)
    }
  }, [enabled])

  return null
}
