import { prisma } from '@/lib/prisma'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import {
  oldeBannerSrc,
  oldeParseFilterList,
  oldeParseTab,
  oldeParseSort,
  oldePageView,
  oldeIndexOpen,
  oldeImagesOnly,
  oldeViewKinds,
  oldeProfileHandle,
  oldeFilterQuery,
  type OldeFilterState,
} from '@/lib/oldeTech'
import { oldeFolderHidden, oldeFolderWallCrops, oldeFolderWalls } from '@/lib/oldeTechShared'
import { oldeMosaicQueryKinds } from '@/lib/oldeLinks'
import { deriveOldeFeedQuery, oldeFeedBasisFromUrl } from '@/lib/oldeFeedPage'
import { loadOldeFeedPage } from '@/lib/oldeFeedLoad'
import { oldeFindDeskFromKinds } from '@/lib/oldeFindShared'
import QuoteComposer from '../QuoteComposer'
import OldeFeedTabs from '../OldeFeedTabs'
import OldeCloudNav from '../OldeCloudNav'
import OldePagedFeed from '../OldePagedFeed'
import OldePage from '../OldePage'
/**
 * The site-wide folder mosaic from before the shelf. Still serves the
 * folders the shelf does not list (`/x`, `/instagram`, `/jpg`…).
 */
export default async function LegacyHome({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; kind?: string; src?: string; member?: string; era?: string; sort?: string; view?: string }>
}) {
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
  const viewer = await getArtifactUser()
  const isMember = Boolean(viewer?.email && viewer?.profile)
  const admin = isSiteAdmin(viewer)

  // The meta index starts folded unless one of its filters is picked.
  const indexOpen = await oldeIndexOpen(Boolean(srcSel.length || memberSel.length || eraSel.length))

  // The house identity is WVRLD's (profile id 1) — its avatar, name,
  // and folder walls head the front page. Member settings never leak
  // onto this desk (and house walls never leak onto a member's).
  const house = await prisma.userProfile.findUnique({ where: { id: 1 } })
  const basis = oldeFeedBasisFromUrl({
    scope: 'home',
    view,
    kind: kindSel,
    src: srcSel,
    member: memberSel,
    era: eraSel,
    tab: state.tab ?? null,
    sort,
    seed: sort === 'random' ? Math.floor(Math.random() * 1_000_000_000) + 1 : 0,
  })
  const feedPage = await loadOldeFeedPage(
    deriveOldeFeedQuery(basis, {
      view,
      feed: basis.feed,
      source: basis.source,
      member: basis.member,
    }),
    isMember ? viewer!.id : null,
  )

  const viewerProfile = viewer?.profile ?? null
  const viewerHandle = viewerProfile ? oldeProfileHandle(viewerProfile) : null

  // An Images-only pick reads as the masonry gallery, not a ledger stack.
  const galleryOnly = oldeImagesOnly(state)
  const viewKinds = oldeViewKinds(state)
  const composerMode =
    galleryOnly
      ? 'image'
      : viewKinds.length === 1
          && ['video', 'music', 'tweets', 'chat', 'pdf', 'gif', 'amazon', 'instagram', 'wikipedia', 'websites', 'radio'].includes(
            viewKinds[0],
          )
        ? 'link'
        : 'text'

  const walls = oldeFolderWalls(house)
  const wallCrops = oldeFolderWallCrops(house)
  const hidden = oldeFolderHidden(house)
  return (
    <OldePage
      view={view}
      sinceId={feedPage.newestId}
      overlay={
        <OldeCloudNav
          indexOpen={indexOpen}
          accessLocked={!isMember}
          composer={
            <QuoteComposer
              accessLocked={!isMember}
              viewerHandle={viewerHandle}
              viewerName={viewerProfile?.title ?? null}
              viewerBanner={oldeBannerSrc(viewerProfile)}
              mode={composerMode}
              findDesk={oldeFindDeskFromKinds(viewKinds)}
            />
          }
          folders={
            <OldeFeedTabs
              basePath="/"
              state={filterState}
              counts={feedPage.kindCounts}
              updated={feedPage.kindUpdated}
              walls={walls}
              wallCrops={wallCrops}
              hidden={hidden}
              tools={false}
              variant="mega"
              sources={feedPage.sources.map(s => ({
                href: `/${oldeFilterQuery({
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
      <OldePagedFeed
        basis={basis}
        groups={feedPage.groups}
        hasMore={feedPage.hasMore}
        likedIds={feedPage.likedIds}
        repostedIds={feedPage.repostedIds}
        total={feedPage.total}
        viewer={{
          id: isMember ? viewer!.id : null,
          admin,
          canAct: isMember,
          handle: viewerHandle,
          name: viewerProfile?.title ?? null,
        }}
        galleryOnly={galleryOnly}
        blank="The record is blank. Be the first to copy something out."
        filtered="Nothing in the record under those picks."
      />
    </OldePage>
  )
}
