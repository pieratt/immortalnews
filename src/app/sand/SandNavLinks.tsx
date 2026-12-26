'use client'

import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import ArtifactTypeIcon from './ArtifactTypeIcon'
import SandAutoHideScroll from './SandAutoHideScroll'
import SandHeartIcon from './SandHeartIcon'
import type { SandNavCounts } from './sandNavCounts'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'

export type SandNavActive =
  | 'home'
  | 'activity'
  | 'bookmarks'
  | 'members'
  | 'collections'
  | 'scrolls'
  | 'postcards'
  | 'articles'
  | 'galleries'
  | 'apps'

const FILTERABLE: ReadonlySet<SandNavActive> = new Set([
  'collections',
  'scrolls',
  'postcards',
  'articles',
  'galleries',
  'apps',
])

const BOTTOM_CHROME: ReadonlySet<SandNavActive> = new Set([
  'activity',
  'members',
  'bookmarks',
])

const NAV_COLLAPSED_KEY = 'sand-nav-collapsed'

/** White 4×4 checkerboard — Sand / New Chat mark. */
export function SandCheckerboardIcon() {
  const cells = [0, 1, 2, 3].flatMap(row => (
    [0, 1, 2, 3]
      .filter(col => (row + col) % 2 === 0)
      .map(col => (
        <rect
          key={`${row}-${col}`}
          x={col * 4}
          y={row * 4}
          width="4"
          height="4"
          fill="currentColor"
        />
      ))
  ))
  return (
    <svg
      className="sand-type-icon sand-type-icon-home"
      viewBox="0 0 16 16"
      width="1em"
      height="1em"
      aria-hidden="true"
    >
      {cells}
    </svg>
  )
}

/** @deprecated Prefer SandCheckerboardIcon. */
export function SandHomeIcon() {
  return <SandCheckerboardIcon />
}

/** ChatGPT-style sliding panel / sidebar toggle. */
export function SandSidebarPanelIcon() {
  return (
    <svg
      className="sand-sidebar-panel-icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    >
      <rect x="3.5" y="4.5" width="17" height="15" rx="3.2" />
      <path d="M9 4.5v15" />
    </svg>
  )
}

export { SandStretchedWord } from './SandStretchedWord'

const LINKS: Array<{
  id: SandNavActive
  href: string
  label: string
  icon: string
  kind: string
}> = [
  { id: 'home', href: `${WWWISH_PREFIX}/new`, label: 'New Postcard', icon: '', kind: 'home' },
  { id: 'bookmarks', href: `${WWWISH_PREFIX}/bookmarks`, label: 'Bookmarks', icon: '\u2606', kind: 'library' },
  { id: 'activity', href: `${WWWISH_PREFIX}/activity`, label: 'Activity', icon: '\u223F', kind: 'activity' },
  { id: 'members', href: `${WWWISH_PREFIX}/members`, label: 'Members', icon: '\u2609', kind: 'members' },
  { id: 'collections', href: `${WWWISH_PREFIX}/collections`, label: 'Player', icon: '🔗', kind: 'page' },
  { id: 'scrolls', href: `${WWWISH_PREFIX}/scrolls`, label: 'Scroll', icon: '☰', kind: 'scroll' },
  { id: 'postcards', href: `${WWWISH_PREFIX}/postcards`, label: 'Postcard', icon: '✉', kind: 'postcard' },
  { id: 'articles', href: `${WWWISH_PREFIX}/articles`, label: 'Primer', icon: '\u2315', kind: 'research' },
  { id: 'galleries', href: `${WWWISH_PREFIX}/galleries`, label: 'Moodboards', icon: '\u25A7', kind: 'gallery' },
  { id: 'apps', href: `${WWWISH_PREFIX}/apps`, label: 'Sandboxes', icon: '</>', kind: 'blank' },
]

