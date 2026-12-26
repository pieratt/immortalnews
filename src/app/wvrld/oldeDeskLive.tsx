'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { oldePageDesk, type OldePageDesk } from '@/lib/oldeLinks'
import { oldeParseFilterList } from '@/lib/oldeTechShared'
import { oldeDeskOnPath, oldeDeskSlug, oldeIsSiteFolderPath } from '@/lib/oldeDeskSlugs'
import { oldeIsAboutPath, oldeIsAllPath, oldeIsUsersPath, oldePublicPath } from './oldePendingPost'

/** The live mosaic pile: All, Users, one type folder, or a later-shelf desk. */
export type OldeDeskId = 'all' | 'users' | OldePageDesk

/** Front mosaic (`/`, `/latest`, `/users`, `/about`) — desks filter in place. */
export function oldeIsStackPath(pathname: string) {
  const path = oldePublicPath(pathname)
  return path === '/' || path === '/latest' || path === '/all' || path === '/users' || path === '/about' || oldeIsSiteFolderPath(path)
}

export function oldeDeskFromLocation(pathname: string, search = ''): OldeDeskId {
  const query = search.startsWith('?') ? search.slice(1) : search
  const params = new URLSearchParams(query)
  if (oldeIsUsersPath(pathname)) return 'users'
  if (oldeIsAboutPath(pathname) || oldeIsAllPath(pathname) || params.get('all') === '1' || params.get('all') === 'true') {
    return 'all'
  }
  const fromPath = oldeDeskOnPath(pathname)
  if (fromPath) return fromPath
  const kinds = oldeParseFilterList(params.get('kind') ?? undefined)
  return oldePageDesk(kinds)
}

export function oldeDeskHref(desk: OldeDeskId) {
  if (desk === 'all') return '/latest'
  if (desk === 'users') return '/users'
  const slug = oldeDeskSlug(desk)
  return slug ? `/${slug}` : '/'
}

/** First `src` pick in a query string. */
export function oldeSourceFromSearch(search = ''): string | null {
  const query = search.startsWith('?') ? search.slice(1) : search
  const raw = new URLSearchParams(query).get('src')
  return oldeParseFilterList(raw ?? undefined)[0] ?? null
}

/** Type grid plus the source that should fill it. */
export function oldeSourceHref(desk: OldePageDesk, slug: string) {
  const base = oldeDeskHref(desk)
  return `${base}?src=${encodeURIComponent(slug)}`
}

/** First `member` pick in a query string. */
export function oldeMemberFromSearch(search = ''): string | null {
  const query = search.startsWith('?') ? search.slice(1) : search
  const raw = new URLSearchParams(query).get('member')
  return oldeParseFilterList(raw ?? undefined)[0] ?? null
}

/** The current folder, narrowed to one member. All opens the mixed pile. */
export function oldeMemberHref(slug: string, desk: OldeDeskId = 'all') {
  const member = encodeURIComponent(slug)
  if (desk === 'all' || desk === 'users') return `/latest?member=${member}`
  return `${oldeDeskHref(desk)}?member=${member}`
}

type OldePickState = {
  desk: OldeDeskId
  beneath: OldeDeskId
  source: string | null
  member: string | null
}

function oldeFeedOf(state: { desk: OldeDeskId; beneath: OldeDeskId }) {
  return state.desk === 'users' ? state.beneath : state.desk
}

/**
 * A source avatar opens that type's grid, narrowed to the source.
 * The same avatar again clears the filter and shows the whole grid.
 */
export function oldePickedSource(
  current: OldePickState,
  slug: string,
  desk: OldePageDesk,
): { next: OldePickState; href: string; replace: boolean } {
  const feed = oldeFeedOf(current)
  if (current.source === slug && feed === desk) {
    return {
      next: { ...current, source: null, member: null },
      href: current.desk === 'users' ? oldeDeskHref('users') : oldeDeskHref(desk),
      replace: true,
    }
  }
  const resolved = nextOldeDesk(current, desk)
  return {
    next: { desk: resolved.desk, beneath: resolved.beneath, source: slug, member: null },
    href: oldeSourceHref(desk, slug),
    replace: false,
  }
}

/**
 * A member avatar narrows the folder you're already on.
 * All opens the mixed pile. The same avatar again clears the filter.
 */
