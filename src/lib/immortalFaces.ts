import 'server-only'
import { unstable_cache } from 'next/cache'
import { immortalInstagramPage, immortalOpening, type ImmortalSaid } from '@/lib/immortalBylines'
import { IMMORTAL_SAID } from '@/lib/immortalSaid'
import type { ImmortalItem } from '@/lib/immortalShared'
import { oldeInstagramShortcode, oldeTweetId } from '@/lib/oldeLinks'
import { fetchOldeTweetFace } from '@/lib/oldeTweetMedia'

/**
 * Whatever a post was filed without: the face of someone on X, or the
 * name and words on an Instagram post. Asked for once, when the post is
 * first on a page, and kept. A site that does not answer is left alone
 * for ten minutes, and the page goes out without.
 */

const WEEK = 7 * 24 * 60 * 60
const quiet = new Map<string, number>()

async function asked<T>(key: string, read: () => Promise<T>): Promise<T | null> {
  if ((quiet.get(key) ?? 0) > Date.now()) return null
  try {
    return await read()
  } catch {
    quiet.set(key, Date.now() + 10 * 60 * 1000)
    return null
  }
}

const face = (url: string, id: string) => asked(`x${id}`, unstable_cache(async () => {
  const found = await fetchOldeTweetFace(url)
  if (!found) throw new Error('no face')
  return found
}, ['immortal-face-1', id], { revalidate: WEEK }))

const said = (code: string) => asked(`i${code}`, unstable_cache(async (): Promise<ImmortalSaid> => {
  const res = await fetch(`https://www.instagram.com/p/${code}/`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
    // What a browser opening the page sends; without them it answers with a page that says nothing.
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'en-US,en;q=0.9',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-User': '?1',
      'Upgrade-Insecure-Requests': '1',
    },
  })
  const found = res.ok ? immortalInstagramPage(await res.text()) : null
  if (!found) throw new Error('no words')
  return { ...found, text: immortalOpening(found.text) }
}, ['immortal-said-1', code], { revalidate: WEEK }))

/** Fill in, on the items themselves, what is missing of who posted them and what they wrote. */
export async function immortalSigned(items: ImmortalItem[]) {
  await Promise.all(items.map(async item => {
    if (!item.href || item.type === 'link') return
    const tweet = oldeTweetId(item.href)
    if (tweet && item.handle && !item.avatar) {
      item.avatar = await face(item.href, tweet)
      return
    }
    const code = oldeInstagramShortcode(item.href)?.code
    if (!code || IMMORTAL_SAID[code] || (item.handle && item.text)) return
    const found = await said(code)
    if (!found) return
    Object.assign(item, { handle: found.handle, by: found.name || found.handle, text: item.text || found.text })
  }))
}
