/** Passage highlighter colors — stored on each UserProfile. */

import type { CSSProperties } from 'react'

export const OLDE_HIGHLIGHT_EVENT = 'olde:highlight'
export const OLDE_MARK_BG = '#e8e8e8'
export const OLDE_MARK_INK = '#171717'

export function isOldeKindleCard(kind: string | null | undefined): boolean {
  return kind === 'words' || kind === 'amazon'
}

export type OldeHighlight = { bg: string; ink: string }

export function sanitizeOldeHex(value?: string | null): string {
  const color = (value || '').trim().toLowerCase()
  const hex = color.startsWith('#') ? color : `#${color}`
  if (/^#[0-9a-f]{6}$/.test(hex)) return hex
  if (/^#[0-9a-f]{3}$/.test(hex)) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
  }
  return ''
}

export function defaultOldeHighlight(): OldeHighlight {
  return { bg: OLDE_MARK_BG, ink: OLDE_MARK_INK }
}

export function resolveOldeHighlight(profile?: {
  highlightBg?: string | null
  highlightInk?: string | null
} | null): OldeHighlight {
  return {
    bg: sanitizeOldeHex(profile?.highlightBg) || OLDE_MARK_BG,
    ink: sanitizeOldeHex(profile?.highlightInk) || OLDE_MARK_INK,
  }
}

/** Inline vars so each quote wears its author's colors, not a page-wide pair. */
export function oldeHighlightVars(next: OldeHighlight) {
  return {
    '--olde-mark-bg': next.bg,
    '--olde-mark-ink': next.ink,
  } as CSSProperties
}

export function announceOldeHighlight(handle: string, next: OldeHighlight) {
  window.dispatchEvent(
    new CustomEvent(OLDE_HIGHLIGHT_EVENT, { detail: { handle, bg: next.bg, ink: next.ink } }),
  )
}