export function oldePickedMember(
  current: OldePickState,
  slug: string,
): { next: OldePickState; href: string; replace: boolean } {
  const feed = oldeFeedOf(current)
  if (current.member === slug) {
    const desk = current.desk === 'users' ? 'users' : feed
    return {
      next: { ...current, source: null, member: null },
      href: oldeDeskHref(desk),
      replace: true,
    }
  }
  if (feed !== 'all') {
    return {
      next: { desk: feed, beneath: feed, source: null, member: slug },
      href: oldeMemberHref(slug, feed),
      replace: false,
    }
  }
  const resolved = nextOldeDesk(current, 'all')
  return {
    next: { desk: resolved.desk, beneath: resolved.beneath, source: null, member: slug },
    href: oldeMemberHref(slug),
    replace: false,
  }
}

/**
 * Members opens over the pile and keeps the source filter.
 * A different type folder clears it.
 */
export function oldeSourceAfterDeskChange(
  current: { desk: OldeDeskId; source: string | null },
  next: OldeDeskId,
  resolvedDesk: OldeDeskId,
): string | null {
  if (next === 'users' || resolvedDesk === current.desk) return current.source
  return null
}

export type OldeDeskState = {
  desk: OldeDeskId
  /** Mosaic still showing under the Members layer. */
  beneath: OldeDeskId
}

type OldeDeskLive = OldeDeskState & {
  /** Source slug narrowing the visible grid. */
  source: string | null
  /** Member handle narrowing the visible grid. */
  member: string | null
}

export type OldeUsersHistory =
  | { op: 'push'; href: string; layer: boolean }
  | { op: 'replace'; href: string }
  | { op: 'back' }
  | { op: 'stay' }

/**
 * Members is a layer on the page you already have open.
 * A plain click writes `/users` over that page. Closing steps back.
 * A direct visit to `/users` has nothing under it, so closing pushes the pile.
 */
export function oldeUsersLayerHistory(
  current: OldeDeskState,
  resolved: OldeDeskState,
  here: string,
  pushedLayer: boolean,
): { history: OldeUsersHistory; pushedLayer: boolean } {
  const opening = resolved.desk === 'users' && current.desk !== 'users'
  const leaving = current.desk === 'users' && resolved.desk !== 'users'
  const path = here.split('?')[0] || '/'
  if (opening) {
    if (oldeIsUsersPath(path)) return { history: { op: 'stay' }, pushedLayer }
    return { history: { op: 'push', href: '/users', layer: true }, pushedLayer: true }
  }
  if (leaving && pushedLayer && resolved.desk === current.beneath) {
    return { history: { op: 'back' }, pushedLayer: false }
  }
  const href = oldeDeskHref(resolved.desk)
  if (href === here) return { history: { op: 'stay' }, pushedLayer: false }
  if (leaving && pushedLayer) {
    return { history: { op: 'replace', href }, pushedLayer: false }
  }
  return {
    history: { op: 'push', href, layer: resolved.desk === 'users' },
    pushedLayer: false,
  }
}

/** Members toggles. Any other desk replaces the pile and closes the layer. */
export function nextOldeDesk(state: OldeDeskState, next: OldeDeskId): OldeDeskState {
  if (next === 'users' && state.desk === 'users') {
    return { desk: state.beneath, beneath: state.beneath }
  }
  if (next === 'users') {
    const beneath = state.desk === 'users' ? state.beneath : state.desk
    return { desk: 'users', beneath }
  }
  return { desk: next, beneath: next }
}

const OldeDeskContext = createContext<{
  desk: OldeDeskId
  /** The mosaic under the page. Stays put while Members is open. */
  feed: OldeDeskId
  members: boolean
  mix: boolean
  stack: boolean
  /** Source slug narrowing whichever grid is up. */
  source: string | null
  /** Member handle narrowing whichever grid is up. */
  member: string | null
  setDesk: (next: OldeDeskId) => void
  /** Open that type's grid, showing only this source. */
  setSource: (slug: string, desk: OldePageDesk) => void
  /** Narrow the current folder to this member. All opens their mixed pile. */
  setMember: (slug: string) => void
} | null>(null)

/**
 * The front mosaic is one pile. Folders and All only change which
 * cards are showing — history updates, Next does not refetch.
 */
