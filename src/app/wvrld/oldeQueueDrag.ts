'use client'

import type { OldeQuoteUndoSnapshot } from '@/lib/oldeUndo'

/** Same-page queue drag: dataTransfer is empty during dragover, so the
    payload lives here until drop. */
export const OLDE_QUEUE_ITEM_MOVED = 'olde:queue-item-moved'

export type OldeQueueDrag = {
  fromId: number
  fromImages: string[]
  fromEmbeds: string[]
  fromPassages: string[]
  fromText: string
  fromKeep: boolean
  snapshot: OldeQuoteUndoSnapshot
} & (
  | { kind: 'image'; url: string; source?: string }
  | { kind: 'embed'; url: string }
  | { kind: 'text'; text: string; fromNative: boolean }
)

let active: OldeQueueDrag | null = null

export function beginOldeQueueDrag(payload: OldeQueueDrag, transfer?: DataTransfer) {
  active = payload
  document.documentElement.classList.add('olde-queue-dragging')
  if (!transfer) return
  transfer.effectAllowed = 'move'
  transfer.setData(
    'text/plain',
    payload.kind === 'text' ? payload.text : payload.url,
  )
}

export function peekOldeQueueDrag() {
  return active
}

export function endOldeQueueDrag() {
  active = null
  document.documentElement.classList.remove('olde-queue-dragging')
}

export function sourceHasRemainder(drag: OldeQueueDrag) {
  if (drag.kind === 'image') {
    return (
      drag.fromImages.some(url => url !== drag.url) ||
      drag.fromEmbeds.length > 0 ||
      drag.fromPassages.length > 0 ||
      Boolean(drag.fromText.trim()) ||
      drag.fromKeep
    )
  }
  if (drag.kind === 'embed') {
    return (
      drag.fromImages.length > 0 ||
      drag.fromEmbeds.some(url => url !== drag.url) ||
      drag.fromPassages.length > 0 ||
      Boolean(drag.fromText.trim()) ||
      drag.fromKeep
    )
  }
  return (
    drag.fromImages.length > 0 ||
    drag.fromEmbeds.length > 0 ||
    drag.fromPassages.some(text => text !== drag.text) ||
    (drag.fromNative ? false : Boolean(drag.fromText.trim())) ||
    drag.fromKeep
  )
}
