import type { ShelfArt, ShelfList } from '@/lib/shelf'
import { oldeFaviconSrc } from '@/lib/oldeLinks'
import { prisma } from '@/lib/prisma'
import { SHELF_LABEL, SHELF_OPEN, type ShelfKind, type ShelfViewer } from '@/lib/shelfShared'
import { arrangeShelves, feedShelves, waitingShelves, type ShelvesFeedRow, type ShelvesRowOf, type ShelvesSaved } from '@/lib/shelvesOrder'
import PosterMenu from '../poster/PosterMenu'
import ShelfAdd from '../shelf/ShelfAdd'
import ShelvesWall, { type ShelvesLayout, type ShelvesMasthead, type ShelvesPiece, type ShelvesRow, type ShelvesThing } from './ShelvesWall'
import './shelves.css'

/**
 * A page of the site (`/`, or a member's `/pieratt`): one small line of text, then shelves.
 * Music, books, and videos stand together with nothing between them:
 * newest first, or on the shelves their member arranged and titled.
 * What is on a shelf is the same at every screen width.
 *
 * The site's corner menu comes with it (the checker, top right): Add,
 * Log in, Settings, Profile, About, and the way home.
 */
export default async function Shelves({
  name,
  kinds,
  shelves,
  saved,
  art,
  feed = null,
  masthead = null,
  layout,
  arrange,
  viewer,
  viewerId,
  banner,
}: {
  /** Whose shelves these are. Null is everyone's. */
  name: string | null
  kinds: readonly ShelfKind[]
  shelves: Record<ShelfKind, ShelfList>
  /** The member's saved shelves, if they have arranged any. */
  saved: ShelvesSaved
  /** The pictures this member hung as art. */
  art: ShelfArt[]
  /**
   * The front page: each member's saved shelves, by handle. The page is
   * then a feed of their shelves, the most recently updated first.
   */
  feed?: Record<string, ShelvesSaved> | null
  /** What is said in large type over the shelves: the site's name, or a member's bio, place, and site. */
  masthead?: ShelvesMasthead | null
  /** Whether this is the grid page, and where it and the shelves page live. */
  layout: ShelvesLayout
  /** The viewer is this member and may arrange the page. */
  arrange: boolean
  viewer: ShelfViewer
  /** The signed-in viewer's user id: whose saves the stars show. */
  viewerId: string | null
  /** Banner behind the Add window's poster line. */
  banner: string
}) {
  const items = kinds
    .flatMap(kind => shelves[kind].items)
    .filter(item => item.image || item.fallback)
  // A save is the site's own like on the member's post.
  const everyId = [...items.map(item => item.id), ...art.map(item => item.id)]
  const kept = new Set(viewerId && everyId.length ? (await prisma.quoteLike.findMany({
    where: { userId: viewerId, quoteId: { in: everyId } },
    select: { quoteId: true },
  })).map(like => like.quoteId) : [])
  const things: ShelvesThing[] = [...items.map(item => ({
      id: item.id,
      kind: item.kind,
      kindLabel: SHELF_LABEL[item.kind],
      openLabel: SHELF_OPEN[item.kind],
      title: item.title,
      creator: item.creator,
      href: item.href,
      image: item.image,
      fallback: item.fallback,
      last: item.last ?? null,
      rating: item.rating,
      at: item.at,
      owner: { handle: item.owner.handle, name: item.owner.name, avatar: item.owner.avatar, crop: item.owner.crop },
      said: Boolean(item.said),
      saved: kept.has(item.id),
    })), ...art.map(item => ({
      id: item.id,
      kind: 'art' as const,
      kindLabel: 'Art',
      openLabel: item.creator ? `Open on ${item.creator}` : 'Open the picture',
      title: item.title,
      creator: item.creator,
      href: item.href,
      image: item.image,
      fallback: null,
      rating: item.rating,
      at: item.at,
      owner: { handle: item.owner.handle, name: item.owner.name, avatar: item.owner.avatar, crop: item.owner.crop },
      // Art has no one platform: its mark is the site it came from.
      icon: oldeFaviconSrc(item.href, 64),
      saved: kept.has(item.id),
    }))].sort((a, b) => b.at - a.at || b.id - a.id)
  // A thing copied onto more than one shelf needs a key for each place it stands.
  const met = new Map<number, number>()
  const keyOf = (id: number) => {
    const nth = (met.get(id) ?? 0) + 1
    met.set(id, nth)
    return nth === 1 ? `thing-${id}` : `thing-${id}~${nth}`
  }
  const none: ShelvesSaved = { rows: null, binned: [], art: [], legacy: [] }
  const laid: (ShelvesRowOf<ShelvesThing> & Partial<ShelvesFeedRow<ShelvesThing>>)[] = feed
    ? feedShelves([...new Set(things.map(thing => thing.owner.handle))].map(owner => ({
        owner,
        things: things.filter(thing => thing.owner.handle === owner),
        saved: feed[owner] ?? none,
      })))
    : arrangeShelves(things, saved, arrange)
  const rows: ShelvesRow[] = laid.map((row, at) => {
    const fresh = new Set(row.fresh ?? [])
    const owner = row.owner
      ? row.pieces.find((piece): piece is ShelvesThing => typeof piece !== 'string')?.owner
      : null
    return {
      key: `row-${at}`,
      title: row.title,
      // On the front page a shelf is signed by its member.
      ...(owner ? { href: `/${owner.handle}`, by: owner.handle, added: fresh.size } : {}),
      // Shelves hold things and nothing else: a space saved on one in the past is left out.
      pieces: row.pieces.flatMap((piece, index): ShelvesPiece[] => (
        typeof piece === 'string'
          ? []
          : [{
              key: keyOf(piece.id),
              type: 'thing',
              thing: piece,
              ...(row.looks?.[index] ? { look: row.looks[index]! } : {}),
              ...(fresh.has(piece.id) ? { fresh: true } : {}),
            }]
      )),
    }
  })
  return (
    <>
      <ShelvesWall
        name={name}
        rows={rows}
        masthead={masthead}
        layout={layout}
        viewerHandle={viewer?.handle ?? null}
        waiting={arrange ? waitingShelves(things, saved) : []}
        canArrange={arrange}
        binned={saved.binned}
        signedIn={Boolean(viewer)}
      />
      <PosterMenu
        viewer={viewer}
        kind={null}
        here={arrange ? 'mine' : name ? 'other' : 'everyone'}
      />
      <ShelfAdd
        signedIn={Boolean(viewer)}
        viewerHandle={viewer?.handle ?? null}
        viewerName={viewer?.name ?? null}
        viewerBanner={banner}
        kind={null}
      />
    </>
  )
}
