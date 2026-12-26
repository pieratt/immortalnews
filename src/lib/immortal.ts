import 'server-only'
import { prisma } from '@/lib/prisma'
import {
  isOldeImageUrl,
  oldePostFeatureStills,
  oldeYoutubePoster,
  oldeYoutubeVideoId,
  parseOldeLinks,
} from '@/lib/oldeLinks'
import { IMMORTAL_SEED } from '@/lib/immortalSeed'
import { immortalDayBefore, immortalDayOf, immortalSaved, type ImmortalItem } from '@/lib/immortalShared'

/** The house profile: where the page's list of posts is kept. */
export const IMMORTAL_HOUSE = 1

type Row = {
  id: number
  createdAt: Date
  text: string
  comment: string | null
  imageUrl: string | null
  links: unknown
  author: { name: string } | null
  work: { title: string } | null
}

function host(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return ''
  }
}

/**
 * One Wvrld post as the page shows it: a film, a picture, a passage, or
 * a link, in that order of claim. It is on the page of the day it was
 * posted, unless `day` says another.
 */
export function immortalItemOf(
  row: Row,
  placed: boolean,
  day = immortalDayOf(row.createdAt),
  /** Its picture's height over its width, where that is known. */
  ratio: number | null = null,
): ImmortalItem {
  const links = parseOldeLinks(row.links)
  const base = { key: `post-${row.id}`, post: row.id, placed, day, work: '', youtube: null, clip: null, image: null, ratio: null } as const
  const said = row.text.trim() || row.comment?.trim() || ''

  const film = links.find(link => oldeYoutubeVideoId(link.url))
  if (film) {
    return {
      ...base,
      type: 'video',
      text: film.title?.trim() || said,
      by: film.creator?.trim() || 'YouTube',
      href: film.url,
      image: oldeYoutubePoster(film.url, film),
      youtube: oldeYoutubeVideoId(film.url),
    }
  }

  const pages = links.filter(link => !isOldeImageUrl(link.url))
  const from = pages[0] ?? null

  // A post on X that carried a clip is a film too: the clip itself, over its still.
  const clipped = pages.find(link => link.tweet?.video)
  if (clipped?.tweet?.video) {
    return {
      ...base,
      type: 'video',
      text: clipped.tweet.text.trim() || said,
      by: `@${clipped.tweet.handle}`,
      href: clipped.url,
      image: clipped.tweet.poster ?? null,
      clip: clipped.tweet.video,
    }
  }

  // Its picture: its own, or the first on the post it points at (X, Instagram, Tumblr).
  const picture = oldePostFeatureStills(row)[0] ?? null
  if (picture) {
    return {
      ...base,
      type: 'image',
      text: said,
      by: from?.tweet?.handle ? `@${from.tweet.handle}` : from ? host(from.url) : '',
      href: from?.url ?? links.find(link => link.source)?.source ?? null,
      image: picture,
      ratio,
    }
  }

  // A post on X with no picture is what its author said.
  if (from?.tweet?.text?.trim()) {
    return {
      ...base,
      type: 'quote',
      text: from.tweet.text.trim(),
      by: from.tweet.name || `@${from.tweet.handle}`,
      href: from.url,
    }
  }

  if (row.text.trim() && (row.author || !from)) {
    return {
      ...base,
      type: 'quote',
      text: row.text.trim(),
      by: row.author?.name ?? '',
      work: row.work?.title ?? '',
      href: from?.url ?? `/quote/${row.id}`,
    }
  }

  return {
    ...base,
    type: 'link',
    text: from?.title?.trim() || said || (from ? host(from.url) : ''),
    by: from ? host(from.url) : '',
    href: from?.url ?? `/quote/${row.id}`,
    image: from?.image ?? null,
  }
}

/**
 * Everything on every day's page, newest first: what editors have put
 * there, on the day each was posted; then the starter set, its first
 * list on today's page, its next on yesterday's, and so on back. A
 * post that has since been deleted or made private is left out.
 */
export async function loadImmortal(today = immortalDayOf(new Date())): Promise<ImmortalItem[]> {
  const house = await prisma.userProfile.findUnique({
    where: { id: IMMORTAL_HOUSE },
    select: { imageHistory: true },
  })
  const placed = immortalSaved(house)
  const seeded = IMMORTAL_SEED.flat().flatMap(seed => ('post' in seed ? [seed.post] : []))
  const ids = [...new Set([...placed, ...seeded])]
  const rows = ids.length
    ? await prisma.quote.findMany({
        where: { id: { in: ids }, visibility: 'public' },
        select: {
          id: true,
          createdAt: true,
          text: true,
          comment: true,
          imageUrl: true,
          links: true,
          author: { select: { name: true } },
          work: { select: { title: true } },
        },
      })
    : []
  const byId = new Map(rows.map(row => [row.id, row]))
  const on = new Set(placed)

  const items: ImmortalItem[] = []
  for (const id of placed) {
    const row = byId.get(id)
    if (row) items.push(immortalItemOf(row, true))
  }
  IMMORTAL_SEED.forEach((list, back) => {
    const day = immortalDayBefore(today, back)
    list.forEach((seed, at) => {
      if ('post' in seed) {
        // Already on the page by an editor's hand: it stands where they put it.
        const row = on.has(seed.post) ? null : byId.get(seed.post)
        if (row) items.push(immortalItemOf(row, false, day, seed.ratio ?? null))
        return
      }
      items.push({
        key: `seed-${back}-${at}`,
        post: null,
        type: 'quote',
        text: seed.text,
        by: seed.by,
        work: seed.work,
        href: seed.href,
        image: null,
        ratio: null,
        clip: null,
        youtube: null,
        placed: false,
        day,
      })
    })
  })
  return items
}
