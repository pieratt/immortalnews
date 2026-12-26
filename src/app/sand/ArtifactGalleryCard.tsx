import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { normalizeAesthetic } from '@/lib/makerAesthetic'
import { personalityAura } from '@/lib/personalityAura'
import { ARTIFACT_TYPE_LABELS, isArtifactPostType } from '@/lib/artifactTypes'
import { extractArtifactPreviewImages } from '@/lib/artifactPreviewImage'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'
import {
  artifactHasCoverMotion,
  defaultCardImageUrls,
  resolvedCardSource,
} from '@/lib/artifactCard'
import type { ReactionCounts } from '@/lib/sandReactions'
import { sandDisplayUsername } from '@/lib/siteProfile'
import ProfileArtifactCard from './ProfileArtifactCard'

export type GalleryCardArtifact = {
  id: string
  title: string
  type: string
  cardSource?: string | null
  hiddenFromHome?: boolean
  publishedRevision?: { source?: string | null } | null
}

export type GalleryCardMaker = {
  username: string
  slug: string
  avatarUrl?: string | null
  makerAesthetic?: unknown
}

/**
 * One gallery card — the same ProfileArtifactCard used on the front page,
 * a maker profile, and the Postcard object directory.
 */
export default function ArtifactGalleryCard({
  href,
  artifact,
  maker,
  when,
  reactions,
  canDelete,
  canHide = false,
  openObjectOnClick = false,
  variant = 'gallery',
}: {
  href: string
  artifact: GalleryCardArtifact
  maker: GalleryCardMaker
  when: string
  reactions: ReactionCounts
  canDelete: boolean
  canHide?: boolean
  openObjectOnClick?: boolean
  variant?: 'gallery' | 'thread'
}) {
  const postType = isArtifactPostType(artifact.type) ? artifact.type : null
  const source = artifact.publishedRevision?.source || ''
  const handle = maker.slug || maker.username
  const aesthetic = normalizeAesthetic(maker.makerAesthetic || null, handle)
  const avatarUrl = getOptimizedAvatarUrl(maker.avatarUrl, 'medium') || maker.avatarUrl || null
  const aura = personalityAura(handle)

  return (
    <ProfileArtifactCard
      href={href}
      title={artifact.title}
      typeLabel={postType ? ARTIFACT_TYPE_LABELS[postType] : 'Thing'}
      byline={`@${sandDisplayUsername(maker.username, maker.slug)}`}
      imageUrls={extractArtifactPreviewImages(source)}
      cardSource={resolvedCardSource({
        cardSource: artifact.cardSource,
        title: artifact.title,
        type: artifact.type,
        animatedCover: artifactHasCoverMotion(source),
        imageUrls: defaultCardImageUrls(artifact.type, source),
        avatarUrl,
        aura,
        aiFacet: aesthetic.aiFacet,
      })}
      when={when}
      artifactId={artifact.id}
      postType={postType}
      profileHref={`${WWWISH_PREFIX}/${handle}`}
      makerFace={{
        avatarUrl,
        aura,
        rotation: aesthetic.aiFacet?.rotation,
        zoom: aesthetic.aiFacet?.zoom,
      }}
      avatar={(
        <span
          className="public-feed-avatar"
          aria-hidden="true"
          style={{ background: aura }}
        >
          {maker.avatarUrl && (
            <img
              src={getOptimizedAvatarUrl(maker.avatarUrl, 'small') || maker.avatarUrl}
              alt=""
              loading="lazy"
            />
          )}
        </span>
      )}
      canDelete={canDelete}
      canHide={canHide}
      hiddenFromHome={Boolean(artifact.hiddenFromHome)}
      reactions={reactions}
      openObjectOnClick={openObjectOnClick}
      variant={variant}
    />
  )
}
