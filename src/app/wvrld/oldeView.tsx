'use client'

import { createContext, useCallback, useContext, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import {
  oldeAvatarSrc,
  oldeWriteViewCookie,
  type OldeAspectId,
  type OldeBannerCrop,
  type OldePageView,
} from '@/lib/oldeTechShared'
import { oldeIsAllPath } from './oldePendingPost'

export type OldeAspectOwner = {
  handle: string
  name: string
  src: string
  style?: CSSProperties
}

export type OldeAspectDefault = {
  src: string
  crop: OldeBannerCrop | null
}

const OldeViewContext = createContext<{
  view: OldePageView
  setView: (next: OldePageView) => void
  aspectOwner: OldeAspectOwner
  aspectDefaults: Partial<Record<OldeAspectId, OldeAspectDefault>>
  amazonCatalog: Record<string, string>
} | null>(null)

const FALLBACK_OWNER: OldeAspectOwner = {
  handle: 'pieratt',
  name: 'Pieratt',
  src: oldeAvatarSrc({ slug: 'pieratt' }),
}

const EMPTY_ASPECT_DEFAULTS: Partial<Record<OldeAspectId, OldeAspectDefault>> = {}
const EMPTY_AMAZON_CATALOG: Record<string, string> = {}

/**
 * Grid vs Feed is a wrapping-track change on nodes already on the page.
 * A router.replace was refetching the whole record (DB + RSC) for a
 * CSS wrap — that's why the west-rail buttons felt frozen.
 */
export function OldeViewProvider({
  initial,
  aspectOwner = FALLBACK_OWNER,
  aspectDefaults = EMPTY_ASPECT_DEFAULTS,
  amazonCatalog = EMPTY_AMAZON_CATALOG,
  children,
}: {
  initial: OldePageView
  aspectOwner?: OldeAspectOwner
  aspectDefaults?: Partial<Record<OldeAspectId, OldeAspectDefault>>
  amazonCatalog?: Record<string, string>
  children: ReactNode
}) {
  const [view, setViewState] = useState(initial)
  const mix = oldeIsAllPath(usePathname() || '')

  const setView = useCallback((next: OldePageView) => {
    setViewState(current => {
      if (next === current) return current
      oldeWriteViewCookie(next)
      const params = new URLSearchParams(window.location.search)
      if (next === 'mosaic') params.delete('view')
      else params.set('view', next)
      const query = params.toString()
      window.history.replaceState(
        window.history.state,
        '',
        query ? `${window.location.pathname}?${query}` : window.location.pathname,
      )
      return next
    })
  }, [])

  const value = useMemo(
    () => ({
      view: mix ? 'mosaic' : view,
      setView,
      aspectOwner,
      aspectDefaults,
      amazonCatalog,
    }),
    [mix, view, setView, aspectOwner, aspectDefaults, amazonCatalog],
  )
  return <OldeViewContext.Provider value={value}>{children}</OldeViewContext.Provider>
}

export function useOldeView(fallback: OldePageView = 'mosaic') {
  const ctx = useContext(OldeViewContext)
  return ctx ?? {
    view: fallback,
    setView: () => {},
    aspectOwner: FALLBACK_OWNER,
    aspectDefaults: EMPTY_ASPECT_DEFAULTS,
    amazonCatalog: EMPTY_AMAZON_CATALOG,
  }
}

export function useOldeAmazonCatalog() {
  return useOldeView().amazonCatalog
}

export function useOldeAspectOwner() {
  return useOldeView().aspectOwner
}

export function useOldeAspectDefaults() {
  return useOldeView().aspectDefaults
}
