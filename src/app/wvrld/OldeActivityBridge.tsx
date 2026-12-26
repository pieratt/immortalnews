'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { GENERATION_STOPPED_EVENT } from '@/lib/generationActivity'
import {
  OLDE_POSTED_EVENT,
  chaseDeleteStoppedPost,
  oldeActivityToken,
  reattachOldeSubmission,
} from './oldeSubmission'
import {
  BINARY_POSTED_EVENT,
  binaryActivityToken,
  chaseTrashBinaryPost,
  reattachBinarySubmission,
} from './binary/binarySubmission'
import {
  OLDE_TRY_UNDO_EVENT,
  isOldeUndoTypingTarget,
  peekOldeUndo,
  performOldeUndo,
} from './oldeUndo'

/**
 * Invisible wiring between the site-wide utility bar and the olde pages:
 *
 *  - On mount, re-attach to a submit interrupted by a reload (the server
 *    kept filing it; the bar picks the story back up by token).
 *  - Refresh the feed when any submit lands, wherever the member wandered.
 *  - If STOP is pressed on a re-attached submit (no live fetch to abort),
 *    chase-delete the quote so Stop still leaves no evidence.
 */
function scheduleRecordRefresh(refresh: () => void) {
  let soon: number | null = null
  let again: number | null = null
  const pull = () => {
    if (soon != null) window.clearTimeout(soon)
    if (again != null) window.clearTimeout(again)
    soon = window.setTimeout(() => {
      refresh()
      again = window.setTimeout(() => refresh(), 1200)
    }, 180)
  }
  pull.cancel = () => {
    if (soon != null) window.clearTimeout(soon)
    if (again != null) window.clearTimeout(again)
  }
  return pull
}

export default function OldeActivityBridge() {
  const router = useRouter()

  useEffect(() => {
    const pull = scheduleRecordRefresh(() => router.refresh())
    const cleanupReattach = reattachOldeSubmission(pull)
    const cleanupBinary = reattachBinarySubmission(pull)
    const onPosted = () => {
      pull()
    }
    const onStopped = (event: Event) => {
      const detail = (event as CustomEvent<{ artifactId?: string }>).detail
      const token = oldeActivityToken(detail?.artifactId)
      if (token) void chaseDeleteStoppedPost(token)
      const binary = binaryActivityToken(detail?.artifactId)
      if (binary) void chaseTrashBinaryPost(binary)
    }
    window.addEventListener(OLDE_POSTED_EVENT, onPosted)
    window.addEventListener(BINARY_POSTED_EVENT, onPosted)
    window.addEventListener(GENERATION_STOPPED_EVENT, onStopped)
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z' || event.shiftKey) {
        return
      }
      const tryUndo = new Event(OLDE_TRY_UNDO_EVENT, { cancelable: true })
      window.dispatchEvent(tryUndo)
      if (tryUndo.defaultPrevented) {
        event.preventDefault()
        return
      }
      if (isOldeUndoTypingTarget(event.target)) return
      if (!peekOldeUndo()) return
      event.preventDefault()
      void performOldeUndo()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      pull.cancel()
      cleanupReattach()
      cleanupBinary()
      window.removeEventListener(OLDE_POSTED_EVENT, onPosted)
      window.removeEventListener(BINARY_POSTED_EVENT, onPosted)
      window.removeEventListener(GENERATION_STOPPED_EVENT, onStopped)
      window.removeEventListener('keydown', onKey)
    }
  }, [router])

  return null
}
