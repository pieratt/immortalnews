import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getArtifactAdminActor } from '@/lib/artifactAuth'
import {
  viewerLikedQuoteIds,
  viewerRepostedQuoteIds,
  oldeBannerSrc,
  oldeAvatarSrc,
  oldeAvatarCropStyle,
  oldeWhen,
  oldeParseFilterList,
  oldeParseTab,
  oldeParseSort,
  oldePageView,
  oldeIndexOpen,
  oldeShuffle,
  oldeRowMatches,
  oldeEra,
  oldeImagesOnly,
  oldeViewKinds,
  oldeThreadGroups,
  oldeNewestQuoteId,
  oldeProfileHandle,
  oldeFilterQuery,
  type OldeFilterState,
  type OldeFilterRow,
} from '@/lib/oldeTech'
import {
  oldeAvatarCrops,
  oldeFolderHidden,
  oldeFolderWallCrops,
  oldeFolderWalls,
} from '@/lib/oldeTechShared'
import {
  OLDE_KINDS,
  oldeKind,
  oldeMosaicQueryKinds,
  oldeQuoteHasMosaicText,
  oldeQuoteIsMosaicVisual,
  oldeQuotePictures,
  oldePictureSourceUrl,
  oldeQuoteOutboundUrl,
  oldeQuoteSocialSource,
  oldeQuoteSourceCredit,
  oldeXUserAttrs,
  oldeTumblrAttrs,
} from '@/lib/oldeLinks'
import { QUEUE_SEED_TARGET, listQueueThreads } from '@/lib/archiveQueue'
import QuoteComposer from '../QuoteComposer'
import QuoteCard, { type QuoteWithRefs } from '../QuoteCard'
import OldeFeedTabs from '../OldeFeedTabs'
import OldeCloudNav from '../OldeCloudNav'
import OldeFeedPager from '../OldeFeedPager'
import OldeImageGrid, { type OldeImageItem } from '../OldeImageGrid'
import OldePage from '../OldePage'
import OldeRecordSwitch from '../OldeRecordSwitch'
import OldeQueueFill from '../OldeQueueFill'

export const dynamic = 'force-dynamic'

/**
 * Private waiting room: the same mosaic / folders / composer as `/`
 * and `/pieratt`. Archive radios file single tweets, Instagram,
 * YouTube, Kindle, and pictures. Post publishes as the signed-in admin.
 */
