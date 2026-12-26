'use client'

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import SandNavLinks, { type SandNavActive } from './SandNavLinks'
import {
  artifactMatchesNavFilter,
  sandNavIdsFromCounts,
  type SandNavCounts,
} from './sandNavCounts'

type ProfileFilterContextValue = {
  filter: SandNavActive | null
  setFilter: (id: SandNavActive | null) => void
  matches: (type: string) => boolean
}

const ProfileFilterContext = createContext<ProfileFilterContextValue | null>(null)

function useProfileFilter() {
  const ctx = useContext(ProfileFilterContext)
  if (!ctx) throw new Error('ProfileTypeFilter components need ProfileFilterProvider')
  return ctx
}

/** Owns the active type filter for a maker profile page. */
export function ProfileFilterProvider({ children }: { children: ReactNode }) {
  const [filter, setFilter] = useState<SandNavActive | null>(null)
  const value = useMemo<ProfileFilterContextValue>(() => ({
    filter,
    setFilter,
    matches: (type: string) => artifactMatchesNavFilter(type, filter),
  }), [filter])

  return (
    <ProfileFilterContext.Provider value={value}>
      {children}
    </ProfileFilterContext.Provider>
  )
}

/** Left-nav type rows as in-page filters (not destinations). */
export function ProfileFilterNav({
  only,
  counts,
  leading,
}: {
  only?: readonly SandNavActive[]
  counts?: SandNavCounts
  leading?: ReactNode
}) {
  const { filter, setFilter } = useProfileFilter()
  return (
    <SandNavLinks
      hideHome
      homeBrand="wordmark"
      only={only}
      counts={counts}
      leading={leading}
      active={filter ?? undefined}
      filterMode
      onFilter={id => setFilter(filter === id ? null : id)}
    />
  )
}

/**
 * Front-page left nav: New Chat, Bookmarks, Activity / Members.
 * No type Prompts group — Postcard is the only live type.
 */
export function FrontFilterNav({
  counts,
}: {
  counts: SandNavCounts
}) {
  const { filter, setFilter } = useProfileFilter()
  const typeIds = sandNavIdsFromCounts(counts)
  const only: SandNavActive[] = [
    'home',
    'bookmarks',
    'activity',
    'members',
    ...typeIds,
  ]
  return (
    <SandNavLinks
      homeBrand="none"
      hideHomeMark
      only={only}
      counts={counts}
      active={filter ?? 'home'}
      filterMode
      onFilter={id => setFilter(filter === id ? null : id)}
    />
  )
}

/** Hide a feed/list row when it doesn't match the active type filter. */
export function ProfileFilterItem({
  type,
  children,
}: {
  type: string
  children: ReactNode
}) {
  const { matches } = useProfileFilter()
  if (!matches(type)) return null
  return <>{children}</>
}

/** Live count for the Chats label under the type filters. */
export function ProfileFilteredCount({
  types,
}: {
  types: readonly string[]
}) {
  const { filter } = useProfileFilter()
  const count = filter
    ? types.filter(type => artifactMatchesNavFilter(type, filter)).length
    : types.length
  return <small>{count}</small>
}
