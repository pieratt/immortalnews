import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import {
  QUOTE_TEXT_MAX,
  QUOTE_CITATION_MAX,
  ATTRIBUTION_MAX,
  OLDE_YEAR_MAX,
  isOldeUploadUrl,
  resolveAttribution,
  resolveOldeLinks,
  mirrorOldeImage,
  type OldeAiHandle,
} from '@/lib/oldeTech'
import { invalidateOldeFeedCatalog } from '@/lib/oldeFeedLoad'
import {
  extractOldeUrls,
  stripOldeUrls,
  isOldeImageUrl,
  isOldeMusicUrl,
  isOldeVideoUrl,
  isOldeChatUrl,
  isOldeAmazonUrl,
  oldeAmazonAsin,
  unwrapOldeKindleUrl,
  oldeMediaYearFromDescription,
  oldeYearFromText,
  parseOldeLinks,
  oldeInstagramShortcode,
  canonicalizeOldeImageUrl,
  oldeImageDedupeKey,
  withOldePictureSources,
  oldeUsableSource,
  oldeKind,
  type OldeLink,
} from '@/lib/oldeLinks'
import {
  shouldRunQuoteIntake,
  runQuoteIntake,
  mergeQuoteIntake,
  applyOldeStatedAttribution,
  looksLikeQuotedPassage,
  fileMediaAnchoredProse,
} from '@/lib/quoteIntake'
import {
  shouldRunImageIntake,
  runImageIntake,
  mergeImageIntake,
} from '@/lib/imageIntake'
import { ensureQuoteImages } from '@/lib/quoteImages'

function field(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''
}

function noteIsAmazon(url: string): boolean {
  return Boolean(oldeAmazonAsin(url) || unwrapOldeKindleUrl(url) || isOldeAmazonUrl(url))
}

/** The first post of this product by this person. A repeated paste reuses it. */
async function existingAmazonProductId(
  userId: string,
  asin: string,
  visibility: 'public' | 'private',
): Promise<number | null> {
  if (!/^[A-Z0-9]{10}$/.test(asin)) return null
  const rows = await prisma.$queryRaw<Array<{ id: number }>>`
    SELECT id FROM "Quote"
    WHERE "userId" = ${userId}
      AND "replyToId" IS NULL
      AND "repostOfId" IS NULL
      AND visibility = ${visibility}
      AND links::text ILIKE ${`%${asin}%`}
    ORDER BY "createdAt" ASC
    LIMIT 1
  `
  return rows[0]?.id ?? null
}

type PostedFields = ReturnType<typeof applyOldeStatedAttribution>

/**
 * A blog/Tumblr URL is the found object: its photoset replaces the OG
 * thumbnail, its caption becomes the note, and cited hrefs stay as
 * companion links. Image URLs lifted off the page are stripped from
 * `links` so they file as pictures, not a second link list.
 */
async function applyPageExtract(
  resolved: OldeLink[],
  posted: PostedFields,
  leftover: string,
  imageUrl: string | null,
  requestedGallery: string[] | undefined,
): Promise<{
  posted: PostedFields
  imageUrl: string | null
  requestedGallery: string[] | undefined
  links: OldeLink[]
}> {
  const pageText = resolved.find(link => link.page?.text)?.page?.text?.trim() || ''
  const pageImages = resolved.filter(link => isOldeImageUrl(link.url)).map(link => link.url)
  const links = resolved.filter(link => !isOldeImageUrl(link.url))
  let nextImage = imageUrl
  let nextGallery = requestedGallery ? [...requestedGallery] : imageUrl ? [imageUrl] : []

  /* Web posts stay text cards. Page stills are kept for Tumblr and the
     other desks that are the picture. */
  if (pageImages.length && oldeKind({ links }) !== 'websites') {
    nextGallery = []
    nextImage = null
    const seen = new Set<string>()
    for (const raw of pageImages) {
      const url = canonicalizeOldeImageUrl(raw)
      const key = oldeImageDedupeKey(url)
      if (seen.has(key)) continue
      seen.add(key)
      const mirrored = (await mirrorOldeImage(url)) || url
      if (!nextImage) nextImage = mirrored
      nextGallery.push(mirrored)
    }
  }

  const leftoverNote = leftover.trim()
  let nextPosted = posted
  if (pageText) {
    nextPosted = {
      ...nextPosted,
      text: pageText.slice(0, QUOTE_TEXT_MAX),
      comment: leftoverNote && leftoverNote !== pageText ? leftoverNote : nextPosted.comment,
    }
  }

  return { posted: nextPosted, imageUrl: nextImage, requestedGallery: nextGallery.length ? nextGallery : requestedGallery, links }
}

