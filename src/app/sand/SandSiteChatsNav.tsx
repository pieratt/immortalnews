import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'
import {
  isChatFirstSlug,
  orderArtifactsByPostTimestamp,
  shortTimeAgo,
} from '@/lib/artifactFeed'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { personalityAura } from '@/lib/personalityAura'
import {
  ARTIFACT_TYPE_LABELS,
  isArtifactPostType,
} from '@/lib/artifactTypes'
import { EMPTY_REACTIONS, artifactReactionCounts } from '@/lib/sandReactions'
import FeedRow from './FeedRow'
import NavListPager from './NavListPager'
import SandNavLinks, { type SandNavActive } from './SandNavLinks'
import { loadSandNavCounts } from './sandNavCounts'

/**
 * Shared left column for site pages (Activity / Members / Bookmarks):
 * nav links + the same recent-chats list as the front page.
 */
export default async function SandSiteChatsNav({
  active,
}: {
  active: SandNavActive
}) {
  const viewer = await getArtifactUser()
  const [rawArtifacts, navCounts] = await Promise.all([
    prisma.artifact.findMany({
      where: {
        visibility: 'public',
        publishedRevisionId: { not: null },
        hiddenFromHome: false,
      },
      orderBy: { updatedAt: 'desc' },
      take: 80,
      select: {
        id: true,
        title: true,
        slug: true,
        type: true,
        updatedAt: true,
        userId: true,
        userProfileId: true,
        hiddenFromHome: true,
        userProfile: {
          select: {
            username: true,
            slug: true,
            avatarUrl: true,
          },
        },
      },
    }),
    loadSandNavCounts(),
  ])
  const artifacts = await orderArtifactsByPostTimestamp(rawArtifacts)
  const reactionMap = await artifactReactionCounts(
    artifacts.map(thing => thing.id),
    viewer?.id,
  )
  const privileged = viewer?.role === 'owner'
    || viewer?.role === 'admin'
    || (viewer?.profile?.slug || viewer?.profile?.username || '').toLowerCase() === 'pieratt'

  return (
    <>
      <SandNavLinks
        active={active}
        counts={navCounts}
        homeBrand="wordmark"
      />
      <NavListPager label="Chats" ariaLabel="Latest public chats">
        {artifacts.map(thing => {
          const isChat = isChatFirstSlug(thing.slug)
          const postType = isArtifactPostType(thing.type)
            ? thing.type
            : isChat ? 'text' : null
          const kindLabel = postType ? ARTIFACT_TYPE_LABELS[postType] : 'Vibe'
          const thingHref = `${WWWISH_PREFIX}/${thing.userProfile.slug}/${thing.slug}${postType !== 'text'
            ? '?object=1'
            : ''}`
          return (
            <FeedRow
              key={thing.id}
              href={thingHref}
              profileHref={`${WWWISH_PREFIX}/${thing.userProfile.slug}`}
              title={thing.title}
              kindLabel={kindLabel}
              postType={postType}
              username={thing.userProfile.username}
              when={shortTimeAgo(thing.feedTimestamp)}
              artifactId={thing.id}
              canDelete={Boolean(viewer && (privileged || thing.userId === viewer.id))}
              canHide={Boolean(viewer && privileged)}
              hiddenFromHome={thing.hiddenFromHome}
              reactions={reactionMap.get(thing.id) || EMPTY_REACTIONS}
              avatar={(
                <span
                  className="public-feed-avatar"
                  aria-hidden="true"
                  style={{ background: personalityAura(thing.userProfile.slug || thing.userProfile.username) }}
                >
                  {thing.userProfile.avatarUrl && (
                    <img
                      src={getOptimizedAvatarUrl(thing.userProfile.avatarUrl, 'small') || thing.userProfile.avatarUrl}
                      alt=""
                      loading="lazy"
                    />
                  )}
                </span>
              )}
            />
          )
        })}
      </NavListPager>
    </>
  )
}
