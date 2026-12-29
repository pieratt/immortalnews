import 'server-only'
import { unstable_cache } from 'next/cache'
import { after } from 'next/server'
import { immortalRatio } from '@/lib/immortalMeasure'
import { IMMORTAL_PORTAL_REFS, type ImmortalItem, type ImmortalPortalId } from '@/lib/immortalShared'
import { oldeYoutubePoster, oldeYoutubeVideoId } from '@/lib/oldeLinks'
import {
  immortalArtists,
  immortalCoverOf,
  immortalCovers,
  immortalPagePicture,
  immortalPortalItem,
  immortalPageTitle,
  immortalStillThere,
  immortalWall,
  immortalWreckOrder,
  immortalWrecks,
  type ImmortalArtist,
  type ImmortalCover,
  type ImmortalPortal,
  type ImmortalWreck,
} from '@/lib/immortalPortals'

/**
 * What is on Ben's other sites, fetched and kept for a while. A site
 * that does not answer is an empty list, which is not kept, so it is
 * asked again by the next reader; the page goes out without it.
 */

const HOUR = 60 * 60

async function text(url: string, wait = 8000) {
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(wait) })
  if (!res.ok) throw new Error(`${url} ${res.status}`)
  return res.text()
}

const orNone = async <T,>(read: () => Promise<T[]>): Promise<T[]> => {
  try {
    return await read()
  } catch {
    return []
  }
}

/** As many covers as the archive's feed has. */
const COVERS = 100

const cover = unstable_cache(async (day: string) => {
  const found = immortalCoverOf(immortalCovers(await text('https://bookcoverarchive.com/feed.xml'), COVERS), day)
  if (!found) throw new Error('no covers')
  // The covers are kept very large; this is one of the smaller copies the archive makes for its own pages.
  return { ...found, image: `https://bookcoverarchive.com/_next/image?url=${encodeURIComponent(found.image)}&w=1080&q=70` }
}, ['immortal-bca-2'], { revalidate: 48 * HOUR })

/** The day's cover out of Book Cover Archive, the same all day. */
export const immortalCoverToday = async (day: string): Promise<ImmortalCover | null> => (await orNone(async () => [await cover(day)]))[0] ?? null

const artists = unstable_cache(async () => {
  const [page, data] = await Promise.all([text('https://graphicsfromearth.com/'), text('https://graphicsfromearth.com/data.json')])
  // Its page says where its pictures are kept.
  const base = page.match(/GFE_STATIC\s*=\s*\{\s*"img"\s*:\s*"(https:\/\/[^"]+)"/)?.[1]
  const found = base ? immortalArtists(JSON.parse(data), base) : []
  if (!found.length) throw new Error('no artists')
  return found
}, ['immortal-gfe-1'], { revalidate: HOUR })

/** The artists in Graphics from Earth, the newest first. */
export const immortalEarth = (): Promise<ImmortalArtist[]> => orNone(artists)

export type ImmortalFoundWreck = ImmortalWreck & { title: string; image: string | null }

/** Whether a picture is there and may be shown on another site's page. */
async function hangs(image: string | null) {
  if (!image) return null
  try {
    const res = await fetch(image, { cache: 'no-store', signal: AbortSignal.timeout(4000) })
    await res.body?.cancel().catch(() => undefined)
    const size = Number(res.headers.get('content-length') ?? Infinity)
    const kept = /same-/.test(res.headers.get('cross-origin-resource-policy') ?? '')
    return res.ok && /^image\//.test(res.headers.get('content-type') ?? '') && size > 4000 && !kept ? image : null
  } catch {
    return null
  }
}

