import type { CSSProperties } from 'react'
import type { ShelfList } from '@/lib/shelf'
import {
  SHELF_EMPTY,
  SHELF_LABEL,
  shelfSortChoices,
  type ShelfCounts,
  type ShelfKind,
  type ShelfViewer,
} from '@/lib/shelfShared'
import ShelfGrid from '../shelf/ShelfGrid'
import ShelfAction from '../shelf/ShelfAction'
import PosterShell from './PosterShell'
import { PosterBar, PosterHead, PosterSection } from './PosterParts'

/** A member's shelf in the Poster look. The page file loads; this draws. */
export default function PosterProfile({
  viewer,
  banner,
  current,
  shelves,
  counts,
  listed,
  base,
  name,
  place,
  site,
  avatar,
  crop,
  owner,
  admin,
}: {
  viewer: ShelfViewer
  banner: string
  current: ShelfKind | null
  shelves: Record<ShelfKind, ShelfList>
  counts: ShelfCounts
  /** The shelves this member shows, in order. */
  listed: ShelfKind[]
  base: string
  name: string
  place: string
  site: { href: string; label: string } | null
  avatar: string
  crop: CSSProperties
  /** The viewer is this member. */
  owner: boolean
  /** The viewer may tidy anyone's shelf. */
  admin: boolean
}) {
  // The profile's own address opens the first shelf with something on it:
  // Music, unless it is empty or turned off.
  const open = current ?? listed.find(kind => counts[kind] > 0) ?? null
  const tidy = owner || admin
  // Custom is the member's dragged order. Whoever may drag always has it.
  const sortsOf = (kind: ShelfKind) => shelfSortChoices(shelves[kind].items, { own: true, arrange: tidy })
  const sorts = open ? sortsOf(open) : []
  // Their other shelves follow, two rows each, so the page has somewhere to go.
  const rest = listed.filter(kind => kind !== open && shelves[kind].items.length > 0)
  return (
    <PosterShell
      viewer={viewer}
      viewerBanner={banner}
      kind={open}
      here={owner ? 'mine' : 'other'}
    >
      <PosterHead
        face={
          <span className="poster-face" style={crop}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="poster-face-img" src={avatar} alt="" />
          </span>
        }
        name={name}
        facts={
          <>
            {site ? (
              <a className="poster-id-fact" href={site.href} target="_blank" rel="noreferrer">
                {site.label}
              </a>
            ) : null}
            {place ? <span className="poster-id-fact">{place}</span> : null}
          </>
        }
        base={base}
        current={open}
        counts={counts}
        kinds={listed}
        showEmpty={owner}
      />

      <main className="poster-wrap poster-body">
        {open ? (
          <section className="poster-section is-plain" aria-label={SHELF_LABEL[open]}>
            {shelves[open].items.length ? <PosterBar total={shelves[open].total} sorts={sorts} /> : null}
            {shelves[open].items.length ? (
              <ShelfGrid
                ns="poster"
                remarks
                kind={open}
                items={shelves[open].items}
                manage={tidy}
                sorts={sorts}
                arrange={tidy}
                shuffle
              />
            ) : (
              <p className="poster-empty">
                {owner ? SHELF_EMPTY[open].owner : SHELF_EMPTY[open].visitor}
              </p>
            )}
            {shelves[open].total > shelves[open].items.length ? (
              <p className="poster-note">
                Showing the first {shelves[open].items.length} of {shelves[open].total}.
              </p>
            ) : null}
          </section>
        ) : owner ? (
          <p className="poster-empty">
            <strong>Your shelf is empty.</strong> Add the music, books, and videos you love.{' '}
            <ShelfAction action="add" className="poster-chip">
              Add your first favorite
            </ShelfAction>
          </p>
        ) : (
          <p className="poster-empty">{name} hasn’t added anything yet.</p>
        )}
        {open ? rest.map(kind => (
          <PosterSection
            key={kind}
            base={base}
            kind={kind}
            items={shelves[kind].items}
            total={shelves[kind].total}
            sorts={sortsOf(kind)}
          />
        )) : null}
      </main>
    </PosterShell>
  )
}
