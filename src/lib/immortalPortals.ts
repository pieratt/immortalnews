/**
 * Reading Ben's other sites, so IMMORTAL can show what is new on them:
 * the feed of Book Cover Archive, the published archive of Graphics
 * from Earth, and the long page of links that is Daywreckers. Here is
 * only the reading; the fetching is in `immortalSyndicate.ts`.
 */
import { IMMORTAL_LAUNCH, immortalRank, type ImmortalItem } from './immortalShared'

const web = (value: unknown): value is string => typeof value === 'string' && /^https?:\/\//i.test(value)

function plain(text: string) {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }
  return text
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, name: string) => {
      if (named[name.toLowerCase()]) return named[name.toLowerCase()]
      const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : name[0] === '#' ? Number(name.slice(1)) : NaN
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
    })
    .replace(/\s+/g, ' ').trim()
}

/* Book Cover Archive. */

export type ImmortalCover = { title: string; href: string; image: string }

/** The covers in the archive's feed, in its order: the latest added first. */
export function immortalCovers(feed: string, many: number): ImmortalCover[] {
  const covers: ImmortalCover[] = []
  for (const [, item] of feed.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const read = (tag: string) => item.match(new RegExp(`<${tag}[^>]*>\\s*(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?\\s*</${tag}>`))?.[1] ?? ''
    const image = read('description').match(/<img[^>]*\ssrc="([^"]+)"/)?.[1]
    const href = plain(read('link'))
    if (!web(image) || !web(href)) continue
    covers.push({ title: plain(read('title')), href, image: plain(image) })
    if (covers.length === many) break
  }
  return covers
}

/**
 * The cover for a day: one of those in the feed, a different one each
 * day until all have been, in an order that has nothing to do with when
 * they were added or whose they are.
 */
export function immortalCoverOf(covers: ImmortalCover[], day: string): ImmortalCover | null {
  if (!covers.length) return null
  const nth = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${IMMORTAL_LAUNCH}T12:00:00Z`)) / 86_400_000)
  const order = covers.map(cover => ({ cover, at: immortalRank(cover.href) })).sort((a, b) => a.at - b.at)
  return order[((nth % order.length) + order.length) % order.length].cover
}

/* Graphics from Earth. */

export type ImmortalArtist = {
  id: string
  name: string
  about: string
  /** How many pictures of theirs the archive has. */
  count: number
  href: string
  /** Theirs that the archive features, in its order; each with its width over its height. */
  pictures: { src: string; ratio: number }[]
}

/** The most of an artist's pictures worth carrying: enough to fill the rows whatever their shapes. */
const PICTURES_MOST = 14

/**
 * The archive's artists, the newest first, with the pictures it
 * features of each (or the first ones, where it features none). `base`
 * is where its pictures are kept; the small copies are what is wanted.
 */
export function immortalArtists(data: unknown, base: string): ImmortalArtist[] {
  const sources = (data as { sources?: unknown } | null)?.sources
  if (!Array.isArray(sources)) return []
  type Picture = { id?: unknown; file?: unknown; w?: unknown; h?: unknown; kind?: unknown }
  return (sources as Record<string, unknown>[])
    .filter(source => source && typeof source.id === 'string' && typeof source.name === 'string' && Array.isArray(source.images))
    .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))
    .map(source => {
      const images = (source.images as Picture[]).filter(image => (
        typeof image?.file === 'string' && Number(image.w) > 0 && Number(image.h) > 0 && image.kind !== 'screenshot'
      ))
      const by = new Map(images.map(image => [String(image.id), image]))
      const pick = (ids: unknown) => (Array.isArray(ids) ? ids.map(id => by.get(String(id))).filter((image): image is Picture => Boolean(image)) : [])
      const featured = pick(source.featured)
      const ordered = featured.length ? featured : pick(source.order)
      const research = source.research as { result?: { points?: { oneLine?: unknown } } } | null | undefined
      const line = research?.result?.points?.oneLine
      return {
        id: source.id as string,
        name: source.name as string,
        about: typeof line === 'string' ? line : '',
        count: images.length,
        href: `https://graphicsfromearth.com/#s=${encodeURIComponent(source.id as string)}`,
        pictures: (ordered.length ? ordered : images).slice(0, PICTURES_MOST).map(image => {
          const file = String(image.file)
          const small = /\.gif$/i.test(file) ? file : `${file.replace(/\.\w+$/, '')}.webp`
          return { src: `${base}/${source.id}/t/${small}`, ratio: Math.round(Number(image.w) / Number(image.h) * 1000) / 1000 }
        }),
      }
    })
}

export type ImmortalWallPicture = ImmortalArtist['pictures'][number]

