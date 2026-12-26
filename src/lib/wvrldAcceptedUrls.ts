import {
  isOldeAmazonUrl,
  isOldeInstagramUrl,
  isOldeSpotifyUrl,
  isOldeTweetUrl,
  isOldeYoutubeUrl,
  oldeKindLabel,
  unwrapOldeKindleUrl,
  type OldeKind,
} from '@/lib/oldeLinks'
import { isVvorldwideUrl } from '@/lib/vvorldwide'

/** Mosaic desks the extension may file — same sniff as a ⌘V paste. */
export const WVRLD_DESK_KINDS = ['tweets', 'instagram', 'video', 'music', 'amazon', 'radio'] as const
export type WvrldDeskKind = (typeof WVRLD_DESK_KINDS)[number]

export function isWvrldDeskKind(value: unknown): value is WvrldDeskKind {
  return typeof value === 'string' && (WVRLD_DESK_KINDS as readonly string[]).includes(value)
}

/**
 * Which mosaic desk a URL would land on. Null for everything else
 * (chat, PDF, blogs, Gmail) — those stay ⌘V-only.
 */
export function wvrldDeskKindFromUrl(url: string): WvrldDeskKind | null {
  const trimmed = url.trim()
  if (!trimmed) return null
  if (isOldeYoutubeUrl(trimmed)) return 'video'
  if (isOldeTweetUrl(trimmed)) return 'tweets'
  if (isOldeInstagramUrl(trimmed)) return 'instagram'
  if (isOldeSpotifyUrl(trimmed)) return 'music'
  if (isOldeAmazonUrl(trimmed) || unwrapOldeKindleUrl(trimmed)) return 'amazon'
  if (isVvorldwideUrl(trimmed)) return 'radio'
  return null
}

export function isWvrldDeskUrl(url: string): boolean {
  return wvrldDeskKindFromUrl(url) != null
}

export function wvrldDeskLabel(kind: WvrldDeskKind): string {
  return oldeKindLabel(kind as OldeKind)
}

/** `?add=` on a wvrld page — only a desk URL is honored. */
export function readWvrldAddUrl(search: string): string | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const raw = (params.get('add') || '').trim()
  if (!raw) return null
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
  } catch {
    return null
  }
  return isWvrldDeskUrl(raw) ? raw : null
}
