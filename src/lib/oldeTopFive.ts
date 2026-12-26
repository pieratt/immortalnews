import {
  OLDE_DOCK_KIND_ORDER,
  isOldeAmazonUrl,
  isOldeChatUrl,
  isOldeImageUrl,
  isOldeInstagramUrl,
  isOldePageDesk,
  isOldePdfUrl,
  isOldeSpotifyUrl,
  isOldeTweetUrl,
  isOldeWikipediaUrl,
  isOldeYoutubeUrl,
  oldeAmazonBookHref,
  oldeAmazonCoverSrc,
  oldeAmazonLinkFace,
  oldeChatModelName,
  oldeChatWindowTitle,
  oldeFaviconSrc,
  oldeInstagramHandle,
  oldeLinkTitle,
  oldeQuoteOutboundUrl,
  oldeQuotePictures,
  oldeSpotifyDisplayTitle,
  oldeTumblrBlog,
  oldeTweetFaceStills,
  oldeTweetId,
  oldeWebsiteTitle,
  oldeWikipediaTitle,
  oldeXProfileHandle,
  oldeYoutubePoster,
  oldeYoutubePosterFallback,
  parseOldeLinks,
  type OldePageDesk,
} from '@/lib/oldeLinks'
import { oldeFolderHref } from '@/lib/oldeDeskSlugs'
import { isVvorldwideUrl, vvStationMeta, vvorldwideStationFromUrl } from '@/lib/vvorldwide'
import type { QuoteWithRefs } from '@/app/wvrld/QuoteCard'

/** Section names on the paper, in folder order. */
export const OLDE_TOP_FIVE_NAME: Record<OldePageDesk, string> = {
  tweets: 'X',
  instagram: 'Instagram',
  music: 'Music',
  video: 'YouTube',
  amazon: 'Books',
  xusers: 'Profiles',
  tumblr: 'Tumblr',
  chat: 'Chat',
  images: 'JPG',
  pdf: 'PDF',
  wikipedia: 'Wikipedia',
  websites: 'Websites',
  gif: 'GIF',
  radio: 'VVorldwide',
}

const AMAZON_TITLE_NOISE = /^(books?|kindle store|kindle edition|paperback|hardcover|audible audiobooks?|amazon\.com|movies & tv|music|cds & vinyl|electronics|\d{9,13}[x\d]?)$/i

/** "Last, First" → "First Last". */
function amazonByline(raw: string): string {
  const parts = raw.split(/\s*,\s*/).filter(Boolean)
  return parts.length >= 2 ? `${parts[1]} ${parts[0]}` : (parts[0] ?? '')
}

/** Product page title → book title and author, for a paper line. */
export function oldeAmazonTitleParts(raw: string): { title: string; author: string } {
  const text = raw.replace(/&amp;/g, '&').trim()
  const kindle = text.match(/^(.*?)\s*[-–—|]\s*kindle edition by\s+(.+?)\.(?:\s|$)/i)
  if (kindle) {
    return { title: kindle[1].split(/:\s+/)[0].trim(), author: amazonByline(kindle[2]) }
  }
  const stripped = text
    .replace(/^amazon\.com\s*:\s*/i, '')
    .replace(/\s*[-|]\s*amazon\.com.*$/i, '')
  const comma = stripped.match(/^(.+?)\s+,\s+(.+)$/)
  if (comma) return { title: comma[1].trim(), author: amazonByline(comma[2]) }
  const parts = stripped
    .split(/\s*:\s+/)
    .map(part => part.trim().replace(/\s+(kindle\s+)?e-?book$/i, ''))
    .filter(part => part && !AMAZON_TITLE_NOISE.test(part))
  const title = parts[0] || text
  const byline = parts.slice(1).find(part => /^[^,]+,\s*[^,]+$/.test(part)) || ''
  return { title, author: byline ? amazonByline(byline) : '' }
}

export const OLDE_TOP_FIVE_CARD_ORDER: OldePageDesk[] = OLDE_DOCK_KIND_ORDER.filter(isOldePageDesk)
export const OLDE_TOP_FIVE_CARD_KINDS = new Set<OldePageDesk>(OLDE_TOP_FIVE_CARD_ORDER)

/**
 * Topics a Top Five card can flip to: card folders with something in
 * them. The folder being shown always gets its tab.
 */
