import Link from 'next/link'
import { oldeProfilePath } from '@/lib/oldeTechShared'
import {
  SHELF_KINDS,
  SHELF_LABEL,
  shelfDisplayName,
  shelfHref,
  type ShelfCounts,
  type ShelfKind,
  type ShelfViewer,
} from '@/lib/shelfShared'
import ShelfAction from './ShelfAction'

/**
 * The one row of navigation, set as plain words: every shelf on the
 * left, each with its count as a small raised figure; Add and the
 * viewer on the right. The word for the page you are on is full ink.
 */
export default function ShelfTabs({
  base,
  current,
  counts,
  allLabel,
  kinds: listed = SHELF_KINDS,
  showEmpty = false,
  viewer,
}: {
  /** `/` or the profile path. */
  base: string
  current: ShelfKind | null
  counts: ShelfCounts
  /** Name of the first word: the page with every shelf on it. */
  allLabel: string
  /** Shelves this page offers. A member can turn one off in Settings. */
  kinds?: readonly ShelfKind[]
  /** Keep a word for a shelf with nothing on it (the owner's own page). */
  showEmpty?: boolean
  viewer: ShelfViewer
}) {
  const kinds = listed.filter(kind => showEmpty || counts[kind] > 0 || kind === current)
  const mine = viewer ? oldeProfilePath(viewer.handle) : null
  return (
    <nav className="shelf-wrap shelf-nav" aria-label="Shelves">
      <div className="shelf-nav-words">
        <Link
          href={shelfHref(base)}
          className={`shelf-tab${current ? '' : ' is-on'}`}
          aria-current={current ? undefined : 'page'}
        >
          {allLabel}
        </Link>
        {kinds.map(kind => (
          <Link
            key={kind}
            href={shelfHref(base, kind)}
            className={`shelf-tab${current === kind ? ' is-on' : ''}`}
            aria-current={current === kind ? 'page' : undefined}
          >
            {SHELF_LABEL[kind]}
            {counts[kind] > 0 ? <sup className="shelf-count">{counts[kind]}</sup> : null}
          </Link>
        ))}
      </div>
      <div className="shelf-nav-words is-tools">
        {viewer && mine ? (
          <>
            <ShelfAction action="add" kind={current} className="shelf-tab is-on">
              <span className="shelf-hi">Add</span>
            </ShelfAction>
            <Link
              href={mine}
              className={`shelf-tab${base === mine ? ' is-on' : ''}`}
              aria-label={`Your shelf, @${viewer.handle}`}
            >
              {shelfDisplayName(viewer.name, viewer.handle)}
            </Link>
          </>
        ) : (
          <>
            <ShelfAction action="login" className="shelf-tab is-on">
              <span className="shelf-hi">Start a shelf</span>
            </ShelfAction>
            <ShelfAction action="login" className="shelf-tab">
              Log in
            </ShelfAction>
          </>
        )}
      </div>
    </nav>
  )
}
