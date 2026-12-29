/**
 * When a thing was first put up, wherever that was, which is another
 * matter from when it was saved here. A day's page opens a column with
 * what was made on that very day (`immortalTodayed`), so it has to know.
 *
 * X and Instagram number their posts by the moment they are made, and
 * the number is in the address: no one has to be asked. A film or an
 * article says so on its own page, which `immortalDated.ts` reads.
 */
import { oldeInstagramShortcode, oldeTweetId } from './oldeLinks'

/** Where each site's count of milliseconds begins, and how far up the number the count stands. */
const X = { from: 1288834974657, bits: BigInt(22) }
const INSTAGRAM = { from: 1314220021721, bits: BigInt(23) }
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

const moment = (id: bigint, { from, bits }: typeof X) => {
  const at = new Date(Number(id >> bits) + from)
  return Number.isNaN(at.getTime()) || at.getTime() > Date.now() + 86_400_000 ? null : at.toISOString()
}

/** When a post on X or Instagram was made, read off its address. Null for anything else, and for one from before they counted so. */
export function immortalMadeAt(url: string | null | undefined): string | null {
  if (!url) return null
  const tweet = oldeTweetId(url)
  // Before November 2010 X numbered posts one after another.
  if (tweet) return tweet.length >= 15 && tweet.length <= 20 ? moment(BigInt(tweet), X) : null
  // A code is eleven letters; one to a private post has more after them.
  const code = oldeInstagramShortcode(url)?.code
  if (!code || code.length < 11) return null
  const id = Array.from(code.slice(0, 11)).reduce((sum, letter) => sum * BigInt(64) + BigInt(LETTERS.indexOf(letter)), BigInt(0))
  return moment(id, INSTAGRAM)
}

/**
 * When a page says what is on it was published: a moment, or only a
 * day (`2026-12-28`). Null where it does not say.
 */
export function immortalPageMade(html: string): string | null {
  const found = html.match(/<meta[^>]+(?:article:published_time|itemprop="(?:datePublished|uploadDate)"|music:release_date)[^>]*>/i)?.[0].match(/content=["']([^"']+)["']/i)?.[1]
    ?? html.match(/"(?:datePublished|uploadDate)"\s*:\s*"([^"]+)"/)?.[1]
  const said = found?.trim() ?? ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(said)) return said
  // A time with no zone could be a day out either way, so only its day is kept.
  if (/^\d{4}-\d{2}-\d{2}[T ][\d:.]+$/.test(said)) return said.slice(0, 10)
  const at = new Date(said)
  return !/^\d{4}-\d{2}-\d{2}T/.test(said) || Number.isNaN(at.getTime()) ? null : at.toISOString()
}