export type QuotePoster = {
  id: string
  profile: { id: number }
}

export type CreateQuoteBody = Record<string, unknown>

export type CreateQuoteResult =
  | { ok: true; id: number }
  | { ok: false; error: string; status: number }

export type CreateQuoteOptions = {
  visibility?: 'public' | 'private'
  /** Private queue draft suggested by this archive radio. */
  queueFrom?: OldeAiHandle
  /** Admin: reply to a private queue draft. */
  allowPrivateParent?: boolean
}

/**
 * The one filing path for a Wvrld quote — composer, bots, and retries
 * all paste a note (and optional already-uploaded pictures) through here.
 */
export async function createQuoteFromNote(
  viewer: QuotePoster,
  body: CreateQuoteBody,
  opts: CreateQuoteOptions = {},
): Promise<CreateQuoteResult> {
  const rawTextFull = typeof body.text === 'string' ? body.text.trim() : ''

  const rawImageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : ''
  if (rawImageUrl && !isOldeUploadUrl(rawImageUrl)) {
    return { ok: false, error: 'bad_image', status: 400 }
  }
  let requestedGallery = Array.isArray(body.imageUrls)
    ? [
        ...new Set(
          body.imageUrls
            .filter((value): value is string => typeof value === 'string')
            .map(value => value.trim())
            .filter(Boolean),
        ),
      ]
    : undefined
  if (requestedGallery) {
    for (const url of requestedGallery) {
      if (!isOldeUploadUrl(url)) {
        return { ok: false, error: 'bad_image', status: 400 }
      }
    }
  }
  let imageUrl = rawImageUrl || requestedGallery?.[0] || null

  const noteUrls = extractOldeUrls(rawTextFull)
  let noteText = rawTextFull
  const originByMirror = new Map<string, string>()

  // Every image link in the note is mirrored the way a human paste of
  // several picture URLs should: first becomes the lead, the rest ride
  // as gallery companions. A failed pull still files as a picture using
  // the original URL so the card does not fall through to a link list.
  if (!imageUrl) {
    const imageNoteUrls = [...new Set(noteUrls.filter(isOldeImageUrl).map(canonicalizeOldeImageUrl))]
    if (imageNoteUrls.length) {
      const gallery: string[] = []
      for (const imageNoteUrl of imageNoteUrls) {
        const mirrored = (await mirrorOldeImage(imageNoteUrl)) || imageNoteUrl
        gallery.push(mirrored)
        const origin = oldeUsableSource(imageNoteUrl)
        if (origin) originByMirror.set(mirrored, origin)
      }
      imageUrl = gallery[0]
      requestedGallery = [...new Set([...(requestedGallery ?? []), ...gallery])]
      for (const imageNoteUrl of noteUrls.filter(isOldeImageUrl)) {
        noteText = noteText.split(imageNoteUrl).join(' ')
      }
      noteText = noteText.replace(/ {2,}/g, ' ').trim().slice(0, QUOTE_TEXT_MAX)
    }
  }
  const companionUrls = imageUrl ? extractOldeUrls(noteText) : []

  const wantsLinks = body.links === true && !imageUrl
  if (wantsLinks && !noteUrls.length) {
    return { ok: false, error: 'empty_links', status: 400 }
  }

  if (!rawTextFull && !imageUrl && !wantsLinks) {
    return { ok: false, error: 'empty_quote', status: 400 }
  }

  const rawToken = typeof body.clientToken === 'string' ? body.clientToken.trim() : ''
  const clientToken = /^[a-zA-Z0-9-]{8,64}$/.test(rawToken) ? rawToken : null
  if (clientToken) {
    const existing = await prisma.quote.findUnique({
      where: { clientToken },
      select: { id: true, userId: true },
    })
    if (existing) {
      if (existing.userId !== viewer.id) {
        return { ok: false, error: 'bad_request', status: 400 }
      }
      return { ok: true, id: existing.id }
    }
  }

  let replyToId: number | null = null
  const rawReplyTo = Number.parseInt(String(body.replyToId ?? ''), 10)
  if (Number.isFinite(rawReplyTo) && rawReplyTo > 0) {
    const parent = await prisma.quote.findUnique({
      where: { id: rawReplyTo },
      select: { id: true, visibility: true, repostOfId: true },
    })
    if (!parent) {
      return { ok: false, error: 'missing_parent', status: 404 }
    }
    if (parent.visibility !== 'public' && !opts.allowPrivateParent) {
      return { ok: false, error: 'missing_parent', status: 404 }
    }
    replyToId = parent.repostOfId ?? parent.id
    if (parent.visibility !== 'public') {
      opts = { ...opts, visibility: 'private' }
    }
  }

  const postedVisibility = opts.visibility === 'private' ? 'private' : 'public'
  if (!replyToId) {
    const asin = noteUrls.map(oldeAmazonAsin).find((value): value is string => Boolean(value))
    if (asin) {
      const existingId = await existingAmazonProductId(viewer.id, asin, postedVisibility)
      if (existingId) return { ok: true, id: existingId }
    }
  }

  let posted = applyOldeStatedAttribution({
    text: noteText,
    comment: typeof body.comment === 'string' ? body.comment.trim().slice(0, QUOTE_TEXT_MAX) : '',
    authorName: field(body.authorName, ATTRIBUTION_MAX),
    workTitle: field(body.workTitle, ATTRIBUTION_MAX),
    workKind: field(body.workKind, 24),
    workYear: field(body.workYear, OLDE_YEAR_MAX),
    citation: field(body.citation, QUOTE_CITATION_MAX),
  })

  const plain = body.plain === true && replyToId !== null

  let links: Prisma.InputJsonValue | undefined
  let mediaCoverUrl: string | null = null
  let pageExtracted = false

  if (!plain && imageUrl && companionUrls.length) {
    const resolved = await resolveOldeLinks(noteText)
    const leftover = stripOldeUrls(noteText)
    const applied = await applyPageExtract(resolved, posted, leftover, imageUrl, requestedGallery)
    posted = applied.posted
    imageUrl = applied.imageUrl
    requestedGallery = applied.requestedGallery
    pageExtracted = Boolean(applied.posted.text && resolved.some(link => link.page?.text))
    if (applied.links.length) links = applied.links as Prisma.InputJsonValue
    if (!pageExtracted) {
      posted = { ...posted, ...fileMediaAnchoredProse(leftover, null, posted.comment) }
    }
  }

  if (!plain && !imageUrl && noteUrls.length) {
    const resolved = await resolveOldeLinks(noteText)
    if (!resolved.length && wantsLinks) {
      return { ok: false, error: 'empty_links', status: 400 }
    }
    const leftover = stripOldeUrls(noteText)
    const applied = await applyPageExtract(resolved, posted, leftover, imageUrl, requestedGallery)
    posted = applied.posted
    imageUrl = applied.imageUrl
    requestedGallery = applied.requestedGallery
    pageExtracted = Boolean(applied.posted.text && resolved.some(link => link.page?.text))
    if (applied.links.length) links = applied.links as Prisma.InputJsonValue
    if (!pageExtracted) {
      posted = {
        ...posted,
        text: leftover,
        workYear: posted.workYear || oldeYearFromText(leftover),
      }
    }
    if (resolved.some(link => link.chat || isOldeChatUrl(link.url))) {
      posted = { ...posted, text: '', comment: posted.comment || leftover }
    } else if (!pageExtracted && leftover && shouldRunQuoteIntake({ ...posted, text: leftover })) {
      const quoted = looksLikeQuotedPassage(leftover)
      const intake = await runQuoteIntake({
        text: leftover,
        authorName: posted.authorName,
        workTitle: posted.workTitle,
        userId: viewer.id,
        mediaAnchored: !quoted,
      })
      if (intake) {
        const merged = mergeQuoteIntake(posted, intake)
        posted = { ...posted, ...merged, ...fileMediaAnchoredProse(leftover, intake, posted.comment) }
      } else {
        posted = { ...posted, ...fileMediaAnchoredProse(leftover, null, posted.comment) }
      }
    } else if (!pageExtracted && leftover) {
      posted = { ...posted, ...fileMediaAnchoredProse(leftover, null, posted.comment) }
    }
    const media = applied.links.find(
      link => (link.creator || link.title) && (isOldeMusicUrl(link.url) || isOldeVideoUrl(link.url)),
    )
    if (media) {
      posted = {
        ...posted,
        authorName: posted.authorName || media.creator || '',
        workTitle: posted.workTitle || media.title || '',
        workKind: posted.workKind || (isOldeMusicUrl(media.url) ? 'song' : 'video'),
        workYear:
          posted.workYear
          || oldeMediaYearFromDescription(media.description)
          || oldeYearFromText(leftover),
      }
      mediaCoverUrl = media.image
    }
    // Instagram permalinks are not image URLs, so the photograph only
    // arrives via unfurl. Promote a mirrored still onto imageUrl so the
    // card files as a Look picture instead of the official widget.
    const instagramStill = applied.links.find(
      link => oldeInstagramShortcode(link.url) && link.image && isOldeUploadUrl(link.image),
    )
    if (instagramStill?.image) imageUrl = instagramStill.image
  } else if (
    !plain
    && imageUrl
    && (requestedGallery?.length ?? 1) <= 1
    && !pageExtracted
    && shouldRunImageIntake({ imageUrl, ...posted })
  ) {
    const intake = await runImageIntake({
      imageUrl,
      caption: companionUrls.length ? posted.comment : noteText,
      authorName: posted.authorName,
      workTitle: posted.workTitle,
      userId: viewer.id,
    })
    if (intake) posted = { ...posted, ...mergeImageIntake(posted, intake) }
  } else if (!plain && !imageUrl && !pageExtracted && shouldRunQuoteIntake(posted)) {
    posted = {
      ...posted,
      workYear: posted.workYear || oldeYearFromText(noteText),
    }
    const intake = await runQuoteIntake({
      text: noteText,
      authorName: posted.authorName,
      workTitle: posted.workTitle,
      userId: viewer.id,
    })
    if (intake) posted = mergeQuoteIntake(posted, intake)
  }

  posted = applyOldeStatedAttribution(posted)

  if (imageUrl) {
    const gallery = requestedGallery?.length
      ? [...new Set([imageUrl, ...requestedGallery.filter(Boolean)])]
      : [imageUrl]
    const existing = links ? parseOldeLinks(links) : []
    const pages = existing.filter(link => !isOldeImageUrl(link.url) && oldeUsableSource(link.url))
    const sharedPage = pages.length === 1 ? pages[0].url : null
    const stamped = withOldePictureSources(existing, gallery, url =>
      sharedPage || originByMirror.get(url) || null,
    )
    if (stamped.length) links = stamped as Prisma.InputJsonValue
  }

  const { authorId, workId } = await resolveAttribution({
    authorName: posted.authorName,
    workTitle: posted.workTitle,
    workKind: posted.workKind,
    workYear: posted.workYear,
  })

  if (!replyToId && workId && noteUrls.some(noteIsAmazon)) {
    const prior = await prisma.quote.findFirst({
      where: {
        userId: viewer.id,
        workId,
        replyToId: null,
        repostOfId: null,
        visibility: postedVisibility,
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    })
    if (prior) return { ok: true, id: prior.id }
  }

  let quote: { id: number }
  try {
    quote = await prisma.quote.create({
      data: {
        userId: viewer.id,
        userProfileId: viewer.profile.id,
        text: posted.text,
        comment: posted.comment || null,
        imageUrl,
        ...(links ? { links } : {}),
        clientToken,
        citation: posted.citation || null,
        authorId,
        workId,
        replyToId,
        visibility: opts.visibility === 'private' ? 'private' : 'public',
        queueFrom: opts.queueFrom || null,
      },
    })
  } catch (error) {
    // Two in-flight posts can share a token (lost response + Try again).
    // The first insert wins; treat the unique hit as the filed row.
    if (clientToken && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const existing = await prisma.quote.findUnique({
        where: { clientToken },
        select: { id: true, userId: true },
      })
      if (existing && existing.userId === viewer.id) {
        return { ok: true, id: existing.id }
      }
    }
    throw error
  }

  const workCover = imageUrl || mediaCoverUrl
  if (workCover && workId) {
    await prisma.quoteWork.updateMany({
      where: { id: workId, imageUrl: null },
      data: { imageUrl: workCover },
    })
  }

  await ensureQuoteImages({ authorId, workId })

  if (opts.visibility !== 'private') invalidateOldeFeedCatalog()
  return { ok: true, id: quote.id }
}
