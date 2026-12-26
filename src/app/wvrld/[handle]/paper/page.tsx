import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'
import { oldeBannerSrc, oldeAvatarSrc, oldePageView } from '@/lib/oldeTech'
import QuoteComposer from '../../QuoteComposer'
import OldeFeedTabs from '../../OldeFeedTabs'
import OldeCloudNav from '../../OldeCloudNav'
import OldePage from '../../OldePage'
import OldePaper, { type OldePaperSection } from '../../OldePaper'
import { oldePaperItem, type OldePaperItem } from '@/lib/oldePaper'
import { oldeFolderHref } from '@/lib/oldeDeskSlugs'
import {
  oldeProfilePath,
  oldeFolderHidden,
  oldeFolderWallCrops,
  oldeFolderWalls,
  oldeAvatarCrops,
  canonicalOldeAiHandle,
  oldeProfileHandle,
  oldeProfileSlugWhere,
  oldeAspectArt,
  oldeAspectByHandle,
  type OldeFilterState,
} from '@/lib/oldeTechShared'
import { OLDE_TOP_FIVE_CARD_ORDER } from '@/lib/oldeTopFive'
import { deriveOldeFeedQuery, oldeFeedBasisFromUrl } from '@/lib/oldeFeedPage'
import { loadOldeFeedPage } from '@/lib/oldeFeedLoad'
import { resolveOldeHighlight } from '../../oldeHighlight'

export const dynamic = 'force-dynamic'

/** Five lines a topic. A few spares stand in for posts with nothing to title. */
const PAPER_LINES = 5
const PAPER_PAGE = 8
/** Folders the paper skips. */
const PAPER_LEAVES_OUT = new Set<string>(['tweets', 'instagram'])

/**
 * The plain dashboard: three columns of text lists. /{handle}/paper
 */
export default async function OldePaperPage({
  params,
}: {
  params: Promise<{ handle: string }>
}) {
  const { handle: rawHandle } = await params
  const requested = decodeURIComponent(rawHandle).toLowerCase()
  const handle = canonicalOldeAiHandle(requested) ?? requested

  const profile = await prisma.userProfile.findFirst({
    where: { OR: oldeProfileSlugWhere(handle) },
  })
  if (!profile) notFound()

  const viewer = await getArtifactUser()
  const isMember = Boolean(viewer?.email && viewer?.profile)
  const viewerId = isMember ? viewer!.id : null
  const displayHandle = oldeProfileHandle(profile)
  const basePath = oldeProfilePath(displayHandle)
  const hidden = new Set<string>(oldeFolderHidden(profile))

  const pages = await Promise.all(
    OLDE_TOP_FIVE_CARD_ORDER.map(kind => {
      const basis = oldeFeedBasisFromUrl({
        scope: 'profile',
        profileId: profile.id,
        view: 'mosaic',
        mix: false,
        kind: [kind],
        src: [],
        era: [],
        tab: null,
        sort: 'recent',
        seed: 0,
      })
      const query = deriveOldeFeedQuery(basis, {
        view: 'mosaic',
        feed: kind,
        source: null,
        member: null,
      })
      return loadOldeFeedPage({ ...query, pageSize: PAPER_PAGE }, viewerId)
    }),
  )

  const index = pages[0]
  const counts = index?.kindCounts ?? {}
  const drafts = await Promise.all(
    OLDE_TOP_FIVE_CARD_ORDER.map(async (kind, order): Promise<OldePaperSection | null> => {
      if (hidden.has(kind) || PAPER_LEAVES_OUT.has(kind)) return null
      const page = pages[order]
      const liked = new Set(page.likedIds)
      const quotes = page.groups.flatMap(group => (group.move ? [] : [group.root]))
      const listed = (await Promise.all(quotes.map(quote => oldePaperItem(kind, quote, liked))))
        .filter((item): item is OldePaperItem => Boolean(item))
      if (!listed.length) return null
      // The lead is the newest line that has a picture.
      const lead = listed.findIndex(item => item.image)
      const items = (lead > 0 ? [listed[lead], ...listed.slice(0, lead), ...listed.slice(lead + 1)] : listed)
        .slice(0, PAPER_LINES)
      return {
        kind,
        href: oldeFolderHref(basePath, [kind]),
        total: kind === 'amazon' ? (counts.amazon ?? 0) + (counts.words ?? 0) : counts[kind] ?? items.length,
        items,
      }
    }),
  )
  const sections = drafts.filter((section): section is OldePaperSection => Boolean(section))
  const newest = sections
    .flatMap(section => section.items)
    .reduce<OldePaperItem | null>((best, item) => (!best || item.datetime > best.datetime ? item : best), null)

  const house = await prisma.userProfile.findUnique({
    where: { id: 1 },
    select: { imageHistory: true },
  })
  const radioAspect = oldeAspectByHandle(displayHandle)
  const radioArt = radioAspect ? oldeAspectArt(profile, radioAspect.id, house) : undefined
  const ownerName = profile.title?.trim() && profile.title.trim().toLowerCase() !== displayHandle
    ? profile.title.trim()
    : `${displayHandle.charAt(0).toUpperCase()}${displayHandle.slice(1)}`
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

  const view = await oldePageView(undefined)
  const filterState: OldeFilterState = {
    tab: undefined,
    kind: [],
    src: [],
    era: [],
    sort: 'recent',
    view,
  }

  return (
    <OldePage
      view={view}
      sinceId={index?.newestId ?? 0}
      overlay={
        <OldeCloudNav
          accessLocked={!isMember}
          composer={
            <QuoteComposer
              accessLocked={!isMember}
              viewerHandle={viewer?.profile ? oldeProfileHandle(viewer.profile) : null}
              viewerName={viewer?.profile?.title ?? null}
              viewerBanner={oldeBannerSrc(viewer?.profile)}
            />
          }
          folders={
            <OldeFeedTabs
              basePath={basePath}
              state={filterState}
              counts={index?.kindCounts ?? {}}
              updated={index?.kindUpdated ?? {}}
              accent={resolveOldeHighlight(profile).bg}
              walls={oldeFolderWalls(profile)}
              wallCrops={oldeFolderWallCrops(profile)}
              hidden={oldeFolderHidden(profile)}
              tools={false}
              variant="mega"
              allFace={allFace}
              allName={ownerName}
              allAspect={allAspect}
              profileCard={{
                profileId: profile.id,
                handle: displayHandle,
                name: profile.title ?? null,
                description: profile.description ?? null,
                website: profile.website ?? null,
                location: profile.location ?? null,
                items: index?.total ?? 0,
                generation: profile.generation ?? null,
              }}
            />
          }
        />
      }
    >
      <div className="olde-feed">
        <OldePaper
          owner={ownerName}
          edition={newest ? { when: newest.when, datetime: newest.datetime } : null}
          sections={sections}
          canAct={isMember}
        />
      </div>
    </OldePage>
  )
}
