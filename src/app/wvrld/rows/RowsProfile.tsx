import type { CSSProperties } from 'react'
import type { ShelfList } from '@/lib/shelf'
import {
  shelfSortChoices,
  type ShelfCounts,
  type ShelfKind,
  type ShelfViewer,
} from '@/lib/shelfShared'
import ShelfAction from '../shelf/ShelfAction'
import RowsShell from './RowsShell'
import { RowsNav, RowsRow, RowsShelf } from './RowsParts'

/** A member's page on the Rows site. The page file loads; this draws. */
export default function RowsProfile({
  viewer,
  banner,
  current,
  shelves,
  counts,
  listed,
  name,
  handle,
  bio,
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
  name: string
  handle: string
  bio: string
  place: string
  site: { href: string; label: string } | null
  avatar: string
  crop: CSSProperties
  /** The viewer is this member. */
  owner: boolean
  /** The viewer may tidy anyone's shelf. */
  admin: boolean
}) {
  const tidy = owner || admin
  // Custom is the member's dragged order. Whoever may drag always has it.
  const sortsOf = (kind: ShelfKind) => shelfSortChoices(shelves[kind].items, { own: true, arrange: tidy })
  const rows = current ? [current] : listed.filter(kind => owner || counts[kind] > 0)
  const nothing = listed.every(kind => counts[kind] === 0)
  return (
    <RowsShell viewer={viewer} viewerBanner={banner} kind={current}>
      <RowsNav
        handle={handle}
        current={current}
        counts={counts}
        allLabel="Overview"
        kinds={listed}
        showEmpty={owner}
        viewer={viewer}
      />

      <RowsRow
        aria-label="Member"
        label={
          <>
            <h1 className="rows-name">{name}</h1>
            <p className="rows-tiny rows-mute">@{handle}</p>
          </>
        }
      >
        <div className="rows-member">
          <span className="rows-member-face" style={crop}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="rows-face-img" src={avatar} alt="" />
          </span>
          <div className="rows-member-text">
            {bio ? <p className="rows-member-bio">{bio}</p> : null}
            {place || site ? (
              <p className="rows-words rows-tiny rows-mute">
                {place ? <span>{place}</span> : null}
                {site ? (
                  <a className="rows-word" href={site.href} target="_blank" rel="noreferrer">
                    {site.label}
                  </a>
                ) : null}
              </p>
            ) : null}
            <p className="rows-words rows-tiny">
              {owner ? (
                <ShelfAction action="settings" className="rows-word">
                  {bio || place || site ? 'Edit profile' : 'Add a bio'}
                </ShelfAction>
              ) : null}
              <ShelfAction action="share" className="rows-word">Share</ShelfAction>
            </p>
          </div>
        </div>
      </RowsRow>

      <main className="rows-body">
        {nothing && !current ? (
          <RowsRow label={<p className="rows-name">Empty</p>}>
            {owner ? (
              <p className="rows-mute">
                Your shelf is empty. Add the music, books, and videos you love.{' '}
                <ShelfAction action="add" className="rows-word is-on">Add your first favorite</ShelfAction>
              </p>
            ) : (
              <p className="rows-mute">{name} hasn’t added anything yet.</p>
            )}
          </RowsRow>
        ) : (
          rows.map(kind => (
            <RowsShelf
              key={kind}
              handle={handle}
              kind={kind}
              items={shelves[kind].items}
              total={shelves[kind].total}
              sorts={sortsOf(kind)}
              full={kind === current}
              owner={owner}
              tidy={tidy}
            />
          ))
        )}
      </main>
    </RowsShell>
  )
}