export function OldeDeskProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/'
  const searchParams = useSearchParams()
  const router = useRouter()
  const search = searchParams.toString()
  const pushedLayer = useRef(false)
  const [state, setState] = useState<OldeDeskLive>(() => {
    const desk = oldeDeskFromLocation(pathname, search)
    return {
      desk,
      beneath: desk === 'users' ? 'all' : desk,
      source: oldeSourceFromSearch(search),
      member: oldeMemberFromSearch(search),
    }
  })

  const applyLocation = useCallback((pathname: string, search: string) => {
    const next = oldeDeskFromLocation(pathname, search)
    const source = oldeSourceFromSearch(search)
    const member = oldeMemberFromSearch(search)
    if (!oldeIsUsersPath(pathname)) pushedLayer.current = false
    else if (window.history.state && (window.history.state as { oldeUsersLayer?: boolean }).oldeUsersLayer) {
      pushedLayer.current = true
    }
    setState(current => {
      if (next === 'users') {
        const beneath = current.beneath === 'users' ? 'all' : current.beneath
        if (
          current.desk === 'users'
          && current.beneath === beneath
          && current.source === source
          && current.member === member
        ) return current
        return { desk: 'users', beneath, source, member }
      }
      if (
        current.desk === next
        && current.beneath === next
        && current.source === source
        && current.member === member
      ) return current
      return { desk: next, beneath: next, source, member }
    })
  }, [])

  useEffect(() => {
    applyLocation(pathname, search)
  }, [pathname, search, applyLocation])

  useEffect(() => {
    const onPop = () => {
      applyLocation(window.location.pathname, window.location.search)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [applyLocation])

  const setDesk = useCallback((next: OldeDeskId) => {
    setState(current => {
      const resolved = nextOldeDesk(current, next)
      const source = oldeSourceAfterDeskChange(current, next, resolved.desk)
      const member = oldeSourceAfterDeskChange(
        { desk: current.desk, source: current.member },
        next,
        resolved.desk,
      )
      if (
        resolved.desk === current.desk
        && resolved.beneath === current.beneath
        && source === current.source
        && member === current.member
      ) return current
      const here = `${window.location.pathname}${window.location.search}`
      const step = oldeUsersLayerHistory(current, resolved, here, pushedLayer.current)
      pushedLayer.current = step.pushedLayer
      const prev = window.history.state
      if (step.history.op === 'push') {
        window.history.pushState(
          { ...(prev ?? {}), oldeUsersLayer: step.history.layer },
          '',
          step.history.href,
        )
      } else if (step.history.op === 'replace') {
        window.history.replaceState({ ...(prev ?? {}), oldeUsersLayer: false }, '', step.history.href)
      } else if (step.history.op === 'back') {
        window.history.back()
      }
      return { ...resolved, source, member }
    })
  }, [])

  const stateRef = useRef(state)
  stateRef.current = state

  const writePick = useCallback((href: string, replace: boolean) => {
    const onStack = oldeIsStackPath(window.location.pathname)
    if (onStack) {
      const here = `${window.location.pathname}${window.location.search}`
      if (href !== here) {
        const historyState = { ...(window.history.state ?? {}), oldeUsersLayer: false }
        if (replace) window.history.replaceState(historyState, '', href)
        else window.history.pushState(historyState, '', href)
      }
      pushedLayer.current = false
      return
    }
    if (replace) router.replace(href)
    else router.push(href)
  }, [router])

  const setSource = useCallback((slug: string, desk: OldePageDesk) => {
    const pick = oldePickedSource(stateRef.current, slug, desk)
    writePick(pick.href, pick.replace)
    setState(current => {
      const next = oldePickedSource(current, slug, desk).next
      if (
        next.desk === current.desk
        && next.beneath === current.beneath
        && next.source === current.source
        && next.member === current.member
      ) return current
      return next
    })
  }, [writePick])

  const setMember = useCallback((slug: string) => {
    const pick = oldePickedMember(stateRef.current, slug)
    writePick(pick.href, pick.replace)
    setState(current => {
      const next = oldePickedMember(current, slug).next
      if (
        next.desk === current.desk
        && next.beneath === current.beneath
        && next.source === current.source
        && next.member === current.member
      ) return current
      return next
    })
  }, [writePick])

  const stack = oldeIsStackPath(pathname)
  const feed = state.desk === 'users' ? state.beneath : state.desk
  const value = useMemo(
    () => ({
      desk: state.desk,
      feed,
      members: state.desk === 'users',
      mix: feed === 'all',
      stack,
      source: state.source,
      member: state.member,
      setDesk,
      setSource,
      setMember,
    }),
    [state.desk, state.source, state.member, feed, stack, setDesk, setSource, setMember],
  )

  return <OldeDeskContext.Provider value={value}>{children}</OldeDeskContext.Provider>
}

export function useOldeDesk() {
  const ctx = useContext(OldeDeskContext)
  return ctx ?? {
    desk: 'tweets' as OldeDeskId,
    feed: 'tweets' as OldeDeskId,
    members: false,
    mix: false,
    stack: false,
    source: null,
    member: null,
    setDesk: () => {},
    setSource: () => {},
    setMember: () => {},
  }
}
