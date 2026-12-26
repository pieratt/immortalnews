import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import {
  quoteInclude,
  viewerLikedQuoteIds,
  viewerRepostedQuoteIds,
  oldeBannerSrc,
  oldeAvatarSrc,
  oldeAvatarCropStyle,
  oldeWhen,
  oldeAuthorPath,
  oldeWorkPath,
  oldeProfilePath,
  oldeParseFilterList,
  oldeParseTab,
  oldeParseSort,
  oldePageView,
  oldeIndexOpen,
  oldeShuffle,
  oldeRowMatches,
  oldeRelevantValues,
  oldeEra,
  oldeEraLabel,
  oldeEraSortValue,
  formatOldeYear,
  oldeImagesOnly,
  oldeAuthorMedia,
  oldeAvatarCrops,
  oldeAvatarHistory,
  oldeBannerCrops,
  oldeBannerHistory,
  oldeDisplayBannerCrops,
  oldeDisplayBanners,
  oldeThreadGroups,
  oldeNewestQuoteId,
  oldeProfileHandle,
  oldePrefixedHandle,
  type OldeFilterState,
  type OldeFilterRow,
} from '@/lib/oldeTech'
import { OLDE_KINDS, oldeCollapseAmazonProducts, oldeKind, oldeQuoteHasMosaicText, oldeQuoteIsMosaicVisual, oldeQuotePictures, oldePictureSourceUrl, oldeQuoteOutboundUrl, oldeQuoteSourceCredit, oldeXUserAttrs, oldeTumblrAttrs } from '@/lib/oldeLinks'
import QuoteCard, { type QuoteWithRefs } from '../../QuoteCard'
import QuoteComposer from '../../QuoteComposer'
import OldeFilterSection from '../../OldeFilterSection'
import OldeSourceGrid from '../../OldeSourceGrid'
import OldeFeedTabs from '../../OldeFeedTabs'
import OldeDesk from '../../OldeDesk'
import OldeImageGrid from '../../OldeImageGrid'
import OldeFeedPager from '../../OldeFeedPager'
import OldePage from '../../OldePage'
import OldeRecordSwitch from '../../OldeRecordSwitch'
import OldeBannerCarousel from '../../OldeBannerCarousel'
import OldeAvatarCycle from '../../OldeAvatarCycle'
import OldeSettings from '../../OldeSettings'

export const dynamic = 'force-dynamic'