export default async function OldeQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; kind?: string; src?: string; member?: string; era?: string; sort?: string; view?: string }>
}) {
  const admin = await getArtifactAdminActor()
  if (!admin?.email || !admin.profile) notFound()

  const params = await searchParams
  const kindSel = oldeParseFilterList(params.kind)
  const srcSel = oldeParseFilterList(params.src)
  const memberSel = oldeParseFilterList(params.member)
  const eraSel = oldeParseFilterList(params.era)
  const sort = oldeParseSort(params.sort)
  const view = await oldePageView(params.view)
  const state: OldeFilterState = {
    tab: oldeParseTab(params.tab),
    kind: kindSel,
    src: srcSel,
    member: memberSel,
    era: eraSel,
    sort,
    view,
  }
  const filterState: OldeFilterState =
    view === 'mosaic' ? { ...state, kind: oldeMosaicQueryKinds(kindSel) } : state

  const indexOpen = await oldeIndexOpen(Boolean(srcSel.length || memberSel.length || eraSel.length))

  const [threads, house] = await Promise.all([
    listQueueThreads(),
    prisma.userProfile.findUnique({ where: { id: 1 } }),
  ])
  const quotes = threads.quotes

  const rowOf = (quote: QuoteWithRefs): OldeFilterRow => {
    const display = quote.repostOf ?? quote
    return {
      kind: oldeKind(display),
      src: oldeQuoteSourceCredit(display)?.slug ?? null,
      member: oldeProfileHandle(quote.userProfile),
      era: oldeEra(display.work?.year),
    }
  }
  const rows = quotes.map(rowOf)
  const filteredQuotes = quotes.filter((_, i) => oldeRowMatches(rows[i], filterState))

  const kindCounts: Partial<Record<(typeof OLDE_KINDS)[number], number>> = {}
  const srcCounts = new Map<string, { name: string; face: string; count: number }>()
  for (const [i, quote] of quotes.entries()) {
    const row = rows[i]
    const rowKind = row.kind as (typeof OLDE_KINDS)[number]
    kindCounts[rowKind] = (kindCounts[rowKind] ?? 0) + 1
    const display = quote.repostOf ?? quote
    const social = oldeQuoteSocialSource(display)
    if (!social) continue
    const bucket = srcCounts.get(social.slug)
    if (bucket) {
      bucket.count += 1
      if (!bucket.face && social.face) bucket.face = social.face
    } else {
      srcCounts.set(social.slug, {
        name: social.name,
        face: social.face,
        count: 1,
      })
    }
  }
  const srcOptions = [...srcCounts.entries()]
    .map(([slug, entry]) => ({ value: slug, label: entry.name, count: entry.count, face: entry.face }))
    .sort((a, b) => b.count - a.count)

  const displayIds = [...new Set(filteredQuotes.map(q => q.repostOfId ?? q.id))]
  const [likedIds, repostedIds] = await Promise.all([
    viewerLikedQuoteIds(admin.id, displayIds),
    viewerRepostedQuoteIds(admin.id, displayIds),
  ])

  const groups = oldeThreadGroups([...filteredQuotes, ...threads.replies.filter(reply =>
    filteredQuotes.some(quote => quote.id === reply.replyToId),
  )])
  const feedGroups = sort === 'random' ? oldeShuffle(groups) : groups

  const viewerHandle = oldeProfileHandle(admin.profile)
  const viewerName = admin.profile.title ?? null
  const viewerBanner = oldeBannerSrc(admin.profile)
  const queuePoster = {
    handle: viewerHandle,
    name: viewerName,
    src: oldeAvatarSrc(admin.profile),
    style: oldeAvatarCropStyle(admin.profile),
  }

  const galleryOnly = oldeImagesOnly(state)
  const imageEntries: OldeImageItem[] = []
  if (galleryOnly) {
    const seen = new Set<number>()
    for (const quote of filteredQuotes) {
      const display = quote.repostOf ?? quote
      const pictures = oldeQuotePictures(display)
      if (!pictures.length || seen.has(display.id)) continue
      seen.add(display.id)
      imageEntries.push({
        id: display.id,
        imageUrl: pictures[0],
        imageUrls: pictures,
        alt: display.author?.name || display.text || 'Picture entry',
        avatarSrc: queuePoster.src,
        avatarStyle: queuePoster.style,
        handle: queuePoster.handle,
        name: queuePoster.name,
        when: oldeWhen(new Date(display.createdAt)),
        canEdit: true,
        queueChoice: true,
        sourceHref: oldePictureSourceUrl(display, pictures[0]) ?? oldeQuoteOutboundUrl(display),
      })
    }
  }

  const viewKinds = oldeViewKinds(state)
  const composerMode =
    oldeImagesOnly(state)
      ? 'image'
      : viewKinds.length === 1
          && ['video', 'music', 'tweets', 'chat', 'pdf', 'gif', 'amazon', 'instagram', 'wikipedia', 'websites', 'radio'].includes(
            viewKinds[0],
          )
        ? 'link'
        : 'text'

  const card = (quote: QuoteWithRefs, inThread = false) => {
    const displayId = quote.repostOfId ?? quote.id
    return (
      <QuoteCard
        key={quote.id}
        quote={quote}
        likedByViewer={likedIds.has(displayId)}
        repostedByViewer={repostedIds.has(displayId)}
        canDelete
        viewerCanAct
        queueMode
        queuePoster={queuePoster}
        inThread={inThread}
        viewerHandle={viewerHandle}
        viewerName={viewerName}
        viewerBanner={viewerBanner}
      />
    )
  }

  const walls = oldeFolderWalls(house)
  const wallCrops = oldeFolderWallCrops(house)
  const hidden = oldeFolderHidden(house)
  const profileFace = admin.profile.avatarUrl
  const allFace = {
    src: oldeAvatarSrc(admin.profile),
    crop: profileFace ? oldeAvatarCrops(admin.profile)[profileFace] ?? null : null,
  }

  return (
    <OldePage
      view={view}
      sinceId={oldeNewestQuoteId(quotes)}
      fresh={false}
      overlay={
        <OldeCloudNav
          indexOpen={indexOpen}
          composer={
            <QuoteComposer
              viewerHandle={viewerHandle}
              viewerName={viewerName}
              viewerBanner={viewerBanner}
              mode={composerMode}
            />
          }
          folders={
            <OldeFeedTabs
              basePath="/queue"
              state={filterState}
              counts={kindCounts}
              walls={walls}
              wallCrops={wallCrops}
              hidden={hidden}
              tools={false}
              variant="mega"
              allFace={allFace}
              allName={
                viewerName?.trim() && viewerName.trim().toLowerCase() !== viewerHandle
                  ? viewerName.trim()
                  : `${viewerHandle.charAt(0).toUpperCase()}${viewerHandle.slice(1)}`
              }
              sources={srcOptions.map(s => ({
                href: `/queue${oldeFilterQuery({
                  ...filterState,
                  src: srcSel.includes(s.value) ? [] : [s.value],
                })}`,
                name: s.label,
                face: s.face,
                count: s.count,
                active: srcSel.includes(s.value),
              }))}
            />
          }
        />
      }
    >
      <OldeRecordSwitch
        galleryOnly={galleryOnly}
        images={
          <div className="olde-image-feed">
            <OldeImageGrid view={view} items={sort === 'random' ? oldeShuffle(imageEntries) : imageEntries} />
          </div>
        }
        feed={
          <div className="olde-feed">
            <OldeFeedPager
              view={view}
              pageSize={QUEUE_SEED_TARGET}
              empty={
                <p className="olde-empty">
                  {quotes.length === 0
                    ? 'No suggestions waiting.'
                    : 'Nothing in the queue under those picks.'}
                </p>
              }
            >
            {feedGroups.map(group => (
              <div
                key={group.root.id}
                className="olde-thread"
                data-olde-quote={group.root.id}
                data-olde-visual={oldeQuoteIsMosaicVisual(group.root.repostOf ?? group.root) ? '1' : '0'}
                data-olde-kind={oldeKind(group.root.repostOf ?? group.root)}
                data-olde-src={oldeQuoteSourceCredit(group.root.repostOf ?? group.root)?.slug}
                data-olde-member={oldeProfileHandle(group.root.userProfile)}
                data-olde-text={oldeQuoteHasMosaicText(group.root.repostOf ?? group.root) ? '1' : '0'}
                {...oldeXUserAttrs(group.root.repostOf ?? group.root)}
                {...oldeTumblrAttrs(group.root.repostOf ?? group.root)}
              >
                {card(group.root)}
                {group.replies.length > 0 && (
                  <div className="olde-thread-replies">
                    {group.replies.map(reply => card(reply, true))}
                  </div>
                )}
              </div>
            ))}
            </OldeFeedPager>
          </div>
        }
      />
      <OldeQueueFill pending={threads.quotes.length} seedTo={QUEUE_SEED_TARGET} />
    </OldePage>
  )
}
