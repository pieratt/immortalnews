'use client'

import { useCallback, useEffect, useState } from 'react'
import { OLDE_MOSAIC_KINDS } from '@/lib/oldeLinks'
import { OLDE_POSTED_EVENT } from './oldeSubmission'

/**
 * Per-app "seen" watermarks in localStorage — not cookies, not sent
 * to the server. A desk is fresh when its newest public id is newer
 * than the last one this browser marked seen.
 */

const STORAGE_KEY = 'wvrld-seen-kinds'

export type OldeSeenKinds = Record<string, number>

export function readSeenKinds(): OldeSeenKinds {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: OldeSeenKinds = {}
    for (const [kind, value] of Object.entries(parsed)) {
      const id = Number(value)
      if (Number.isInteger(id) && id > 0) out[kind] = id
    }
    return out
  } catch {
    return {}
  }
}

function writeSeenKinds(next: OldeSeenKinds) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* private mode */
  }
}

export function writeSeenKind(kind: string, id: number) {
  if (!kind || !Number.isInteger(id) || id <= 0) return
  const current = readSeenKinds()
  const prev = current[kind] ?? 0
  if (id <= prev) return
  writeSeenKinds({ ...current, [kind]: id })
}

/** First visit: remember the current head so every app does not light up. */
export function seedSeenKind(kind: string, latestId: number) {
  if (!kind || !Number.isInteger(latestId) || latestId <= 0) return
  const current = readSeenKinds()
  if (current[kind] != null) return
  writeSeenKinds({ ...current, [kind]: latestId })
}

export function kindHasUnseen(kind: string, latestId: number): boolean {
  if (!kind || !Number.isInteger(latestId) || latestId <= 0) return false
  const seen = readSeenKinds()[kind]
  if (seen == null) return false
  return latestId > seen
}

export function latestIdForApp(
  kind: string,
  heads: Partial<Record<string, number>>,
): number {
  if (kind === 'amazon') {
    return Math.max(heads.amazon ?? 0, heads.words ?? 0)
  }
  return heads[kind] ?? 0
}

export function useOldeAppFresh(watching?: string | null) {
  const [fresh, setFresh] = useState<Record<string, boolean>>({})
  const [heads, setHeads] = useState<Partial<Record<string, number>>>({})

  const apply = useCallback((next: Partial<Record<string, number>>) => {
    setHeads(next)
    const dots: Record<string, boolean> = {}
    for (const kind of OLDE_MOSAIC_KINDS) {
      const id = latestIdForApp(kind, next)
      seedSeenKind(kind, id)
      dots[kind] = watching === kind ? false : kindHasUnseen(kind, id)
    }
    setFresh(dots)
  }, [watching])

  const markSeen = useCallback((kind: string, source = heads) => {
    const id = latestIdForApp(kind, source)
    writeSeenKind(kind, id)
    setFresh(current => (current[kind] ? { ...current, [kind]: false } : current))
  }, [heads])

  useEffect(() => {
    let cancelled = false
    const poll = async () => {
      if (document.visibilityState === 'hidden') return
      try {
        const res = await fetch('/api/quotes/fresh?heads=1', { cache: 'no-store' })
        if (!res.ok || cancelled) return
        const data = (await res.json()) as { latest?: Partial<Record<string, number>> }
        if (!cancelled && data.latest) apply(data.latest)
      } catch {
        /* keep last dots */
      }
    }
    // Once when the page opens, and again when the reader comes back to it.
    // A timer would keep the production database awake for as long as the tab is.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void poll()
    }
    void poll()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener(OLDE_POSTED_EVENT, poll)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener(OLDE_POSTED_EVENT, poll)
    }
  }, [apply])

  useEffect(() => {
    if (watching) markSeen(watching)
  }, [watching, heads, markSeen])

  return { fresh, markSeen }
}
