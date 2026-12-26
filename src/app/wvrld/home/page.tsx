import type { CSSProperties } from 'react'
import Link from 'next/link'
import { oldeParseFilterList, oldeProfilePath } from '@/lib/oldeTechShared'
import { loadShelves, shelfCounts, shelfPeople } from '@/lib/shelf'
import { loadShelfLook, loadShelfViewer } from '@/lib/shelfViewer'
import {
  SHELF_KINDS,
  SHELF_LABEL,
  isShelfKind,
  type ShelfKind,
} from '@/lib/shelfShared'
import ShelfShell from '../shelf/ShelfShell'
import ShelfTabs from '../shelf/ShelfTabs'
import ShelfSection from '../shelf/ShelfSection'
import ShelfGrid from '../shelf/ShelfGrid'
import PosterHome from '../poster/PosterHome'
import LegacyHome from './LegacyHome'
import { ShelvesHome } from '../shelves/ShelvesPages'

export const dynamic = 'force-dynamic'

type HomeSearch = {
  tab?: string
  kind?: string
  src?: string
  member?: string
  era?: string
  sort?: string
  view?: string
  /** Draw this page in one look, whatever the visitor's saved choice. */
  look?: string
}

const KIND_LINE: Record<ShelfKind, string> = {
  music: 'The albums, songs, and playlists people keep coming back to.',
  amazon: 'The books that stayed with people.',
  video: 'The videos people send to everyone.',
}

/**
 * The front page: everyone's favorite music, books, and videos, then
 * the people whose shelves they came from.
 * `/` shows all three shelves. `/spotify`, `/amazon`, and `/youtube`
 * show one in full.
 *
 * `/` and its folders are the folder mosaic (`./LegacyHome`). The
 * shelves (`../shelves`) and the looks in `@/lib/shelfLook` are drawn
 * only when asked for by name (`?look=`). Tiles is the markup below;
 * Poster lives in `../poster`.
 */
export default async function ShelfHomePage({
  searchParams,
}: {
  searchParams: Promise<HomeSearch>
}) {
  const params = await searchParams
  const kinds = oldeParseFilterList(params.kind)
  // The front page is the folder mosaic again: a row of folders over
  // the big mixed grid. The shelf pages are only drawn when a look is
  // asked for by name (`?look=shelves`, `?look=tiles`, `?look=poster`).
  if (!params.look) return <LegacyHome searchParams={searchParams} />

  const current = isShelfKind(kinds[0]) ? kinds[0] : null
  // `?look=shelves` is the grid page: its head in the top left,
  // everything under it in a grid or on shelves.
  if (!current && params.look === 'shelves') return <ShelvesHome grid />
  const { viewer, actor, banner } = await loadShelfViewer()
  const shelves = await loadShelves({ scope: 'home', actor })
  const counts = shelfCounts(shelves)
  const people = shelfPeople(shelves)
  const nothing = SHELF_KINDS.every(kind => counts[kind] === 0)
  const line = current
    ? KIND_LINE[current]
    : 'Music, books, and videos, picked by the people who love them.'

  if ((await loadShelfLook(params.look)) === 'poster') {
    return (
      <PosterHome
        viewer={viewer}
        banner={banner}
        current={current}
        shelves={shelves}
        counts={counts}
      />
    )
  }

  return (
    <ShelfShell viewer={viewer} viewerBanner={banner} kind={current}>
      <header className="shelf-wrap shelf-head">
        <h1 className="shelf-lede">
          {current ? `${SHELF_LABEL[current]}.` : 'Favorite things from interesting people.'}{' '}
          <span className="shelf-lede-rest">{line}</span>
        </h1>
      </header>

      <ShelfTabs
        base="/"
        current={current}
        counts={counts}
        allLabel="Everything"
        showEmpty
        viewer={viewer}
      />

      <main className="shelf-wrap shelf-body">
        {current ? (
          <section className="shelf-section" aria-label={SHELF_LABEL[current]}>
            {shelves[current].items.length ? (
              <ShelfGrid kind={current} items={shelves[current].items} showOwner />
            ) : (
              <p className="shelf-empty">Nothing here yet.</p>
            )}
            {shelves[current].total > shelves[current].items.length ? (
              <p className="shelf-note">
                Showing the newest {shelves[current].items.length} of {shelves[current].total}.
              </p>
            ) : null}
          </section>
        ) : nothing ? (
          <p className="shelf-empty">
            <strong>Nothing on the shelf yet.</strong> Be the first to add something.
          </p>
        ) : (
          <>
            {SHELF_KINDS.filter(kind => counts[kind] > 0).map(kind => (
              <ShelfSection
                key={kind}
                base="/"
                kind={kind}
                items={shelves[kind].items}
                total={shelves[kind].total}
                showOwner
              />
            ))}
            {people.length ? (
              <section className="shelf-section is-titled" aria-label="People">
                <header className="shelf-section-head">
                  <h2 className="shelf-title">
                    People
                    <sup className="shelf-count">{people.length}</sup>
                  </h2>
                </header>
                <ul className="shelf-people">
                  {people.map(person => (
                    <li key={person.handle}>
                      <Link href={oldeProfilePath(person.handle)} className="shelf-person">
                        <span className="shelf-person-face" style={person.crop as CSSProperties}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img className="shelf-face-img" src={person.avatar} alt="" />
                        </span>
                        <span className="shelf-person-name">{person.name}</span>
                      </Link>{' '}
                      <span className="shelf-person-count">
                        {person.count} {person.count === 1 ? 'favorite' : 'favorites'}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        )}
      </main>
    </ShelfShell>
  )
}