export default async function OldeAuthorPage({
  params,
  searchParams,
}: {
  params: Promise<{ author: string }>
  searchParams: Promise<{ tab?: string; kind?: string; member?: string; era?: string; sort?: string; view?: string }>
}) {
  const { author: rawSlug } = await params
  const { tab, kind, member, era, sort: sortRaw, view: viewRaw } = await searchParams
  const slug = decodeURIComponent(rawSlug).toLowerCase()

  const author = await prisma.quoteAuthor.findUnique({
    where: { slug },
    include: {
      works: {
        include: { _count: { select: { quotes: true } } },
        orderBy: { quotes: { _count: 'desc' } },
      },
    },
  })
  if (!author) notFound()

  const viewer = await getArtifactUser()
  const isMember = Boolean(viewer?.email && viewer?.profile)
  const admin = isSiteAdmin(viewer)

  const quotes = oldeCollapseAmazonProducts(await prisma.quote.findMany({
    where: { authorId: author.id, visibility: 'public' },
    include: quoteInclude,
    orderBy: { createdAt: 'desc' },
    take: 200,
  }))

  // Everyone who keeps this author on their page, weighted by frequency.
  const keeperGroups = await prisma.quote.groupBy({
    by: ['userProfileId'],
    where: { authorId: author.id, visibility: 'public' },
    _count: { _all: true },
  })
  const keeperProfiles = keeperGroups.length
    ? await prisma.userProfile.findMany({
        where: { id: { in: keeperGroups.map(g => g.userProfileId) } },
        select: { id: true, username: true, slug: true, title: true, avatarUrl: true },
      })
    : []
  const keepers = keeperGroups
    .map(group => ({
      profile: keeperProfiles.find(p => p.id === group.userProfileId),
      count: group._count._all,
    }))
    .filter((k): k is { profile: (typeof keeperProfiles)[number]; count: number } =>
      Boolean(k.profile),
    )
    .sort((a, b) => b.count - a.count)

  const quoteIds = quotes.map(q => q.id)
  const [likedIds, repostedIds] = await Promise.all([
    viewerLikedQuoteIds(isMember ? viewer!.id : null, quoteIds),
    viewerRepostedQuoteIds(isMember ? viewer!.id : null, quoteIds),
  ])
  const works = author.works.filter(w => w._count.quotes > 0)

  // Header index filters: Type / Posted By / Years narrow the record in
  // place; options are counted from everything so unselected ones stay
  // clickable.
  const kindSel = oldeParseFilterList(kind)
  const memberSel = oldeParseFilterList(member)
  const eraSel = oldeParseFilterList(era)
  const sort = oldeParseSort(sortRaw)
  const view = await oldePageView(viewRaw)
  const state: OldeFilterState = { tab: oldeParseTab(tab), kind: kindSel, member: memberSel, era: eraSel, sort, view }
  const indexOpen = await oldeIndexOpen(Boolean(memberSel.length || eraSel.length))

  const rowOf = (quote: QuoteWithRefs): OldeFilterRow => ({
    kind: oldeKind(quote),
    member: oldeProfileHandle(quote.userProfile),
    era: oldeEra(quote.work?.year),
  })
  const rows = quotes.map(rowOf)
  const filteredQuotes = quotes.filter((_, i) => oldeRowMatches(rows[i], state))

  const kindCounts: Partial<Record<(typeof OLDE_KINDS)[number], number>> = {}
  const eraCounts = new Map<string, number>()
  for (const row of rows) {
    const rowKind = row.kind as (typeof OLDE_KINDS)[number]
    kindCounts[rowKind] = (kindCounts[rowKind] ?? 0) + 1
    if (row.era) eraCounts.set(row.era, (eraCounts.get(row.era) ?? 0) + 1)
  }
  const memberOptions = keepers.map(({ profile, count }) => ({
    value: oldeProfileHandle(profile),
    label: oldePrefixedHandle(profile),
    count,
  }))
  const eraOptions = [...eraCounts.entries()]
    .map(([bucket, count]) => ({ value: bucket, label: oldeEraLabel(bucket), count }))
    .sort((a, b) => oldeEraSortValue(b.value) - oldeEraSortValue(a.value))

  const basePath = oldeAuthorPath(author.slug)
  const media = oldeAuthorMedia(author)

  // An Images-only pick reads as the masonry gallery, not a ledger stack.
  const galleryOnly = oldeImagesOnly(state)
  const imageEntries = galleryOnly
    ? filteredQuotes
        .map(quote => {
          const pictures = oldeQuotePictures(quote)
          if (!pictures.length) return null
          return {
            id: quote.id,
            imageUrl: pictures[0],
            imageUrls: pictures,
            alt: quote.work?.title || author.name,
            avatarSrc: oldeAvatarSrc(quote.userProfile),
            avatarStyle: oldeAvatarCropStyle(quote.userProfile),
            handle: oldeProfileHandle(quote.userProfile),
            name: quote.userProfile.title ?? null,
            when: oldeWhen(new Date(quote.createdAt)),
            canEdit: Boolean(isMember && viewer && (quote.userId === viewer.id || admin)),
            sourceHref: oldePictureSourceUrl(quote, pictures[0]) ?? oldeQuoteOutboundUrl(quote),
          }
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    : []

  const groups = oldeThreadGroups(filteredQuotes)
  const feedGroups = sort === 'random' ? oldeShuffle(groups) : groups

  const card = (quote: QuoteWithRefs, inThread = false) => (
    <QuoteCard
      key={quote.id}
      quote={quote}
      likedByViewer={likedIds.has(quote.id)}
      repostedByViewer={repostedIds.has(quote.id)}
      canDelete={isMember && (quote.userId === viewer!.id || admin)}
      viewerCanAct={isMember}
      inThread={inThread}
      viewerHandle={viewer?.profile ? oldeProfileHandle(viewer.profile) : null}
      viewerName={viewer?.profile?.title ?? null}
    />
  )

  return (
    <OldePage
      view={view}
      sinceId={oldeNewestQuoteId(quotes)}
      banner={
        <OldeBannerCarousel
          banners={oldeDisplayBanners(media)}
          crops={oldeDisplayBannerCrops(media)}
        />
      }
      desk={
        <OldeDesk
        indexOpen={indexOpen}
        lock="feed"
        composer={
          <QuoteComposer
            accessLocked={!isMember}
            viewerHandle={
              viewer?.profile ? oldeProfileHandle(viewer.profile) : null
            }
            viewerName={viewer?.profile?.title ?? null}
            viewerBanner={oldeBannerSrc(viewer?.profile)}
          />
        }
        settings={
          isMember ? (
            <OldeSettings
              scope="source"
              trigger="desk"
              handle={author.slug}
              name={author.name}
              avatarUrl={media.avatarUrl}
              avatarHistory={oldeAvatarHistory(media)}
              avatarCrops={oldeAvatarCrops(media)}
              bannerUrl={media.headerUrl}
              bannerHistory={oldeBannerHistory(media)}
              bannerCrops={oldeBannerCrops(media)}
            />
          ) : undefined
        }
        face={
          <OldeAvatarCycle
            handle={author.slug}
            avatars={oldeAvatarHistory(media)}
            crops={oldeAvatarCrops(media)}
            shape="lozenge"
          />
        }
        identity={
          <>
            <h1 className="olde-profile-name">{author.name}</h1>
            <p className="olde-profile-bio">
              {quotes.length === 1 ? '1 entry' : `${quotes.length} entries`}
              {works.length > 0 &&
                ` · ${works.length === 1 ? '1 work' : `${works.length} works`}`}
              {keepers.length > 0 &&
                ` · posted by ${keepers.length === 1 ? '1 member' : `${keepers.length} members`}`}
            </p>
          </>
        }
        index={
          <div className="olde-head-columns olde-tab-index">
            {works.length > 0 && (
              <section className="olde-sources olde-index-col-1" aria-label="Works">
                <div className="olde-section-head-row">
                  <h2 className="olde-section-head">Works</h2>
                </div>
                <ul className="olde-rail-list olde-profile-sources">
                  {works.map(work => (
                    <li key={work.id} className="olde-work-row">
                      <Link
                        href={oldeWorkPath(author.slug, work.slug)}
                        className="olde-rail-source-link olde-filter-toggle olde-work-row-link"
                      >
                        {work.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={work.imageUrl} alt="" className="olde-cover-thumb" />
                        ) : (
                          <span className="olde-cover-thumb olde-cover-thumb-empty" aria-hidden />
                        )}
                        {work.title}
                        {work.year != null ? ` (${formatOldeYear(work.year)})` : ''}
                      </Link>
                      <span className="olde-source-count">×{work._count.quotes}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <OldeFilterSection
              className={works.length > 0 ? 'olde-index-col-2' : 'olde-index-col-1'}
              title="Posted By"
              dim="member"
              options={memberOptions}
              basePath={basePath}
              state={state}
              relevantValues={oldeRelevantValues(rows, state, 'member')}
              limit={5}
            />
            <OldeFilterSection
              className={works.length > 0 ? 'olde-index-col-3' : 'olde-index-col-2'}
              title="Year"
              dim="era"
              options={eraOptions}
              basePath={basePath}
              state={state}
              relevantValues={oldeRelevantValues(rows, state, 'era')}
              limit={5}
            />
            <OldeSourceGrid
              items={keepers.map(({ profile }) => ({
                href: oldeProfilePath(oldeProfileHandle(profile)),
                name: profile.title || profile.username,
                face: oldeAvatarSrc(profile),
              }))}
            />
          </div>
        }
        folders={
          <OldeFeedTabs
            basePath={basePath}
            state={state}
            counts={kindCounts}
            tools={false}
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
              empty={<p className="olde-empty">Nothing here under those picks.</p>}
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
    </OldePage>
  )
}
