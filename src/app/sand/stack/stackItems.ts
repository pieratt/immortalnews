import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'
import { shortTimeAgo } from '@/lib/artifactFeed'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { defaultAvatarDataUri } from '@/lib/defaultAvatar'
import { personalityAura } from '@/lib/personalityAura'
import { ARTIFACT_TYPE_LABELS } from '@/lib/artifactTypes'
import { sandDisplayUsername } from '@/lib/siteProfile'
import { EMPTY_REACTIONS, artifactReactionCounts } from '@/lib/sandReactions'
import type { SandHomeCarouselItem } from '../SandHomeCarousel'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'

/**
 * Newest live public postcards (site-wide, or one maker's when
 * `userProfileId` is set) shaped as carousel items for the /stack pages.
 * A maker's own stack includes cards hidden from the home feed.
 */
export async function loadStackItems(options?: { userProfileId?: number }): Promise<SandHomeCarouselItem[]> {
  const userProfileId = options?.userProfileId
  const viewer = await getArtifactUser()

  const artifacts = await prisma.artifact.findMany({
    where: {
      type: 'postcard',
      visibility: 'public',
      publishedRevisionId: { not: null },
      ...(userProfileId == null ? { hiddenFromHome: false } : { userProfileId }),
    },
    orderBy: { updatedAt: 'desc' },
    take: 24,
    select: {
      id: true,
      title: true,
      slug: true,
      userId: true,
      hiddenFromHome: true,
      updatedAt: true,
      userProfile: { select: { username: true, slug: true, avatarUrl: true } },
      publishedRevision: { select: { id: true } },
    },
  })

  const reactionMap = await artifactReactionCounts(artifacts.map(artifact => artifact.id), viewer?.id)
  const privileged = viewer?.role === 'owner'
    || viewer?.role === 'admin'
    || (viewer?.profile?.slug || viewer?.profile?.username || '').toLowerCase() === 'pieratt'

  return artifacts
    .filter(artifact => artifact.publishedRevision?.id)
    .map(artifact => ({
      artifactId: artifact.id,
      revisionId: artifact.publishedRevision!.id,
      href: `${WWWISH_PREFIX}/${artifact.userProfile.slug}/${artifact.slug}?object=1`,
      title: artifact.title,
      typeLabel: ARTIFACT_TYPE_LABELS.postcard,
      byline: `@${sandDisplayUsername(artifact.userProfile.username, artifact.userProfile.slug)}`,
      profileHref: `${WWWISH_PREFIX}/${artifact.userProfile.slug}`,
      avatarSrc: artifact.userProfile.avatarUrl
        ? (getOptimizedAvatarUrl(artifact.userProfile.avatarUrl, 'small') || artifact.userProfile.avatarUrl)
        : defaultAvatarDataUri(artifact.userProfile.slug || artifact.userProfile.username),
      aura: personalityAura(artifact.userProfile.slug || artifact.userProfile.username),
      when: shortTimeAgo(artifact.updatedAt),
      canDelete: Boolean(viewer && (privileged || artifact.userId === viewer.id)),
      canHide: Boolean(viewer && privileged),
      hiddenFromHome: artifact.hiddenFromHome,
      reactions: reactionMap.get(artifact.id) || EMPTY_REACTIONS,
    }))
}
