import type { CSSProperties } from 'react'
import Link from 'next/link'
import type { ShelfList } from '@/lib/shelf'
import { rowsHref } from '@/lib/rowsRoutes'
import {
  SHELF_KINDS,
  type ShelfCounts,
  type ShelfKind,
  type ShelfOwner,
  type ShelfSort,
  type ShelfViewer,
} from '@/lib/shelfShared'
import RowsShell from './RowsShell'
import RowsCarousel from './RowsCarousel'
import { RowsNav, RowsRow, RowsShelf } from './RowsParts'

/** Everyone's shelf has no order of its own: newest first, or best rated. */
const EVERYONE_SORTS: readonly ShelfSort[] = ['recent', 'rated']

/** The front page of the Rows site. The page file loads; this draws. */
export default function RowsHome({
  viewer,
  banner,
  current,
  shelves,
  counts,
  people,
}: {
  viewer: ShelfViewer
  banner: string
  current: ShelfKind | null
  shelves: Record<ShelfKind, ShelfList>
  counts: ShelfCounts
  people: (ShelfOwner & { count: number })[]
}) {
  const nothing = SHELF_KINDS.every(kind => counts[kind] === 0)
  return (
    <RowsShell viewer={viewer} viewerBanner={banner} kind={current}>
      <RowsNav
        handle={null}
        current={current}
        counts={counts}
        allLabel="Everything"
        kinds={SHELF_KINDS}
        showEmpty
        viewer={viewer}
      />

      <main className="rows-body">
        {current ? (
          <RowsShelf
            handle={null}
            kind={current}
            items={shelves[current].items}
            total={shelves[current].total}
            sorts={EVERYONE_SORTS}
            full
            showOwner
          />
        ) : nothing ? (
          <RowsRow label={<p className="rows-name">Empty</p>}>
            <p className="rows-mute">Nothing on the shelf yet. Be the first to add something.</p>
          </RowsRow>
        ) : (
          <>
            {SHELF_KINDS.filter(kind => counts[kind] > 0).map(kind => (
              <RowsShelf
                key={kind}
                handle={null}
                kind={kind}
                items={shelves[kind].items}
                total={shelves[kind].total}
                sorts={EVERYONE_SORTS}
                showOwner
              />
            ))}
            {people.length ? (
              <RowsRow
                aria-label="People"
                label={
                  <>
                    <h2 className="rows-name">People</h2>
                    <p className="rows-tiny rows-mute">
                      {people.length} {people.length === 1 ? 'member' : 'members'}
                    </p>
                  </>
                }
              >
                <RowsCarousel track=".rows-people">
                <ul className="rows-people">
                  {people.map(person => (
                    <li key={person.handle} className="rows-person">
                      <Link href={rowsHref(person.handle)} className="rows-person-link">
                        <span className="rows-person-face" style={person.crop as CSSProperties}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img className="rows-face-img" src={person.avatar} alt="" loading="lazy" />
                        </span>
                        <span className="rows-person-name">{person.name}</span>
                      </Link>
                      <span className="rows-tiny rows-mute">
                        {person.count} {person.count === 1 ? 'favorite' : 'favorites'}
                      </span>
                    </li>
                  ))}
                </ul>
                </RowsCarousel>
              </RowsRow>
            ) : null}
          </>
        )}
      </main>
    </RowsShell>
  )
}