export function oldeTopFiveTabs({
  basePath,
  counts,
  hidden = [],
  current,
}: {
  basePath: string
  counts: Partial<Record<string, number>>
  hidden?: readonly string[]
  current?: string | null
}): { kind: OldePageDesk; href: string; count: number }[] {
  const off = new Set(hidden)
  const countOf = (kind: string) => kind === 'amazon'
    ? (counts.amazon ?? 0) + (counts.words ?? 0)
    : (counts[kind] ?? 0)
  return OLDE_TOP_FIVE_CARD_ORDER
    .filter(kind => kind === current || (!off.has(kind) && countOf(kind) > 0))
    .map(kind => ({
      kind,
      href: oldeFolderHref(basePath, [kind]),
      count: countOf(kind),
    }))
}

export type OldeTopFivePick = {
  id: number
  href: string
  image: string | null
  title: string
  creator: string
  /** Spotify art and titles resolve from oEmbed in the browser. */
  spotify: boolean
  /** Still to swap in when `image` turns out to be a placeholder. */
  fallback?: string | null
  /** A favicon or mark, kept whole inside the square. */
  mark?: boolean
}

const firstLine = (text: string | null | undefined) =>
  (text ?? '').split('\n').map(line => line.trim()).find(Boolean)?.slice(0, 90) ?? ''

function listed(
  base: { id: number; spotify: boolean },
  fields: { href: string; image: string | null; title: string; creator?: string; mark?: boolean; fallback?: string | null },
): OldeTopFivePick | null {
  const title = fields.title.trim()
  if (!title && !fields.image) return null
  return {
    ...base,
    href: fields.href,
    image: fields.image,
    title,
    creator: fields.creator?.trim() || '',
    mark: fields.mark,
    fallback: fields.fallback,
  }
}