/** @deprecated Prefer sandNavIdsFromCounts from sandNavCounts. */
export function sandNavIdsForTypes(types: Iterable<string>): SandNavActive[] {
  const present = new Set<SandNavActive>()
  for (const type of types) {
    if (type === 'page' || type === 'zine') present.add('collections')
    else if (type === 'scroll') present.add('scrolls')
    else if (type === 'postcard') present.add('postcards')
    else if (type === 'research') present.add('articles')
    else if (type === 'gallery') present.add('galleries')
    else if (type === 'blank') present.add('apps')
  }
  return LINKS
    .map(link => link.id)
    .filter((id): id is SandNavActive => present.has(id))
}

function NavRowIcon({ link }: { link: (typeof LINKS)[number] }) {
  return (
    <span className={`sand-nav-row-icon is-${link.kind}`} aria-hidden="true">
      {link.kind === 'home'
        ? <SandCheckerboardIcon />
        : link.kind === 'page' || link.kind === 'scroll' || link.kind === 'postcard' || link.kind === 'research' || link.kind === 'gallery' || link.kind === 'blank'
          ? <ArtifactTypeIcon type={link.kind} />
          : link.icon}
    </span>
  )
}

function NavRow({
  link,
  active,
  count,
  filterMode,
  onFilter,
  indented = false,
}: {
  link: (typeof LINKS)[number]
  active?: boolean
  count?: number
  filterMode?: boolean
  onFilter?: (id: SandNavActive) => void
  indented?: boolean
}) {
  const asFilter = Boolean(filterMode && onFilter && FILTERABLE.has(link.id))
  const className = [
    'sand-nav-row',
    active ? 'active' : '',
    indented ? 'is-vibe' : '',
  ].filter(Boolean).join(' ')
  const body = (
    <>
      <NavRowIcon link={link} />
      <strong>{link.label}</strong>
      {typeof count === 'number' && (
        <small className="sand-nav-row-count">{count}</small>
      )}
    </>
  )

  if (asFilter) {
    return (
      <button
        type="button"
        className={className}
        aria-pressed={active}
        onClick={() => onFilter?.(link.id)}
      >
        {body}
      </button>
    )
  }

  return (
    <Link href={link.href} className={className}>
      {body}
    </Link>
  )
}

function readNavCollapsed() {
  if (typeof window === 'undefined') return true
  try {
    const stored = window.localStorage.getItem(NAV_COLLAPSED_KEY)
    if (stored === null) return true
    return stored === '1'
  } catch {
    return true
  }
}

/**
 * Site pages section at the top of the left-hand column. New Chat and the
 * utility rows lead. Type filters are gone — Postcard is the only live type.
 */
