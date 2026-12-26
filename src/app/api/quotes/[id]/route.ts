import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getArtifactUser, isSiteAdmin, getArtifactAdminActor } from '@/lib/artifactAuth'
import { markQueueClaimsDeleted } from '@/lib/archiveQueue'
import { invalidateOldeFeedCatalog } from '@/lib/oldeFeedLoad'
import {
  QUOTE_TEXT_MAX,
  QUOTE_CITATION_MAX,
  ATTRIBUTION_MAX,
  OLDE_YEAR_MAX,
  resolveAttribution,
  resolveOldeLinks,
  oldeAllowedImageUrl,
} from '@/lib/oldeTech'
import {
  extractOldeUrls,
  parseOldeLinks,
  stripOldeUrls,
  isOldeKind,
  isOldeImageUrl,
  mergeOldePictureLinks,
  mergeOldeEmbedLinks,
  mergeOldePassageLinks,
  oldeQuotePictures,
  oldePlayableUrls,
  oldePassageTexts,
  isOldePlayableUrl,
  isOldePassageLink,
  applyOldeGalleryOrder,
  parseGalleryOrderInput,
  dropOldeQuotePicture,
  replaceOldeTumblrPicture,
} from '@/lib/oldeLinks'
import {
  shouldRunQuoteIntake,
  runQuoteIntake,
  mergeQuoteIntake,
  applyOldeStatedAttribution,
  looksLikeQuotedPassage,
  fileMediaAnchoredProse,
} from '@/lib/quoteIntake'
import { ensureQuoteImages } from '@/lib/quoteImages'
import {
  isOldePictureLayout,
  canonicalOldeQueuePostAs,
  oldeProfileSlugWhere,
} from '@/lib/oldeTechShared'

export const runtime = 'nodejs'
export const maxDuration = 60

function field(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''
}

