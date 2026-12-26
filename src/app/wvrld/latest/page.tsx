import { prisma } from '@/lib/prisma'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import {
  oldeBannerSrc,
  oldeParseFilterList,
  oldeParseTab,
  oldeParseSort,
  oldeProfileHandle,
  oldeFilterQuery,
  type OldeFilterState,
} from '@/lib/oldeTech'
import { oldeFolderHidden, oldeFolderWallCrops, oldeFolderWalls } from '@/lib/oldeTechShared'
import { deriveOldeFeedQuery, oldeFeedBasisFromUrl } from '@/lib/oldeFeedPage'
import { loadOldeFeedPage } from '@/lib/oldeFeedLoad'
import QuoteComposer from '../QuoteComposer'
import OldeFeedTabs from '../OldeFeedTabs'
import OldeCloudNav from '../OldeCloudNav'
import OldePagedFeed from '../OldePagedFeed'
import OldePage from '../OldePage'
export const dynamic = 'force-dynamic'

/**
 * Hidden mixed record. Newest first, one event per row. The square
 * preview stays the mosaic cell; the heartbeat left of the folders opens this URL.
 */
export default async function OldeAllPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; kind?: string; src?: string; member?: string; era?: string; sort?: string; view?: string }>
}) {
  const params = await searchParams
  const kindSel = oldeParseFilterList(params.kind)
  const srcSel = oldeParseFilterList(params.src)
  const memberSel = oldeParseFilterList(params.member)
  const eraSel = oldeParseFilterList(params.era)
  const state: OldeFilterState = {
    tab: oldeParseTab(params.tab),
    kind: kindSel,
    src: srcSel,
    member: memberSel,
    era: eraSel,
    sort: oldeParseSort(params.sort),
    view: 'mosaic',
  }

  const viewer = await getArtifactUser()
  const isMember = Boolean(viewer?.email && viewer?.profile)
  const admin = isSiteAdmin(viewer)
  const sort = oldeParseSort(params.sort)
  const house = await prisma.userProfile.findUnique({ where: { id: 1 } })
  const basis = oldeFeedBasisFromUrl({
    scope: 'latest',
    view: 'mosaic',
    mix: true,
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
      view: 'mosaic',
      feed: basis.feed,
      source: basis.source,
      member: basis.member,
    }),
    isMember ? viewer!.id : null,
  )
  const viewerProfile = viewer?.profile ?? null
  const viewerHandle = viewerProfile ? oldeProfileHandle(viewerProfile) : null

  return (
    <OldePage
      view="mosaic"
      mix
      sinceId={feedPage.newestId}
      overlay={
        <OldeCloudNav
          indexOpen={false}
          accessLocked={!isMember}
          composer={
            <QuoteComposer
              accessLocked={!isMember}
              viewerHandle={viewerHandle}
              viewerName={viewerProfile?.title ?? null}
              viewerBanner={oldeBannerSrc(viewerProfile)}
              mode="text"
            />
          }
          folders={
            <OldeFeedTabs
              basePath="/"
              state={state}
              counts={feedPage.kindCounts}
              updated={feedPage.kindUpdated}
              walls={oldeFolderWalls(house)}
              wallCrops={oldeFolderWallCrops(house)}
              hidden={oldeFolderHidden(house)}
              tools={false}
              variant="mega"
              mix
              sources={feedPage.sources.map(s => ({
                href: `/${oldeFilterQuery({
                  ...state,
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
        galleryOnly={false}
        blank="The record is blank. Be the first to copy something out."
        filtered="Nothing in the record yet."
      />
    </OldePage>
  )
}
