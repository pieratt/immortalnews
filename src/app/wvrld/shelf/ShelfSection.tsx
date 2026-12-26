import Link from 'next/link'
import {
  SHELF_EMPTY,
  SHELF_LABEL,
  shelfHref,
  type ShelfItem,
  type ShelfKind,
} from '@/lib/shelfShared'
import ShelfGrid from './ShelfGrid'
import ShelfAction from './ShelfAction'

/** Most tiles a two-row preview can show: four across. */
const PREVIEW_MAX = 8

/** One titled shelf on a page that shows several: title, count, two rows. */
export default function ShelfSection({
  base,
  kind,
  items,
  total,
  showOwner = false,
  owner = false,
}: {
  base: string
  kind: ShelfKind
  items: ShelfItem[]
  total: number
  showOwner?: boolean
  /** The viewer owns this shelf: offer Add and the tile tools. */
  owner?: boolean
}) {
  const href = shelfHref(base, kind)
  return (
    <section className="shelf-section is-titled" aria-label={SHELF_LABEL[kind]}>
      <header className="shelf-section-head">
        <h2 className="shelf-title">
          <Link href={href}>{SHELF_LABEL[kind]}</Link>
          {total > 0 ? <sup className="shelf-count">{total}</sup> : null}
        </h2>
        <div className="shelf-section-tools">
          {owner ? (
            <ShelfAction action="add" kind={kind} className="shelf-link">
              Add
            </ShelfAction>
          ) : null}
          {total > PREVIEW_MAX ? (
            <Link href={href} className="shelf-link">
              All {total}
            </Link>
          ) : null}
        </div>
      </header>
      {items.length ? (
        <ShelfGrid
          kind={kind}
          items={items.slice(0, PREVIEW_MAX)}
          preview
          showOwner={showOwner}
          manage={owner}
        />
      ) : (
        <p className="shelf-empty">
          {owner ? SHELF_EMPTY[kind].owner : SHELF_EMPTY[kind].visitor}
          {owner ? (
            <>
              {' '}
              <ShelfAction action="add" kind={kind} className="shelf-link">
                <span className="shelf-hi">Add {SHELF_LABEL[kind].toLowerCase()}</span>
              </ShelfAction>
            </>
          ) : null}
        </p>
      )}
    </section>
  )
}