/**
 * PATCH /api/quotes/[id] — emend your own quote (admins may emend
 * any). The attribution fields are taken exactly as given, so a poster can
 * fix whatever the librarian misread. The TEXT box, though, is sorted like
 * a fresh note whenever its prose changed: URLs lift into the link list
 * (image URLs recognized outright), and the librarian splits what remains
 * into passage vs. the poster's own remark.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
  const viewer = await getArtifactUser()
  if (!viewer?.email) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  const { id } = await params
  const quoteId = Number.parseInt(id, 10)
  if (!Number.isFinite(quoteId)) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    include: { work: { select: { imageUrl: true } } },
  })
  if (!quote) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  if (quote.userId !== viewer.id && !isSiteAdmin(viewer)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  /** Queue layout toggle: pin how the pictures sit, nothing else changes.
      'masonry' (the default) stores as null so untouched posts stay null. */
  /** Tumblr card: swap one square for the next picture in reserve. */
  if (typeof body.replaceImage === 'string' && !('text' in body)) {
    const swapped = replaceOldeTumblrPicture(quote, body.replaceImage)
    if (!swapped.replaced) {
      return NextResponse.json({ error: 'no_reserve' }, { status: 409 })
    }
    await prisma.quote.update({
      where: { id: quoteId },
      data: { links: swapped.links as unknown as Prisma.InputJsonValue },
    })
    invalidateOldeFeedCatalog()
    return NextResponse.json({ ok: true, incoming: swapped.incoming })
  }

  /** Drop one still (gallery or tweet photo) without rewriting the note. */
  if (typeof body.removeImage === 'string' && !('text' in body)) {
    const dropped = dropOldeQuotePicture(quote, body.removeImage)
    if (!dropped.removed) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 })
    }
    const leftover = dropped.links.filter(
      link =>
        !isOldeImageUrl(link.url) &&
        !isOldePlayableUrl(link.url) &&
        !isOldePassageLink(link),
    )
    const nextPictures = oldeQuotePictures({
      imageUrl: dropped.imageUrl,
      links: dropped.links,
    })
    if (
      !nextPictures.length &&
      !oldePlayableUrls({ links: dropped.links }).length &&
      !oldePassageTexts({ links: dropped.links }).length &&
      !(quote.text ?? '').trim() &&
      !(quote.comment ?? '').trim() &&
      leftover.length === 0
    ) {
      return NextResponse.json({ error: 'empty_quote' }, { status: 400 })
    }
    await prisma.quote.update({
      where: { id: quoteId },
      data: {
        imageUrl: dropped.imageUrl,
        links: dropped.links as unknown as Prisma.InputJsonValue,
      },
    })
    invalidateOldeFeedCatalog()
    return NextResponse.json({
      ok: true,
      imageUrls: nextPictures,
    })
  }

  if ('pictureLayout' in body && !('text' in body) && !Array.isArray(body.imageUrls) && !Array.isArray(body.embedUrls) && !Array.isArray(body.passages) && !Array.isArray(body.galleryOrder)) {
    const layout = body.pictureLayout
    if (layout !== null && layout !== '' && !isOldePictureLayout(layout)) {
      return NextResponse.json({ error: 'bad_layout' }, { status: 400 })
    }
    const stored = !layout || layout === 'masonry' ? null : layout
    await prisma.quote.update({
      where: { id: quoteId },
      data: { pictureLayout: stored },
    })
    invalidateOldeFeedCatalog()
    return NextResponse.json({ ok: true, pictureLayout: stored ?? 'masonry' })
  }

  /** Queue galleries: move pictures, players, or extra text tiles without
      rewriting the note. Omitted fields stay as they are. */
  const galleryEdit =
    !('text' in body) &&
    (Array.isArray(body.imageUrls) ||
      Array.isArray(body.embedUrls) ||
      Array.isArray(body.passages) ||
      Array.isArray(body.galleryOrder) ||
      body.clearText === true)
  if (galleryEdit) {
    const existingLinks = parseOldeLinks(quote.links)
    const previous = oldeQuotePictures(quote)
    const orderedGallery = parseGalleryOrderInput(body.galleryOrder)
    if (orderedGallery) {
      const applied = applyOldeGalleryOrder(existingLinks, orderedGallery, quote.text ?? '')
      const leftover = applied.links.filter(
        link =>
          !isOldeImageUrl(link.url) &&
          !isOldePlayableUrl(link.url) &&
          !isOldePassageLink(link),
      )
      if (
        !applied.imageUrls.length &&
        !applied.embedUrls.length &&
        !applied.passages.length &&
        !applied.text.trim() &&
        !(quote.comment ?? '').trim() &&
        leftover.length === 0
      ) {
        return NextResponse.json({ error: 'empty_quote' }, { status: 400 })
      }
      await prisma.quote.update({
        where: { id: quoteId },
        data: {
          imageUrl: applied.imageUrl,
          links: applied.links as unknown as Prisma.InputJsonValue,
          text: applied.text,
        },
      })
      invalidateOldeFeedCatalog()
      return NextResponse.json({
        ok: true,
        imageUrls: applied.imageUrls,
        embedUrls: applied.embedUrls,
        passages: applied.passages,
      })
    }
    let mergedLinks = existingLinks
    let nextImages = previous
    if (Array.isArray(body.imageUrls)) {
      nextImages = [
        ...new Set(
          body.imageUrls
            .filter((value): value is string => typeof value === 'string')
            .map(value => value.trim())
            .filter(Boolean),
        ),
      ]
      const storedImages = [
        quote.imageUrl,
        quote.work?.imageUrl,
        ...existingLinks.filter(link => isOldeImageUrl(link.url)).map(link => link.url),
      ]
      for (const url of nextImages) {
        if (oldeAllowedImageUrl(url, storedImages)) continue
        if (!(isSiteAdmin(viewer) && isOldeImageUrl(url))) {
          return NextResponse.json({ error: 'bad_image' }, { status: 400 })
        }
      }
      mergedLinks = mergeOldePictureLinks(mergedLinks, nextImages, previous)
    }
    if (Array.isArray(body.embedUrls)) {
      const embeds = [
        ...new Set(
          body.embedUrls
            .filter((value): value is string => typeof value === 'string')
            .map(value => value.trim())
            .filter(url => isOldePlayableUrl(url)),
        ),
      ]
      mergedLinks = mergeOldeEmbedLinks(mergedLinks, embeds)
    }
    if (Array.isArray(body.passages)) {
      const passages = body.passages
        .filter((value): value is string => typeof value === 'string')
        .map(value => value.trim())
        .filter(Boolean)
      mergedLinks = mergeOldePassageLinks(mergedLinks, passages)
    }
    const images = Array.isArray(body.imageUrls) ? nextImages : previous
    const embeds = Array.isArray(body.embedUrls) ? oldePlayableUrls({ links: mergedLinks }) : oldePlayableUrls(quote)
    const passages = Array.isArray(body.passages) ? oldePassageTexts({ links: mergedLinks }) : oldePassageTexts(quote)
    const text = body.clearText === true ? '' : (quote.text ?? '')
    const leftover = mergedLinks.filter(
      link =>
        !isOldeImageUrl(link.url) &&
        !isOldePlayableUrl(link.url) &&
        !isOldePassageLink(link),
    )
    if (
      !images.length &&
      !embeds.length &&
      !passages.length &&
      !text.trim() &&
      !(quote.comment ?? '').trim() &&
      leftover.length === 0
    ) {
      return NextResponse.json({ error: 'empty_quote' }, { status: 400 })
    }
    await prisma.quote.update({
      where: { id: quoteId },
      data: {
        ...(Array.isArray(body.imageUrls) ? { imageUrl: images[0] || null } : {}),
        links: mergedLinks as unknown as Prisma.InputJsonValue,
        ...(body.clearText === true ? { text: '' } : {}),
      },
    })
    invalidateOldeFeedCatalog()
    return NextResponse.json({
      ok: true,
      imageUrls: images,
      embedUrls: embeds,
      passages,
    })
  }

  const rawText = typeof body.text === 'string' ? body.text.trim().slice(0, QUOTE_TEXT_MAX) : ''
  const existingLinks = parseOldeLinks(quote.links)
  const requestedGallery = Array.isArray(body.imageUrls)
    ? [
        ...new Set(
          body.imageUrls
            .filter((value): value is string => typeof value === 'string')
            .map(value => value.trim())
            .filter(Boolean),
        ),
      ]
    : undefined
  const nextImageUrlRaw = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : undefined
  // A picture or links entry may run captionless; a text entry cannot run empty.
  const willHavePicture =
    (requestedGallery ? requestedGallery.length > 0 : Boolean(quote.imageUrl)) ||
    Boolean(nextImageUrlRaw)
  if (!rawText && !willHavePicture && !existingLinks.length) {
    return NextResponse.json({ error: 'empty_quote' }, { status: 400 })
  }

  // Rule one — URLs never pass through the librarian. New ones (from the
  // passage or the remark) unfurl and join the link list; the prose
  // continues below without them.
  let text = rawText
  let comment = typeof body.comment === 'string'
    ? body.comment.trim().slice(0, QUOTE_TEXT_MAX)
    : quote.comment ?? ''
  let mergedLinks = existingLinks
  const liftUrls = async (prose: string) => {
    if (!extractOldeUrls(prose).length) return prose
    try {
      const fresh = await resolveOldeLinks(prose)
      const additions = fresh.filter(f => !mergedLinks.some(e => e.url === f.url))
      if (additions.length) mergedLinks = [...mergedLinks, ...additions]
    } catch {
      // Unfurl can fail; still lift the raw URLs out of the prose.
    }
    return stripOldeUrls(prose)
  }
  text = await liftUrls(text)
  comment = await liftUrls(comment)
  // A quotation pasted into the remark on a media post still belongs in
  // the passage — that's the highlight card, not a caption.
  if (!text && looksLikeQuotedPassage(comment)) {
    text = comment
    comment = ''
  }
  const hasMedia =
    Boolean(quote.imageUrl) ||
    Boolean(requestedGallery?.length) ||
    mergedLinks.length > 0

  let posted = {
    text,
    comment,
    authorName: field(body.authorName, ATTRIBUTION_MAX),
    workTitle: field(body.workTitle, ATTRIBUTION_MAX),
    workKind: field(body.workKind, 24),
    workYear: field(body.workYear, OLDE_YEAR_MAX),
    citation: field(body.citation, QUOTE_CITATION_MAX),
  }

  // Rule two — changed prose gets sorted by the librarian: a quotation
  // (quote marks, inline source) files as the passage; the poster's own
  // words file as the remark. Unchanged prose is a manual correction pass —
  // the fields ship exactly as given. Short scraps on a media entry skip
  // the model: they are remarks by definition.
  const proseChanged = text !== (quote.text ?? '').trim()
  if (text && proseChanged) posted = applyOldeStatedAttribution(posted)
  if (text && proseChanged) {
    const quoted = looksLikeQuotedPassage(text)
    if (hasMedia && text.length < 10 && !quoted) {
      // A scrap beside a picture or link list is a remark by definition.
      posted = { ...posted, text: '', comment: posted.comment || text }
    } else if (shouldRunQuoteIntake(posted) || hasMedia) {
      try {
        const intake = await runQuoteIntake({
          text,
          authorName: posted.authorName,
          workTitle: posted.workTitle,
          userId: viewer.id,
          mediaAnchored: hasMedia && !quoted,
        })
        if (intake) {
          const merged = mergeQuoteIntake(posted, intake)
          posted = hasMedia
            ? { ...posted, ...merged, ...fileMediaAnchoredProse(text, intake, posted.comment) }
            : { ...posted, ...merged }
        } else if (hasMedia) {
          posted = { ...posted, ...fileMediaAnchoredProse(text, null, posted.comment) }
        }
      } catch {
        if (hasMedia) posted = { ...posted, ...fileMediaAnchoredProse(text, null, posted.comment) }
      }
    }
    posted = applyOldeStatedAttribution(posted)
  }

  const { authorId, workId } = await resolveAttribution({
    authorName: posted.authorName,
    workTitle: posted.workTitle,
    workKind: posted.workKind,
    workYear: posted.workYear,
  })

  const targetWork = workId
    ? await prisma.quoteWork.findUnique({ where: { id: workId }, select: { imageUrl: true } })
    : null

  // Category override: a valid kind pins the entry to that filter bucket;
  // anything else (Auto) clears the pin so the content sniff decides again.
  const kindRaw = typeof body.kind === 'string' ? body.kind.trim().toLowerCase() : ''
  const kindOverride = isOldeKind(kindRaw) ? kindRaw : null

  let nextOwner: { userId: string; userProfileId: number } | undefined
  const postAsRaw = typeof body.postAs === 'string' ? body.postAs.trim() : ''
  if (postAsRaw) {
    const postAs = canonicalOldeQueuePostAs(postAsRaw)
    if (!postAs) {
      return NextResponse.json({ error: 'bad_poster' }, { status: 400 })
    }
    const admin = await getArtifactAdminActor()
    if (!admin) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 })
    }
    const profile = await prisma.userProfile.findFirst({
      where: { OR: oldeProfileSlugWhere(postAs) },
      select: { id: true, userId: true },
    })
    if (!profile?.userId) {
      return NextResponse.json({ error: 'missing_profile' }, { status: 400 })
    }
    nextOwner = { userId: profile.userId, userProfileId: profile.id }
  }

  const nextWorkImage = typeof body.workImageUrl === 'string' ? body.workImageUrl.trim() : undefined
  // New pictures must be ours. Covers already on the quote or the target work
  // (Wikipedia / Open Library hunts) may stay — compare loosely so utm params
  // on hunt URLs do not block a text-only emend.
  const storedImages = [
    quote.imageUrl,
    quote.work?.imageUrl,
    targetWork?.imageUrl,
    ...existingLinks.filter(link => isOldeImageUrl(link.url)).map(link => link.url),
  ]
  const gallery = requestedGallery
  if (gallery) {
    mergedLinks = mergeOldePictureLinks(mergedLinks, gallery, oldeQuotePictures(quote))
  }
  const nextImageUrl =
    gallery !== undefined ? gallery[0] || '' : nextImageUrlRaw
  if (gallery) {
    for (const url of gallery) {
      if (!oldeAllowedImageUrl(url, storedImages)) {
        return NextResponse.json({ error: 'bad_image' }, { status: 400 })
      }
    }
  }
  if (nextImageUrl !== undefined && nextImageUrl && !oldeAllowedImageUrl(nextImageUrl, storedImages)) {
    return NextResponse.json({ error: 'bad_image' }, { status: 400 })
  }
  if (nextWorkImage !== undefined && nextWorkImage && !oldeAllowedImageUrl(nextWorkImage, storedImages)) {
    return NextResponse.json({ error: 'bad_image' }, { status: 400 })
  }

  const linksChanged =
    mergedLinks.length !== existingLinks.length ||
    mergedLinks.some((link, index) => link.url !== existingLinks[index]?.url)

  const leadImage =
    nextImageUrl !== undefined ? nextImageUrl : (quote.imageUrl ?? '')
  if (!posted.text && !leadImage && !mergedLinks.length && !posted.comment) {
    return NextResponse.json({ error: 'empty_quote' }, { status: 400 })
  }

  await prisma.quote.update({
    where: { id: quoteId },
    data: {
      text: posted.text,
      comment: posted.comment || null,
      citation: posted.citation || null,
      kind: kindOverride,
      ...(nextImageUrl !== undefined ? { imageUrl: nextImageUrl || null } : {}),
      ...(linksChanged ? { links: mergedLinks as unknown as Prisma.InputJsonValue } : {}),
      ...(nextOwner
        ? { userId: nextOwner.userId, userProfileId: nextOwner.userProfileId }
        : {}),
      authorId,
      workId,
    },
  })

  if (workId && nextWorkImage !== undefined) {
    await prisma.quoteWork.update({
      where: { id: workId },
      data: { imageUrl: nextWorkImage || null },
    })
  } else if (workId && nextImageUrl) {
    // A picture entry's image is the work — keep the cover in step.
    await prisma.quoteWork.update({
      where: { id: workId },
      data: { imageUrl: nextImageUrl },
    })
  }

  // An emendation may point at a brand-new source — hunt its imagery too.
  try {
    await ensureQuoteImages({ authorId, workId })
  } catch {
    // Cover hunt is best-effort; the correction already landed.
  }

  invalidateOldeFeedCatalog()
  return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[PATCH /api/quotes/[id]]', error)
    return NextResponse.json({ error: 'server_error' }, { status: 500 })
  }
}

/** DELETE /api/quotes/[id] — remove your own quote (admins may remove any). */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const viewer = await getArtifactUser()
  if (!viewer?.email) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  const { id } = await params
  const quoteId = Number.parseInt(id, 10)
  if (!Number.isFinite(quoteId)) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const quote = await prisma.quote.findUnique({ where: { id: quoteId } })
  if (!quote) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  if (quote.userId !== viewer.id && !isSiteAdmin(viewer)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  await markQueueClaimsDeleted(quoteId)
  await prisma.quote.delete({ where: { id: quoteId } })
  invalidateOldeFeedCatalog()
  return NextResponse.json({ ok: true })
}
