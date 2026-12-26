/**
 * Quote source imagery — deterministic hunts against public catalogs, run
 * after attribution resolves. Author portraits come from Wikipedia page
 * thumbnails; work covers from OpenLibrary (books) with a Wikipedia fallback
 * (essays, speeches, films). Hunt URLs are taken verbatim from API responses —
 * never constructed by a model — then work covers are mirrored onto Cloudinary
 * (`wvrld/oldetech`) so Kindle tiles don't hotlink Amazon / Open Library.
 * Every failure is silent: a source without an image is fine.
 */

import { prisma } from '@/lib/prisma'
import { isOldeAmazonAsinCover } from '@/lib/oldeLinks'
import { isOldeUploadUrl } from '@/lib/oldeTechShared'
import { mirrorOldeImage } from '@/lib/oldeTech'

const FETCH_TIMEOUT_MS = 8_000
const USER_AGENT = 'wvrld/1.0 (commonplace book)'

async function getJson(url: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
    if (!res.ok) return null
    return (await res.json()) as Record<string, unknown>
  } catch {
    return null
  }
}

function comparable(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Wikipedia REST summary → thumbnail URL (handles redirects; skips disambiguation). */
async function wikipediaThumbnail(title: string): Promise<string | null> {
  const data = await getJson(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
  )
  if (!data || data.type === 'disambiguation') return null
  const thumb = data.thumbnail as { source?: string } | undefined
  return typeof thumb?.source === 'string' ? thumb.source : null
}

/** Top Wikipedia search hit for a query, or null. */
async function wikipediaSearchTitle(query: string): Promise<string | null> {
  const data = await getJson(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=1&format=json&origin=*`,
  )
  const query_ = data?.query as { search?: { title?: string }[] } | undefined
  const title = query_?.search?.[0]?.title
  return typeof title === 'string' ? title : null
}

/**
 * Portrait for a quoted person: their Wikipedia page thumbnail. The search
 * fallback requires the hit to share the person's last name, so "John Smith"
 * can't come back as an unrelated article's image.
 */
export async function findAuthorPortrait(name: string): Promise<string | null> {
  const direct = await wikipediaThumbnail(name)
  if (direct) return direct
  const hit = await wikipediaSearchTitle(name)
  if (!hit) return null
  const lastName = comparable(name).split(' ').pop() || ''
  if (!lastName || !comparable(hit).includes(lastName)) return null
  return wikipediaThumbnail(hit)
}

/**
 * Cover for a work: OpenLibrary first (books and book-like kinds, or unknown),
 * then a Wikipedia page image for the work itself (essays, speeches, films).
 */
export async function findWorkCover(
  title: string,
  authorName: string,
  kind: string | null,
): Promise<string | null> {
  const bookish = !kind || ['book', 'poem', 'letter', 'other'].includes(kind)
  if (bookish) {
    const data = await getJson(
      `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}&author=${encodeURIComponent(authorName)}&limit=5&fields=cover_i,author_name,title`,
    )
    const docs = (data?.docs as { cover_i?: number }[] | undefined) || []
    const withCover = docs.find(doc => typeof doc.cover_i === 'number')
    if (withCover?.cover_i) {
      return `https://covers.openlibrary.org/b/id/${withCover.cover_i}-L.jpg`
    }
  }

  // Wikipedia page for the work (searched WITH the author so "Meditations"
  // lands on Marcus Aurelius, not meditation practice).
  const hit = await wikipediaSearchTitle(`${title} ${authorName}`)
  if (!hit) return null
  const titleWords = comparable(title).split(' ').filter(word => word.length > 3)
  const hitComparable = comparable(hit)
  const overlaps = titleWords.length === 0
    || titleWords.some(word => hitComparable.includes(word))
  if (!overlaps) return null
  return wikipediaThumbnail(hit)
}

async function lockWorkCoverUrl(url: string | null | undefined): Promise<string | null> {
  const source = (url || '').trim()
  if (!source) return null
  if (isOldeUploadUrl(source)) return source
  const mirrored = await mirrorOldeImage(source)
  if (mirrored) return mirrored
  if (isOldeAmazonAsinCover(source)) return null
  return source
}

const workCoverInflight = new Map<number, Promise<string | null>>()

/**
 * Durable Cloudinary still for a QuoteWork cover. Mosaic used to hotlink
 * Amazon ASIN / Open Library / Wikipedia; those lag and rot. Hunt once,
 * then lock the bytes the same way Instagram stills lock.
 */
export async function ensureOldeWorkCover(workId: number): Promise<string | null> {
  const pending = workCoverInflight.get(workId)
  if (pending) return pending
  const job = (async () => {
    const work = await prisma.quoteWork.findUnique({
      where: { id: workId },
      include: { author: true },
    })
    if (!work) return null
    if (work.imageUrl && isOldeUploadUrl(work.imageUrl)) return work.imageUrl
    let source = work.imageUrl
    if (!source || isOldeAmazonAsinCover(source)) {
      source = (await findWorkCover(work.title, work.author.name, work.kind)) || source
    }
    const locked = await lockWorkCoverUrl(source)
    if (!locked) return work.imageUrl
    if (locked !== work.imageUrl) {
      await prisma.quoteWork.update({ where: { id: work.id }, data: { imageUrl: locked } })
    }
    return locked
  })()
  workCoverInflight.set(workId, job)
  try {
    return await job
  } finally {
    workCoverInflight.delete(workId)
  }
}

/**
 * Fill missing imagery for an attribution. Runs after resolveAttribution;
 * author portraits that already carry an image are never overwritten.
 * Work covers remirror onto Cloudinary when the stored URL is still a hotlink.
 */
export async function ensureQuoteImages(input: {
  authorId?: number | null
  workId?: number | null
}): Promise<void> {
  try {
    if (input.authorId) {
      const author = await prisma.quoteAuthor.findUnique({ where: { id: input.authorId } })
      // A non-null imageHistory means a member has dressed this source —
      // don't put the Wikipedia portrait back after they cleared it.
      if (author && !author.imageUrl && author.imageHistory == null) {
        const imageUrl = await findAuthorPortrait(author.name)
        if (imageUrl) {
          await prisma.quoteAuthor.update({ where: { id: author.id }, data: { imageUrl } })
        }
      }
    }
    if (input.workId) {
      await ensureOldeWorkCover(input.workId)
    }
  } catch {
    // A source without an image is fine.
  }
}
