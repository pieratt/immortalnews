'use client'

import type { OldeQuoteUndoSnapshot } from '@/lib/oldeUndo'
import { OLDE_POSTED_EVENT } from './oldeSubmission'

/** Draft-form undo handled by the open editor before session restore. */
export const OLDE_TRY_UNDO_EVENT = 'olde:try-undo'

const MAX = 40
const stack: OldeQuoteUndoSnapshot[][] = []

export function pushOldeUndo(quotes: OldeQuoteUndoSnapshot[]) {
  if (!quotes.length) return
  stack.push(quotes)
  if (stack.length > MAX) stack.shift()
}

export function peekOldeUndo() {
  return stack[stack.length - 1] ?? null
}

export async function performOldeUndo(): Promise<boolean> {
  const quotes = peekOldeUndo()
  if (!quotes) return false
  const res = await fetch('/api/quotes/undo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ quotes }),
  })
  if (!res.ok) return false
  stack.pop()
  window.dispatchEvent(new Event(OLDE_POSTED_EVENT))
  return true
}

export function isOldeUndoTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
}