export type ImmortalWall = { first: ImmortalWallPicture; rows: { row: ImmortalWallPicture[]; ratio: number }[] }

/**
 * An artist's pictures hung as one block, as wide as a column: the
 * first, large, and under it two rows, each filled until it is wide
 * enough. A row's number is its width over its height.
 */
export function immortalWall(pictures: ImmortalWallPicture[], enough = 1.7): ImmortalWall | null {
  const [first, ...rest] = pictures
  if (!first) return null
  const rows: ImmortalWall['rows'] = []
  for (let nth = 0; nth < 2 && rest.length; nth++) {
    const row: ImmortalWallPicture[] = []
    let ratio = 0
    while (rest.length && ratio < enough) {
      const next = rest.shift()!
      row.push(next)
      ratio += next.ratio
    }
    // A row with little in it would stand taller than the large one.
    if (ratio >= enough * 0.6) rows.push({ row, ratio })
  }
  return { first, rows }
}

/* Daywreckers. */

export type ImmortalWreck = {
  href: string
  /** The day it was put there, as the page has it: `5/10/24`. */
  day: string
}

/** Every link on the page, once, with the date it stands under. The credits at its foot are not links it recommends. */
export function immortalWrecks(page: string): ImmortalWreck[] {
  const body = page.replace(/<!--[\s\S]*?-->/g, '').split(/Submissions:/i)[0]
  const wrecks = new Map<string, ImmortalWreck>()
  let day = ''
  for (const [, date, href] of body.matchAll(/(?:>|^)\s*(\d{1,2}\/\d{1,2}\/\d{2,4})\s*(?:<|$)|<a\s[^>]*href="([^"]+)"/gm)) {
    if (date) day = date
    const link = href ? plain(href) : ''
    if (web(link) && !wrecks.has(link)) wrecks.set(link, { href: link, day })
  }
  return [...wrecks.values()]
}

/** The links in an order drawn afresh for each day, and the same all that day. */
export function immortalWreckOrder(wrecks: ImmortalWreck[], day: string): ImmortalWreck[] {
  return wrecks.map(wreck => ({ wreck, at: immortalRank(`${day} ${wreck.href}`) })).sort((a, b) => a.at - b.at).map(({ wreck }) => wreck)
}

/**
 * Whether a link still leads where it did, from what came back: a page
 * that answers, at the same site, that is not up for sale. Some of these
 * are ten years old and somebody else has the name now.
 */
export function immortalStillThere(asked: string, landed: string, ok: boolean, title: string) {
  if (!ok || /domain (?:name )?(?:is |may be )?for sale|buy this domain|domain parking|parked (?:domain|free)|hugedomains|sedo\b|account suspended|page not found|\b404\b/i.test(title)) return false
  const site = (address: string) => {
    try {
      const host = new URL(address).hostname.toLowerCase().split('.').slice(-2).join('.')
      return host === 'twitter.com' ? 'x.com' : host
    } catch {
      return ''
    }
  }
  return site(asked) !== '' && site(asked) === site(landed)
}

/** A page's own title. */
export function immortalPageTitle(html: string) {
  return plain(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').slice(0, 140)
}

/** The picture a page puts forward for itself where it is linked to (`og:image`), if it can be shown on a secure page. */
export function immortalPagePicture(html: string, url: string): string | null {
  for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) {
    if (!/(?:property|name)\s*=\s*["']?(?:og:image(?::secure_url|:url)?|twitter:image(?::src)?)["'\s/>]/i.test(tag)) continue
    const said = tag.match(/content\s*=\s*(?:"([^"]+)"|'([^']+)')/i)
    if (!said) continue
    try {
      const picture = new URL(plain(said[1] ?? said[2]), url)
      if (picture.protocol === 'https:') return picture.href
    } catch {
      // Not an address: the next one may be.
    }
  }
  return null
}

/* In the day's columns. */

/** What each of the sites shows on a day. */
export type ImmortalPortal =
  | { id: 'bca'; title: string; href: string; image: string; /** Height over width. */ ratio: number | null }
  | { id: 'gfe'; name: string; about: string; count: number; href: string; wall: ImmortalWall; /** Whether it is the newest there; otherwise an editor chose it. */ latest: boolean }
  | { id: 'daywreckers'; links: { href: string; title: string; day: string; image: string | null }[] }

/** One of them as a thing on the page. */
export function immortalPortalItem(portal: ImmortalPortal): ImmortalItem {
  return {
    ref: portal.id, key: portal.id, type: 'portal', portal,
    text: '', by: '', work: '', handle: null, avatar: null, href: null, image: null, ratio: null, clip: null, youtube: null,
  }
}
