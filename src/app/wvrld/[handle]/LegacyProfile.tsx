import { notFound, redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import {
  oldeBannerSrc,
  oldeAvatarSrc,
  oldePageView,
  oldeIndexOpen,
} from '@/lib/oldeTech'
import QuoteComposer from '../QuoteComposer'
import OldeFeedTabs from '../OldeFeedTabs'
import OldeCloudNav from '../OldeCloudNav'
import OldePagedFeed from '../OldePagedFeed'
import OldePage from '../OldePage'
import {
  oldeProfilePath,
  oldeFolderHidden,
  oldeFolderWallCrops,
  oldeFolderWalls,
  oldeAvatarCrops,
  oldeParseFilterList,
  oldeParseTab,
  oldeParseSort,
  oldeImagesOnly,
  oldeViewKinds,
  canonicalOldeAiHandle,
  oldeProfileHandle,
  oldeProfileSlugWhere,
  oldeAspectArt,
  oldeAspectByHandle,
  oldeFilterQuery,
  type OldeFilterState,
} from '@/lib/oldeTechShared'
import { oldeDockKindOrder, oldeMosaicQueryKinds } from '@/lib/oldeLinks'
import { oldeFolderHref } from '@/lib/oldeDeskSlugs'
import { oldeFindDeskFromKinds } from '@/lib/oldeFindShared'
import { deriveOldeFeedQuery, oldeFeedBasisFromUrl } from '@/lib/oldeFeedPage'
import { loadOldeFeedPage } from '@/lib/oldeFeedLoad'
import { resolveOldeHighlight } from '../oldeHighlight'

/**
 * A member's page: their face over a row of folders, then the folder's
 * grid. It opens on their newest folder; `?all=1` is the mash.
 */
export default async function LegacyProfile({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string }>
  searchParams: Promise<{ tab?: string; kind?: string; src?: string; era?: string; sort?: string; view?: string; all?: string }>
}) {
  const { handle: rawHandle } = await params
  const { tab, kind, src, era, sort: sortRaw, view: viewRaw, all: allRaw } = await searchParams
  const requested = decodeURIComponent(rawHandle).toLowerCase()
  const handle = canonicalOldeAiHandle(requested) ?? requested

  const profile = await prisma.userProfile.findFirst({
    where: { OR: oldeProfileSlugWhere(handle) },
  })
  if (!profile) notFound()

  const viewer = await getArtifactUser()
  const isMember = Boolean(viewer?.email && viewer?.profile)
  const admin = isSiteAdmin(viewer)

  const displayHandle = oldeProfileHandle(profile)
  const house = await prisma.userProfile.findUnique({
    where: { id: 1 },
    select: { imageHistory: true },
  })
  const radioAspect = oldeAspectByHandle(displayHandle)
  const radioArt = radioAspect ? oldeAspectArt(profile, radioAspect.id, house) : undefined
  // Header index filters: Type / Sources / Years narrow the record in place.
  // Options are computed from EVERYTHING so unselected ones stay clickable.
  const kindSel = oldeParseFilterList(kind)
  const srcSel = oldeParseFilterList(src)
  const eraSel = oldeParseFilterList(era)
  const sort = oldeParseSort(sortRaw)
  const view = await oldePageView(viewRaw)
  const mix = allRaw === '1' || allRaw === 'true'
  const state: OldeFilterState = {
    tab: oldeParseTab(tab),
    kind: kindSel,
    src: srcSel,
    era: eraSel,
    sort,
    view,
  }
  const filterState: OldeFilterState =
    view === 'mosaic' && !mix
      ? { ...state, kind: oldeMosaicQueryKinds(kindSel) }
      : state
  const basis = oldeFeedBasisFromUrl({
    scope: 'profile',
    profileId: profile.id,
    view,
    mix,
    kind: kindSel,
    src: srcSel,
    era: eraSel,
    tab: state.tab ?? null,
    sort,
    seed: sort === 'random' ? Math.floor(Math.random() * 1_000_000_000) + 1 : 0,
  })
  const viewerId = isMember ? viewer!.id : null
  const feedPage = await loadOldeFeedPage(
    deriveOldeFeedQuery(basis, {
      view,
      feed: basis.feed,
      source: basis.source,
      member: basis.member,
    }),
    viewerId,
  )

  const basePath = oldeProfilePath(displayHandle)
  // The profile opens on its newest folder. The heartbeat opens ?all=1.
  if (!kindSel.length && !mix) {
    const hidden = new Set<string>(oldeFolderHidden(profile))
    const order = oldeDockKindOrder(feedPage.kindCounts, feedPage.kindUpdated)
    const first = order.find(kind => !hidden.has(kind) && feedPage.kindUpdated[kind] != null)
      ?? order.find(kind => !hidden.has(kind))
    if (first) {
      redirect(oldeFolderHref(basePath, [first], oldeFilterQuery({ ...filterState, kind: [] })))
    }
  }

  // The meta index starts folded unless one of its filters is picked.
  const indexOpen = await oldeIndexOpen(Boolean(srcSel.length || eraSel.length))

  // An Images-only pick reads as the masonry gallery, not a ledger stack.
  const galleryOnly = oldeImagesOnly(state)
  const findDesk = oldeFindDeskFromKinds(oldeViewKinds(state))

  const profileFace = profile.avatarUrl
  const allFace = radioAspect
    ? null
    : {
        src: oldeAvatarSrc(profile),
        crop: profileFace ? oldeAvatarCrops(profile)[profileFace] ?? null : null,
      }
  const allAspect = radioAspect
    ? {
        id: radioAspect.id,
        color: radioAspect.color,
        colorTo: radioAspect.colorTo,
        src: radioArt?.src ?? null,
        crop: radioArt?.crop ?? null,
      }
    : null

  return (
    <OldePage
      view={view}
      mix={mix}
      sinceId={feedPage.newestId}
      overlay={
        <OldeCloudNav
          indexOpen={indexOpen}
          accessLocked={!isMember}
          composer={
            <QuoteComposer
              accessLocked={!isMember}
              viewerHandle={
                viewer?.profile ? oldeProfileHandle(viewer.profile) : null
              }
              viewerName={viewer?.profile?.title ?? null}
              viewerBanner={oldeBannerSrc(viewer?.profile)}
              mode={findDesk ? 'link' : undefined}
              findDesk={findDesk}
            />
          }
          folders={
            <OldeFeedTabs
              basePath={basePath}
              state={filterState}
              counts={feedPage.kindCounts}
              updated={feedPage.kindUpdated}
              accent={resolveOldeHighlight(profile).bg}
              walls={oldeFolderWalls(profile)}
              wallCrops={oldeFolderWallCrops(profile)}
              hidden={oldeFolderHidden(profile)}
              tools={false}
              variant="mega"
              mix={mix}
              allFace={allFace}
              allName={
                profile.title?.trim() && profile.title.trim().toLowerCase() !== displayHandle
                  ? profile.title.trim()
                  : `${displayHandle.charAt(0).toUpperCase()}${displayHandle.slice(1)}`
              }
              allAspect={allAspect}
              profileCard={{
                profileId: profile.id,
                handle: displayHandle,
                name: profile.title ?? null,
                description: profile.description ?? null,
                website: profile.website ?? null,
                location: profile.location ?? null,
                items: feedPage.total,
                generation: profile.generation ?? null,
              }}
              sources={feedPage.sources.map(s => ({
                href: `${basePath}${oldeFilterQuery({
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
            handle: viewer?.profile ? oldeProfileHandle(viewer.profile) : null,
            name: viewer?.profile?.title ?? null,
          }}
          galleryOnly={galleryOnly}
          blank="Nothing copied out yet."
          filtered="Nothing on this page under those picks."
          canArrange={Boolean(isMember && viewer && (viewer.id === profile.userId || admin))}
        />
    </OldePage>
  )
}
