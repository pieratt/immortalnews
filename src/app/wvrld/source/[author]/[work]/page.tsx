import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import {
  quoteInclude,
  viewerLikedQuoteIds,
  viewerRepostedQuoteIds,
  oldeAuthorPath,
  oldeWorkPath,
  oldeProfilePath,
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
  oldeRelevantValues,
  oldeEra,
  oldeEraLabel,
  formatOldeYear,
  oldeImagesOnly,
  oldeThreadGroups,
  oldeNewestQuoteId,
  oldeProfileHandle,
  oldePrefixedHandle,
  type OldeFilterState,
  type OldeFilterRow,
} from '@/lib/oldeTech'
import { OLDE_KINDS, oldeCollapseAmazonProducts, oldeKind, oldeQuoteHasMosaicText, oldeQuoteIsMosaicVisual, oldeQuotePictures, oldePictureSourceUrl, oldeQuoteOutboundUrl, oldeQuoteSourceCredit, oldeXUserAttrs, oldeTumblrAttrs } from '@/lib/oldeLinks'
import QuoteCard, { type QuoteWithRefs } from '../../../QuoteCard'
import QuoteComposer from '../../../QuoteComposer'
import OldeFilterSection from '../../../OldeFilterSection'
import OldeSourceGrid from '../../../OldeSourceGrid'
import OldeFeedTabs from '../../../OldeFeedTabs'
import OldeDesk from '../../../OldeDesk'
import OldeImageGrid from '../../../OldeImageGrid'
import OldeFeedPager from '../../../OldeFeedPager'
import OldePage from '../../../OldePage'
import OldeRecordSwitch from '../../../OldeRecordSwitch'

export const dynamic = 'force-dynamic'

export default async function OldeWorkPage({
  params,
  searchParams,
}: {
  params: Promise<{ author: string; work: string }>
  searchParams: Promise<{ tab?: string; kind?: string; member?: string; era?: string; sort?: string; view?: string }>
}) {
  const { author: rawAuthor, work: rawWork } = await params
  const { tab, kind, member, era, sort: sortRaw, view: viewRaw } = await searchParams
  const authorSlug = decodeURIComponent(rawAuthor).toLowerCase()
  const workSlug = decodeURIComponent(rawWork).toLowerCase()

  const author = await prisma.quoteAuthor.findUnique({ where: { slug: authorSlug } })
  if (!author) notFound()

  const work = await prisma.quoteWork.findUnique({
    where: { authorId_slug: { authorId: author.id, slug: workSlug } },
  })
  if (!work) notFound()

  const viewer = await getArtifactUser()
  const isMember = Boolean(viewer?.email && viewer?.profile)
  const admin = isSiteAdmin(viewer)

  const quotes = oldeCollapseAmazonProducts(await prisma.quote.findMany({
    where: { workId: work.id, visibility: 'public' },
    include: quoteInclude,
    orderBy: { createdAt: 'desc' },
    take: 200,
  }))

  const quoteIds = quotes.map(q => q.id)
  const [likedIds, repostedIds] = await Promise.all([
    viewerLikedQuoteIds(isMember ? viewer!.id : null, quoteIds),
    viewerRepostedQuoteIds(isMember ? viewer!.id : null, quoteIds),
  ])

  // Everyone who keeps this work on their page, weighted by frequency.
  const keeperGroups = await prisma.quote.groupBy({
    by: ['userProfileId'],
    where: { workId: work.id, visibility: 'public' },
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

  // Header index filters: Type / Posted By / Years narrow the record.
  // Every quote here shares the work's own era.
  const kindSel = oldeParseFilterList(kind)
  const memberSel = oldeParseFilterList(member)
  const eraSel = oldeParseFilterList(era)
  const sort = oldeParseSort(sortRaw)
  const view = await oldePageView(viewRaw)
  const state: OldeFilterState = { tab: oldeParseTab(tab), kind: kindSel, member: memberSel, era: eraSel, sort, view }
  const indexOpen = await oldeIndexOpen(Boolean(memberSel.length || eraSel.length))

  const workEra = oldeEra(work.year)
  const rowOf = (quote: QuoteWithRefs): OldeFilterRow => ({
    kind: oldeKind(quote),
    member: oldeProfileHandle(quote.userProfile),
    era: workEra,
  })
  const rows = quotes.map(rowOf)
  const filteredQuotes = quotes.filter((_, i) => oldeRowMatches(rows[i], state))

  const kindCounts: Partial<Record<(typeof OLDE_KINDS)[number], number>> = {}
  for (const row of rows) {
    const rowKind = row.kind as (typeof OLDE_KINDS)[number]
    kindCounts[rowKind] = (kindCounts[rowKind] ?? 0) + 1
  }

  const memberOptions = keepers.map(({ profile, count }) => ({
    value: oldeProfileHandle(profile),
    label: oldePrefixedHandle(profile),
    count,
  }))
  const eraOptions = workEra ? [{ value: workEra, label: oldeEraLabel(workEra), count: quotes.length }] : []

  const basePath = oldeWorkPath(author.slug, work.slug)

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
            alt: work.title,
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
      desk={
        <OldeDesk
        indexOpen={indexOpen}
        lock="bare"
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
        face={
          work.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={work.imageUrl} alt="" className="olde-desk-cover" />
          ) : undefined
        }
        identity={
          <>
            <h1 className="olde-profile-name">{work.title}</h1>
            <p className="olde-profile-bio">
              {work.kind ? `${work.kind} by ` : 'by '}
              <Link href={oldeAuthorPath(author.slug)}>{author.name}</Link>
              {work.year != null ? ` · ${formatOldeYear(work.year)}` : ''}
              {` · ${quotes.length === 1 ? '1 entry' : `${quotes.length} entries`}`}
            </p>
          </>
        }
        index={
          <div className="olde-head-columns olde-tab-index">
            <OldeFilterSection
              className="olde-index-col-1"
              title="Posted By"
              dim="member"
              options={memberOptions}
              basePath={basePath}
              state={state}
              relevantValues={oldeRelevantValues(rows, state, 'member')}
              limit={5}
            />
            <OldeFilterSection
              className="olde-index-col-2"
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
