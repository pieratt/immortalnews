import 'server-only'
import { unstable_cache } from 'next/cache'
import { readPage } from '@/lib/forumUnfurl'
import { immortalMadeAt, immortalPageMade } from '@/lib/immortalMade'
import { oldeTweetId, oldeInstagramShortcode, oldeYoutubeVideoId } from '@/lib/oldeLinks'

/**
 * When what a link points at was published, asked of the page itself
 * where its address does not say: a film on YouTube, an article. An
 * answer is kept for a month and the want of one for an hour.
 */

const HOUR = 60 * 60

async function pageOf(url: string) {
  const film = oldeYoutubeVideoId(url)
  if (!film) return (await readPage(url))?.html ?? ''
  const res = await fetch(`https://www.youtube.com/watch?v=${film}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    },
  })
  return res.ok ? res.text() : ''
}

const looked = unstable_cache(
  async (url: string) => {
    try {
      return immortalPageMade(await pageOf(url))
    } catch {
      return null
    }
  },
  ['immortal-made-look-1'],
  { revalidate: HOUR },
)

const kept = unstable_cache(
  async (url: string) => {
    const made = await looked(url)
    if (!made) throw new Error('no date')
    return made
  },
  ['immortal-made-1'],
  { revalidate: 30 * 24 * HOUR },
)

/** When what is at an address was made: a moment or a day, or null where nothing says. */
export async function immortalDated(url: string | null): Promise<string | null> {
  const told = immortalMadeAt(url)
  // Neither site's pages say more than their addresses do.
  if (told || !url || !/^https?:/i.test(url) || oldeTweetId(url) || oldeInstagramShortcode(url)) return told
  try {
    return await kept(url)
  } catch {
    return null
  }
}
