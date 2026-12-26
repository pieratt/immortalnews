import type { ArtifactPostType } from '@/lib/artifactTypes'
import type { ReactionCounts } from '@/lib/sandReactions'
import ReactionButtons from './ReactionButtons'
import RowActions from './RowActions'

/**
 * Right-side chrome: heart · star (vibe label lives beside the username now).
 */
export default function FeedRowTools({
  artifactId,
  href,
  title,
  canDelete,
  canRename = false,
  canEditCard = false,
  canHide = false,
  hiddenFromHome = false,
  onRename,
  reactions,
}: {
  artifactId: string
  href: string
  title: string
  kindLabel: string
  postType: ArtifactPostType | null
  canDelete: boolean
  canRename?: boolean
  /** Opens the object rail on the card Prompt / HTML editors. */
  canEditCard?: boolean
  canHide?: boolean
  hiddenFromHome?: boolean
  onRename?: () => void
  reactions: ReactionCounts
}) {
  return (
    <div className="public-feed-row-tools">
      <RowActions
        artifactId={artifactId}
        href={href}
        title={title}
        canDelete={canDelete}
        canRename={canRename}
        canEditCard={canEditCard}
        canHide={canHide}
        hiddenFromHome={hiddenFromHome}
        onRename={onRename}
      />
      <div className="public-feed-row-actions">
        <ReactionButtons
          target="artifact"
          artifactId={artifactId}
          bookmarkHref={href}
          bookmarkTitle={title}
          likes={reactions.likes}
          saves={reactions.saves}
          likedByMe={reactions.likedByMe}
          savedByMe={reactions.savedByMe}
        />
      </div>
    </div>
  )
}
