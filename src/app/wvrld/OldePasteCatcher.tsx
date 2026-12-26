'use client'

import { useEffect } from 'react'
import { OLDE_COMPOSE_EVENT, OLDE_EMEND_PASTE_EVENT } from './oldeCompose'
import { imagesFromClipboard } from './oldeImageFile'

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target.closest('input, textarea, select, [contenteditable="true"]')) return true
  return false
}

/**
 * Logged-in only: a paste anywhere on the page that isn't already an
 * input opens a new entry and drops the clipboard into it. Text and
 * images both count — Cmd-V is the front door.
 *
 * An open Emend form wins: paste lands on that draft instead of a
 * new post, including images while the caret is in a field.
 */
export default function OldePasteCatcher({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled) return
    const onPaste = (event: ClipboardEvent) => {
      if ((event.target as HTMLElement | null)?.closest?.('.sand-modal')) return
      const text = event.clipboardData?.getData('text/plain') ?? ''
      const images = imagesFromClipboard(event.clipboardData)
      const image = images[0] ?? null
      if (!text.trim() && !image) return

      const editing = Boolean(document.querySelector('.olde-quote[data-editing]'))
      if (editing) {
        if (isTypingTarget(event.target) && !image) return
        event.preventDefault()
        window.dispatchEvent(
          new CustomEvent(OLDE_EMEND_PASTE_EVENT, {
            detail: { text, image, images },
          }),
        )
        return
      }

      if (isTypingTarget(event.target)) return
      event.preventDefault()
      window.dispatchEvent(
        new CustomEvent(OLDE_COMPOSE_EVENT, { detail: { text, image: image ?? null, images } }),
      )
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [enabled])

  return null
}