/** Go and see whether a link still leads there, reading no more of it than its head. */
async function visit(wreck: ImmortalWreck): Promise<ImmortalFoundWreck | null> {
  try {
    if (oldeYoutubeVideoId(wreck.href)) {
      // A film that has been taken down still has a page there. This says whether it plays, and what it is called.
      const film = JSON.parse(await text(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(wreck.href)}`, 4000)) as { title?: unknown }
      return { ...wreck, title: typeof film.title === 'string' ? film.title : '', image: await hangs(oldeYoutubePoster(wreck.href)) }
    }
    const res = await fetch(wreck.href, { cache: 'no-store', signal: AbortSignal.timeout(4000), headers: { Accept: 'text/html,*/*' } })
    let html = ''
    const reader = res.body?.getReader()
    const decoder = new TextDecoder()
    while (reader && html.length < 200_000 && !/<\/head>|<body/i.test(html)) {
      const { done, value } = await reader.read()
      if (done) break
      html += decoder.decode(value, { stream: true })
    }
    await reader?.cancel().catch(() => undefined)
    const title = immortalPageTitle(html)
    if (!immortalStillThere(wreck.href, res.url || wreck.href, res.ok, title)) return null
    return { ...wreck, title, image: await hangs(immortalPagePicture(html, res.url || wreck.href)) }
  } catch {
    return null
  }
}

const WRECKS = 3
/** How many links are tried at once, and how many times. */
const TRIED = 12
const TRIES = 2

const wrecks = unstable_cache(async (day: string) => {
  const order = immortalWreckOrder(immortalWrecks(await text('https://www.daywreckers.com/')), day)
  if (!order.length) throw new Error('no links')
  const found: ImmortalFoundWreck[] = []
  const pictured = () => found.filter(wreck => wreck.image)
  for (let turn = 0; turn < TRIES && pictured().length < WRECKS; turn++) {
    const seen = await Promise.all(order.slice(turn * TRIED, (turn + 1) * TRIED).map(visit))
    found.push(...seen.filter((wreck): wreck is ImmortalFoundWreck => wreck !== null))
  }
  // Those with a picture to show first, so the column is not three lines of type.
  return [...pictured(), ...found.filter(wreck => !wreck.image)].slice(0, WRECKS)
}, ['immortal-daywreckers-3'], { revalidate: 48 * HOUR })

/** The day's three links out of Daywreckers: drawn afresh each day, the same for everyone all day, and each one looked at first. */
export const immortalWreckedToday = (day: string): Promise<ImmortalFoundWreck[]> => orNone(() => wrecks(day))

/** What one of the sites shows on a day; null where it cannot be read, or has nothing. */
async function shown(id: ImmortalPortalId, day: string, chosen: string | null): Promise<ImmortalPortal | null> {
  if (id === 'bca') {
    const cover = await immortalCoverToday(day)
    return cover && { id, ...cover, ratio: await immortalRatio(cover.image) }
  }
  if (id === 'gfe') {
    const hung = (await immortalEarth()).filter(each => each.pictures.length > 0)
    const artist = hung.find(each => each.id === chosen) ?? hung[0]
    const wall = artist && immortalWall(artist.pictures)
    return wall ? { id, name: artist.name, about: artist.about, count: artist.count, href: artist.href, wall, latest: artist === hung[0] } : null
  }
  const links = await immortalWreckedToday(day)
  return links.length ? { id, links } : null
}

/**
 * The other sites as things for a day's page, less any an editor has
 * taken off. They are kept once read, so this is quick; the first time,
 * the page waits so long for each and no longer, and goes out without
 * the one that was slow, which is there for the next reader.
 */
export async function immortalPortalItems(
  day: string,
  edits: { off: { portals: string[] }; artist: string | null },
  patience = 3000,
): Promise<ImmortalItem[]> {
  const items = await Promise.all(IMMORTAL_PORTAL_REFS.filter(id => !edits.off.portals.includes(id)).map(async id => {
    const reading = shown(id, day, edits.artist).catch(() => null)
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<'late'>(resolve => { timer = setTimeout(() => resolve('late'), patience) })
    const portal = await Promise.race([reading, late])
    clearTimeout(timer)
    if (portal === 'late') {
      // Let it finish after the page has gone.
      after(() => reading)
      return null
    }
    return portal && immortalPortalItem(portal)
  }))
  return items.filter((item): item is ImmortalItem => item !== null)
}