export function oldeTopFivePick(kind: OldePageDesk, quote: QuoteWithRefs): OldeTopFivePick | null {
  const display = quote.repostOf ?? quote
  const links = parseOldeLinks(display.links)
  const outbound = oldeQuoteOutboundUrl(display) ?? `/quote/${display.id}`
  const base = { id: display.id, spotify: false }
  if (kind === 'music') {
    const link = links.find(row => isOldeSpotifyUrl(row.url))
    if (!link) return null
    return {
      ...base,
      spotify: true,
      href: link.url,
      image: link.image,
      title: oldeSpotifyDisplayTitle(oldeLinkTitle(link)),
      creator: link.creator?.trim() || '',
    }
  }
  if (kind === 'amazon') {
    const href = oldeAmazonBookHref({
      links: display.links,
      author: display.author?.name,
      work: display.work?.title,
    }) || links.find(row => isOldeAmazonUrl(row.url))?.url || outbound
    const unfurled = oldeAmazonTitleParts(oldeAmazonLinkFace(display.links).title)
    return {
      ...base,
      href,
      image: oldeAmazonCoverSrc({ image: display.work?.imageUrl, href, links: display.links }),
      title: display.work?.title || unfurled.title || firstLine(display.text),
      creator: display.author?.name || unfurled.author,
    }
  }
  if (kind === 'video') {
    const link = links.find(row => isOldeYoutubeUrl(row.url))
    if (!link) return null
    return {
      ...base,
      href: link.url,
      image: oldeYoutubePoster(link.url, link),
      fallback: oldeYoutubePosterFallback(link.url),
      title: oldeLinkTitle(link) || firstLine(display.text),
      creator: link.creator?.trim() || '',
    }
  }
  const picture = oldeQuotePictures(display)[0] ?? null
  if (kind === 'instagram') {
    const link = links.find(row => isOldeInstagramUrl(row.url))
    const account = links.find(row => row.instagram?.handle)?.instagram
    const handle = account?.handle?.trim() || (link ? oldeInstagramHandle(link.url) : '')
    const name = account?.name?.trim() || ''
    return listed(base, {
      href: link?.url ?? outbound,
      image: picture ?? link?.image ?? null,
      title: name || (handle ? `@${handle}` : firstLine(display.text)),
      creator: name && handle && name.toLowerCase() !== handle.toLowerCase() ? `@${handle}` : '',
    })
  }
  if (kind === 'tweets') {
    const link = links.find(row => isOldeTweetUrl(row.url) && oldeTweetId(row.url))
    const tweet = link?.tweet
    return listed(base, {
      href: link?.url ?? outbound,
      image: (link ? oldeTweetFaceStills(link)[0] : null) || tweet?.avatar || picture,
      title: tweet?.text || firstLine(display.text),
      creator: tweet?.name || (tweet?.handle ? `@${tweet.handle}` : ''),
    })
  }
  if (kind === 'xusers') {
    const link = links.find(row => oldeXProfileHandle(row.url))
    const handle = link?.xProfile?.handle || (link ? oldeXProfileHandle(link.url) : '') || ''
    return listed(base, {
      href: handle ? `https://x.com/${handle}` : outbound,
      image: link?.xProfile?.avatar || picture,
      title: link?.xProfile?.name || link?.title || handle,
      creator: handle ? `@${handle}` : '',
    })
  }
  if (kind === 'tumblr') {
    const link = links.find(row => oldeTumblrBlog(row.url)) ?? links.find(row => row.tumblr)
    const name = link?.tumblr?.name || (link ? oldeTumblrBlog(link.url) : '') || ''
    return listed(base, {
      href: name ? `https://${name}.tumblr.com/` : link?.url ?? outbound,
      image: link?.tumblr?.images[0] || link?.tumblr?.avatar || picture || link?.image || null,
      title: link?.tumblr?.title || link?.page?.text || link?.title || name || firstLine(display.text),
      creator: name,
    })
  }
  if (kind === 'chat') {
    const link = links.find(row => isOldeChatUrl(row.url))
    const shot = picture || link?.image || null
    return listed(base, {
      href: link?.url ?? outbound,
      image: shot || (link ? oldeFaviconSrc(link.url, 128) : null),
      title: link ? oldeChatWindowTitle(link) : firstLine(display.text),
      creator: link?.chat?.model || (link ? oldeChatModelName(link.url) : ''),
      mark: !shot,
    })
  }
  if (kind === 'wikipedia') {
    const link = links.find(row => isOldeWikipediaUrl(row.url))
    const shot = picture || link?.image || null
    return listed(base, {
      href: link?.url ?? outbound,
      image: shot || (link ? oldeFaviconSrc('https://www.wikipedia.org', 128) : null),
      title: link ? oldeWikipediaTitle(link) : firstLine(display.text),
      mark: !shot && Boolean(link),
    })
  }
  if (kind === 'websites') {
    const link = links.find(row => !isOldeImageUrl(row.url)) ?? links[0]
    const shot = picture || link?.image || null
    return listed(base, {
      href: link?.url ?? outbound,
      image: shot || (link ? oldeFaviconSrc(link.url, 128) : null),
      title: link ? oldeWebsiteTitle(link) : firstLine(display.text),
      creator: '',
      mark: !shot && Boolean(link),
    })
  }
  if (kind === 'pdf') {
    const link = links.find(row => isOldePdfUrl(row.url))
    const shot = picture || link?.image || null
    return listed(base, {
      href: link?.url ?? outbound,
      image: shot || (link ? '/nav/pdf-doc.svg?v=3' : null),
      title: (link ? oldeLinkTitle(link) : '') || firstLine(display.text),
      creator: link?.host || '',
      mark: !shot && Boolean(link),
    })
  }
  if (kind === 'radio') {
    const link = links.find(row => isVvorldwideUrl(row.url))
    const station = link ? vvorldwideStationFromUrl(link.url) : null
    const shot = link?.image || picture
    return listed(base, {
      href: link?.url ?? outbound,
      image: shot || (link ? oldeFaviconSrc(station?.home || 'https://vvorldwide.com', 128) : null),
      title: station?.name || link?.title || firstLine(display.text),
      creator: station ? vvStationMeta(station) : '',
      mark: !shot && Boolean(link),
    })
  }
  if (picture) {
    return listed(base, {
      href: outbound,
      image: picture,
      title: firstLine(display.text),
      creator: display.text ? display.author?.name || '' : '',
    })
  }
  return listed(base, {
    href: outbound,
    image: null,
    title: firstLine(display.text) || display.author?.name || '',
    creator: display.text ? display.author?.name || '' : '',
  })
}
