import {
  oldeTweetId,
  oldeTweetPhotoUrls,
  oldeTweetVideoPosterUrls,
} from '@/lib/oldeLinks'
import { getTwitterUsername } from '@/lib/utils'

/** The token X's own embed widget derives from the status id. */
function tweetSyndicationToken(id: string): string {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '')
}

async function fetchJson(url: string, timeout = 8000): Promise<unknown | null> {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Wvrld/1.0 (tweet extract)', Accept: 'application/json' },
      signal: AbortSignal.timeout(timeout),
    })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  }
}

/** Every still on a tweet gallery. Syndication first, FxTwitter if that is thin. */
export async function fetchOldeTweetPhotos(url: string): Promise<string[]> {
  const id = oldeTweetId(url)
  if (!id) return []
  const syn = await fetchJson(
    `https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${tweetSyndicationToken(id)}`,
  )
  const fromSyn = oldeTweetPhotoUrls(syn)
  if (fromSyn.length) return fromSyn
  const handle = getTwitterUsername(url) || 'i'
  const fx = await fetchJson(
    `https://api.fxtwitter.com/${encodeURIComponent(handle)}/status/${id}`,
  )
  return oldeTweetPhotoUrls(fx)
}

/** The author's picture on a tweet. Syndication first, FxTwitter if that is thin. */
export async function fetchOldeTweetFace(url: string): Promise<string | null> {
  const id = oldeTweetId(url)
  if (!id) return null
  const larger = (face: unknown) => (
    typeof face === 'string' && /^https:\/\//.test(face) ? face.replace(/_normal(\.\w+)$/, '_200x200$1') : null
  )
  const syn = await fetchJson(
    `https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${tweetSyndicationToken(id)}`,
  ) as { user?: { profile_image_url_https?: unknown } } | null
  const fromSyn = larger(syn?.user?.profile_image_url_https)
  if (fromSyn) return fromSyn
  const handle = getTwitterUsername(url) || 'i'
  const fx = await fetchJson(
    `https://api.fxtwitter.com/${encodeURIComponent(handle)}/status/${id}`,
  ) as { tweet?: { author?: { avatar_url?: unknown } } } | null
  return larger(fx?.tweet?.author?.avatar_url)
}

/** Cover still for a native X clip. Syndication first, FxTwitter if that is thin. */
export async function fetchOldeTweetPoster(url: string): Promise<string | null> {
  const id = oldeTweetId(url)
  if (!id) return null
  const syn = await fetchJson(
    `https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${tweetSyndicationToken(id)}`,
  )
  const fromSyn = oldeTweetVideoPosterUrls(syn)[0]
  if (fromSyn) return fromSyn
  const handle = getTwitterUsername(url) || 'i'
  const fx = await fetchJson(
    `https://api.fxtwitter.com/${encodeURIComponent(handle)}/status/${id}`,
  )
  return oldeTweetVideoPosterUrls(fx)[0] || null
}
