import type { ReactNode } from 'react'
import Link from 'next/link'
import {
  SHELF_EMPTY,
  SHELF_LABEL,
  shelfHref,
  shelfSorted,
  type ShelfCounts,
  type ShelfItem,
  type ShelfKind,
  type ShelfSort,
} from '@/lib/shelfShared'
import ShelfGrid from '../shelf/ShelfGrid'
import ShelfSortControl from '../shelf/ShelfSort'
import PosterShelves from './PosterShelves'

/** Most tiles a two-row preview shows: four across. */
const PREVIEW_MAX = 8

/**
 * The head of a page: two lines. The first is the name in bold capitals
 * with a few facts after it; the name leads back to the page of
 * everything. The second is the shelves in serif capitals.
 *
 * A member's head is set at the left behind their `face`, with
 * `children` (things to press) to the right, over the last column.
 * `headline` keeps that same place for a sentence, in place of the
 * name and the facts beside it. `centered` sets the two lines in the
 * middle of the page instead.
 */
export function PosterHead({
  face,
  name,
  facts,
  base,
  current,
  counts,
  kinds,
  showEmpty,
  headline = false,
  centered = false,
  children,
}: {
  face?: ReactNode
  name: string
  /** What follows the name on the first line. */
  facts?: ReactNode
  base: string
  current: ShelfKind | null
  counts: ShelfCounts
  kinds: readonly ShelfKind[]
  /** List shelves that hold nothing. */
  showEmpty: boolean
  /** The first line is a sentence, not a name in capitals. */
  headline?: boolean
  centered?: boolean
  children?: ReactNode
}) {
  const shown = kinds.filter(kind => showEmpty || counts[kind] > 0 || kind === current)
  return (
    <header className="poster-wrap">
      <div className={`poster-head${headline ? ' is-headline' : ''}${centered ? ' is-center' : ''}`}>
        <div className="poster-id">
          {face}
          <div className="poster-id-text">
            <div className="poster-id-line">
              <h1 className="poster-id-name">
                <Link href={shelfHref(base)} aria-current={current ? undefined : 'page'}>
                  {name}
                </Link>
              </h1>
              {facts}
            </div>
          </div>
        </div>
        {children ? <div className="poster-aside">{children}</div> : null}
        <PosterShelves base={base} current={current} kinds={shown} />
      </div>
    </header>
  )
}

/**
 * The small line over a grid, at the far right: how many there are and,
 * when offered, how they are ordered.
 */
export function PosterBar({ total, sorts }: { total: number; sorts?: readonly ShelfSort[] }) {
  return (
    <div className="poster-bar">
      <span className="poster-bar-count">{total}</span>
      {sorts ? <ShelfSortControl ns="poster" choices={sorts} /> : null}
    </div>
  )
}

/**
 * The few items a two-row preview can show under any of its sorts. The
 * grid sorts in the browser, so it needs each sort's front rows and no more.
 */
function previewPool(items: ShelfItem[], sorts: readonly ShelfSort[]): ShelfItem[] {
  if (items.length <= PREVIEW_MAX) return items
  const keep = new Set<number>()
  for (const sort of sorts.length ? sorts : (['custom'] as const)) {
    for (const item of shelfSorted(items, sort).slice(0, PREVIEW_MAX)) keep.add(item.id)
  }
  return items.filter(item => keep.has(item.id))
}

/**
 * One shelf as two rows, on a page that shows several. Its name sits on
 * the left and leads to the whole shelf; the count is at the far right.
 * `lead` is the first grid on a page: no name over it, and its line
 * carries the sorts, which every grid on the page follows.
 */
export function PosterSection({
  base,
  kind,
  items,
  total,
  sorts = [],
  lead = false,
  showOwner = false,
}: {
  base: string
  kind: ShelfKind
  items: ShelfItem[]
  total: number
  /** Sorts this shelf can take, default first. */
  sorts?: readonly ShelfSort[]
  lead?: boolean
  showOwner?: boolean
}) {
  const href = shelfHref(base, kind)
  return (
    <section className={`poster-section${lead ? ' is-plain' : ''}`} aria-label={SHELF_LABEL[kind]}>
      {lead ? (
        <PosterBar total={total} sorts={sorts} />
      ) : (
        <header className="poster-section-head">
          <h2 className="poster-heading">
            <Link href={href}>{SHELF_LABEL[kind]}</Link>
          </h2>
          <PosterBar total={total} />
        </header>
      )}
      {items.length ? (
        <ShelfGrid
          ns="poster"
          remarks
          kind={kind}
          items={previewPool(items, sorts)}
          preview
          limit={PREVIEW_MAX}
          sorts={sorts}
          shuffle
          showOwner={showOwner}
        />
      ) : (
        <p className="poster-empty">{SHELF_EMPTY[kind].visitor}</p>
      )}
    </section>
  )
}
