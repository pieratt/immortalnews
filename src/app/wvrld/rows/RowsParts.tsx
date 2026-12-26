import type { ReactNode } from 'react'
import Link from 'next/link'
import { ROWS_ROOT, rowsHref } from '@/lib/rowsRoutes'
import {
  SHELF_EMPTY,
  SHELF_LABEL,
  shelfDisplayName,
  type ShelfCounts,
  type ShelfItem,
  type ShelfKind,
  type ShelfSort,
  type ShelfViewer,
} from '@/lib/shelfShared'
import ShelfGrid from '../shelf/ShelfGrid'
import ShelfAction from '../shelf/ShelfAction'
import ShelfSortControl from '../shelf/ShelfSort'
import RowsCarousel from './RowsCarousel'

/** Most things one row runs to before it sends you to the whole shelf. */
const STRIP_MAX = 24

/**
 * The one shape every part of the page takes: a name in the column at
 * the far left, and what it names running to the right.
 */
export function RowsRow({
  label,
  children,
  className,
  ...rest
}: {
  label: ReactNode
  children: ReactNode
  className?: string
  'aria-label'?: string
}) {
  return (
    <section className={`rows-row${className ? ` ${className}` : ''}`} {...rest}>
      <div className="rows-label">{label}</div>
      <div className="rows-content">{children}</div>
    </section>
  )
}

/**
 * The first row: the site's name on the left, leading home; then every
 * shelf this page offers as plain words, and the things to press.
 */
export function RowsNav({
  handle,
  current,
  counts,
  allLabel,
  kinds,
  showEmpty = false,
  viewer,
}: {
  /** Whose page this is. Null is everyone's. */
  handle: string | null
  current: ShelfKind | null
  counts: ShelfCounts
  /** Name of the first word: the page with every shelf on it. */
  allLabel: string
  kinds: readonly ShelfKind[]
  /** Keep a word for a shelf with nothing on it (the owner's own page). */
  showEmpty?: boolean
  viewer: ShelfViewer
}) {
  const shown = kinds.filter(kind => showEmpty || counts[kind] > 0 || kind === current)
  const mine = viewer ? rowsHref(viewer.handle) : null
  return (
    <RowsRow
      className="is-nav"
      label={
        <Link href={ROWS_ROOT} className="rows-word is-on" aria-label="wvrld home">
          wvrld
        </Link>
      }
    >
      <nav className="rows-words" aria-label="Shelves">
        <Link
          href={rowsHref(handle)}
          className={`rows-word${current ? '' : ' is-on'}`}
          aria-current={current ? undefined : 'page'}
        >
          {allLabel}
        </Link>
        {shown.map(kind => (
          <Link
            key={kind}
            href={rowsHref(handle, kind)}
            className={`rows-word${current === kind ? ' is-on' : ''}`}
            aria-current={current === kind ? 'page' : undefined}
          >
            {SHELF_LABEL[kind]}
            {counts[kind] > 0 ? <span className="rows-tiny rows-figure">{counts[kind]}</span> : null}
          </Link>
        ))}
      </nav>
      <div className="rows-words is-tools">
        {viewer && mine ? (
          <>
            <ShelfAction action="add" kind={current} className="rows-word is-on">Add</ShelfAction>
            <Link
              href={mine}
              className={`rows-word${viewer.handle === handle ? ' is-on' : ''}`}
              aria-label={`Your shelf, @${viewer.handle}`}
            >
              {shelfDisplayName(viewer.name, viewer.handle)}
            </Link>
            <ShelfAction action="settings" className="rows-word">Settings</ShelfAction>
          </>
        ) : (
          <>
            <ShelfAction action="login" className="rows-word is-on">Start a shelf</ShelfAction>
            <ShelfAction action="login" className="rows-word">Log in</ShelfAction>
          </>
        )}
        <ShelfAction action="about" className="rows-word">About</ShelfAction>
      </div>
    </RowsRow>
  )
}

/**
 * One shelf as one row. On a page of several it is a single line of
 * things with a carousel at its end; `full` is the shelf's own page, where
 * the things wrap and fill the page.
 */
export function RowsShelf({
  handle,
  kind,
  items,
  total,
  sorts = [],
  full = false,
  showOwner = false,
  owner = false,
  tidy = false,
}: {
  /** Whose shelf this is. Null is everyone's. */
  handle: string | null
  kind: ShelfKind
  items: ShelfItem[]
  total: number
  /** Sorts this shelf can take, default first. */
  sorts?: readonly ShelfSort[]
  full?: boolean
  showOwner?: boolean
  /** The viewer owns this shelf: offer Add. */
  owner?: boolean
  /** The viewer may rearrange and remove (the owner, or an admin). */
  tidy?: boolean
}) {
  const href = rowsHref(handle, kind)
  const more = full ? total > items.length : total > Math.min(items.length, STRIP_MAX)
  return (
    <RowsRow
      aria-label={SHELF_LABEL[kind]}
      className={full ? 'is-full' : undefined}
      label={
        <>
          <h2 className="rows-name">
            <Link href={href}>{SHELF_LABEL[kind]}</Link>
          </h2>
          <p className="rows-tiny rows-mute">
            {total} {total === 1 ? 'item' : 'items'}
          </p>
          {items.length > 1 ? <ShelfSortControl ns="rows" choices={sorts} /> : null}
          {owner ? (
            <ShelfAction action="add" kind={kind} className="rows-word rows-tiny">
              Add
            </ShelfAction>
          ) : null}
          {!full && more ? (
            <Link href={href} className="rows-word rows-tiny">
              All {total}
            </Link>
          ) : null}
        </>
      }
    >
      {!items.length ? (
        <p className="rows-mute">{owner ? SHELF_EMPTY[kind].owner : SHELF_EMPTY[kind].visitor}</p>
      ) : full ? (
        <ShelfGrid
          ns="rows"
          profileRoot={ROWS_ROOT}
          kind={kind}
          items={items}
          sorts={sorts}
          showOwner={showOwner}
          manage={tidy}
          arrange={tidy}
        />
      ) : (
        <RowsCarousel track=".rows-grid">
          <ShelfGrid
            ns="rows"
            profileRoot={ROWS_ROOT}
            kind={kind}
            items={items}
            preview
            limit={STRIP_MAX}
            sorts={sorts}
            showOwner={showOwner}
          />
        </RowsCarousel>
      )}
      {full && more ? (
        <p className="rows-tiny rows-mute rows-note">
          Showing {items.length} of {total}.
        </p>
      ) : null}
    </RowsRow>
  )
}
