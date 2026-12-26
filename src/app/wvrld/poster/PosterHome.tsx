import type { ShelfList } from '@/lib/shelf'
import {
  SHELF_KINDS,
  SHELF_LABEL,
  type ShelfCounts,
  type ShelfKind,
  type ShelfSort,
  type ShelfViewer,
} from '@/lib/shelfShared'
import ShelfGrid from '../shelf/ShelfGrid'
import PosterShell from './PosterShell'
import { PosterBar, PosterHead, PosterSection } from './PosterParts'

const EVERYONE_SORTS: readonly ShelfSort[] = ['recent', 'rated']

/** The front page in the Poster look. The page file loads; this draws. */
export default function PosterHome({
  viewer,
  banner,
  current,
  shelves,
  counts,
}: {
  viewer: ShelfViewer
  banner: string
  current: ShelfKind | null
  shelves: Record<ShelfKind, ShelfList>
  counts: ShelfCounts
}) {
  const nothing = SHELF_KINDS.every(kind => counts[kind] === 0)
  // Everyone's shelf has no order of its own: newest first, or best rated.
  const sorts = EVERYONE_SORTS
  return (
    <PosterShell viewer={viewer} viewerBanner={banner} kind={current} here="everyone">
      <PosterHead
        name="Magazine of favorite stuff."
        base="/"
        current={current}
        counts={counts}
        kinds={SHELF_KINDS}
        showEmpty
        headline
      />

      <main className="poster-wrap poster-body">
        {current ? (
          <section className="poster-section is-plain" aria-label={SHELF_LABEL[current]}>
            {shelves[current].items.length ? <PosterBar total={shelves[current].total} sorts={sorts} /> : null}
            {shelves[current].items.length ? (
              <ShelfGrid
                ns="poster"
                remarks
                kind={current}
                items={shelves[current].items}
                showOwner
                sorts={sorts}
                shuffle
              />
            ) : (
              <p className="poster-empty">Nothing here yet.</p>
            )}
            {shelves[current].total > shelves[current].items.length ? (
              <p className="poster-note">
                Showing the newest {shelves[current].items.length} of {shelves[current].total}.
              </p>
            ) : null}
          </section>
        ) : nothing ? (
          <p className="poster-empty">
            <strong>Nothing on the shelf yet.</strong> Be the first to add something.
          </p>
        ) : (
          <>
            {SHELF_KINDS.filter(kind => counts[kind] > 0).map((kind, index) => (
              <PosterSection
                key={kind}
                base="/"
                kind={kind}
                items={shelves[kind].items}
                total={shelves[kind].total}
                sorts={sorts}
                lead={index === 0}
                showOwner
              />
            ))}
          </>
        )}
      </main>
    </PosterShell>
  )
}