export default function SandNavLinks({
  active,
  only,
  counts,
  leading,
  hideHome = false,
  hideHomeMark: _hideHomeMark = false,
  homeBrand: _homeBrand = 'none',
  filterMode = false,
  onFilter,
  /** When true, only render Activity / Members / Bookmarks. */
  bottomChromeOnly = false,
  /** When true, omit Activity / Members / Bookmarks (render them separately below). */
  omitBottomChrome = false,
}: {
  active?: SandNavActive
  /** When set, only these rows render (front-page order preserved). */
  only?: readonly SandNavActive[]
  /** Per-row counts (Surf / Primer / … / Members). */
  counts?: SandNavCounts
  /** Optional block above the list (e.g. profile masthead). */
  leading?: ReactNode
  /** Profile columns: drop the New Chat list row (brand mark is used instead). */
  hideHome?: boolean
  /** @deprecated The corner never shows a wordmark anymore — heart + toggle only. */
  hideHomeMark?: boolean
  /** @deprecated Brand is always the stretched WV mark in the header row. */
  homeBrand?: 'wordmark' | 'none'
  /** Type rows become in-page filters instead of destinations. */
  filterMode?: boolean
  onFilter?: (id: SandNavActive) => void
  bottomChromeOnly?: boolean
  omitBottomChrome?: boolean
}) {
  const [collapsed, setCollapsed] = useState(true)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    setCollapsed(readNavCollapsed())
  }, [])

  useEffect(() => {
    if (!mounted) return
    const shell = document.querySelector('.public-thing-shell')
    shell?.classList.toggle('is-nav-collapsed', collapsed)
    try {
      window.localStorage.setItem(NAV_COLLAPSED_KEY, collapsed ? '1' : '0')
    } catch {
      /* private mode */
    }
    return () => {
      shell?.classList.remove('is-nav-collapsed')
    }
  }, [collapsed, mounted])

  const links = LINKS.filter(link => {
    if (bottomChromeOnly) {
      return BOTTOM_CHROME.has(link.id) && (!only || only.includes(link.id))
    }
    if (BOTTOM_CHROME.has(link.id)) {
      if (omitBottomChrome) return false
      return !only || only.includes(link.id)
    }
    if (link.id === 'home') {
      return !hideHome && (!only || only.includes(link.id))
    }
    if (FILTERABLE.has(link.id)) return false
    return !only || only.includes(link.id)
  })

  const homeLink = links.find(link => link.id === 'home')
  const bookmarksLink = links.find(link => link.id === 'bookmarks')
  const otherBottomLinks = links.filter(
    link => BOTTOM_CHROME.has(link.id) && link.id !== 'bookmarks',
  )
  if (!links.length && !leading && bottomChromeOnly) return null

  // Spacer under the fixed heart + toggle — keeps the drawer content from
  // sliding beneath them. The corner itself carries no wordmark anywhere.
  const header = !bottomChromeOnly ? (
    <div className="sand-nav-brand-row" />
  ) : null

  // Fixed top-left chrome: home heart + new-postcard + sidebar toggle,
  // nothing else. Portaled to <body> and rendered in BOTH drawer states so
  // the buttons never move, whatever page or view is underneath.
  const fixedChrome = mounted && !bottomChromeOnly
    ? createPortal(
        <div className="sand-nav-fixed-chrome">
          <Link
            className="sand-nav-home-btn"
            href={WWWISH_PREFIX}
            aria-label="Home"
            title="Home"
          >
            <SandHeartIcon />
          </Link>
          <Link
            className="sand-nav-new-btn"
            href={`${WWWISH_PREFIX}/new`}
            aria-label="New postcard"
            title="New postcard"
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path
                d="M8 2.4v11.2M2.4 8h11.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </Link>
          <button
            type="button"
            className="sand-nav-toggle"
            aria-label={collapsed ? 'Open sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Open sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed(value => !value)}
          >
            <SandSidebarPanelIcon />
          </button>
        </div>,
        document.body,
      )
    : null

  return (
    <>
      {!bottomChromeOnly && <SandAutoHideScroll />}
      {fixedChrome}
      {header}
      {!bottomChromeOnly && leading}
      {(homeLink || bookmarksLink || otherBottomLinks.length > 0) && (
        <nav
          className={`sand-nav-links${bottomChromeOnly ? ' is-bottom-chrome' : ''}`}
          aria-label={filterMode ? 'Filter by prompt' : 'Wvrld'}
        >
          {homeLink && (
            <NavRow
              link={homeLink}
              active={active === homeLink.id}
              count={counts?.[homeLink.id]}
              filterMode={filterMode}
              onFilter={onFilter}
            />
          )}

          {bookmarksLink && (
            <NavRow
              link={bookmarksLink}
              active={active === bookmarksLink.id}
              count={counts?.[bookmarksLink.id]}
              filterMode={filterMode}
              onFilter={onFilter}
            />
          )}

          {otherBottomLinks.map(link => (
            <NavRow
              key={link.id}
              link={link}
              active={active === link.id}
              count={counts?.[link.id]}
              filterMode={filterMode}
              onFilter={onFilter}
            />
          ))}

        </nav>
      )}
    </>
  )
}
