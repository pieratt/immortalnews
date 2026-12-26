'use client'

import Link from 'next/link'
import { useEffect, useRef, type ReactNode } from 'react'
import type { ArtifactPostType } from '@/lib/artifactTypes'
import { nextSandCardTilt, randomSandCardTilt } from '@/lib/sandCardTilt'
import type { ReactionCounts } from '@/lib/sandReactions'
import FeedRowTools from './FeedRowTools'

function cardSourceFingerprint(source: string | null | undefined) {
  const value = source || ''
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `${value.length}:${(hash >>> 0).toString(36)}`
}

/**
 * Meta under a gallery card — same block on the grid and in Edit card preview.
 *
 *   title
 *   [avatar] @user · when     […] ♡ ★
 */
export function ProfileArtifactCardMeta({
  href,
  title,
  typeLabel,
  when,
  byline,
  artifactId,
  postType,
  avatar,
  profileHref,
  canDelete,
  canEditCard = false,
  canHide = false,
  hiddenFromHome = false,
  reactions,
  /** Conversation replies: title + type only — BubbleMeta owns avatar/reactions. */
  compact = false,
}: {
  href: string
  title: string
  typeLabel: string
  when: string
  byline?: string
  artifactId: string
  postType: ArtifactPostType | null
  avatar: ReactNode
  profileHref: string
  canDelete: boolean
  canEditCard?: boolean
  canHide?: boolean
  hiddenFromHome?: boolean
  reactions: ReactionCounts
  compact?: boolean
}) {
  return (
    <div className={`sand-profile-card-meta${compact ? ' is-compact' : ''}`}>
      {!compact && (
        <Link
          href={profileHref}
          className="sand-profile-card-avatar"
          aria-label={byline || 'View maker profile'}
        >
          {avatar}
        </Link>
      )}
      <div className="sand-profile-card-body">
        <Link href={href} className="sand-profile-card-title">
          {title}
        </Link>
        <div className="sand-profile-card-row">
          <span className="sand-profile-card-byline">
            {[compact ? null : byline, when].filter(Boolean).join(' · ')}
          </span>
        </div>
      </div>
      {!compact && (
        <div className="sand-profile-card-tools">
          <FeedRowTools
            artifactId={artifactId}
            href={href}
            title={title}
            kindLabel={typeLabel}
            postType={postType}
            canDelete={canDelete}
            canEditCard={canEditCard}
            canHide={canHide}
            hiddenFromHome={hiddenFromHome}
            reactions={reactions}
          />
        </div>
      )}
    </div>
  )
}

/**
 * One thing in a maker's gallery:
 *
 *   outer card  = the post entry shell
 *   app face    = smaller floating square inside (custom HTML / cover / checker)
 *   meta below  = title / avatar+byline / tools
 */
export default function ProfileArtifactCard({
  href,
  title,
  typeLabel,
  imageUrls,
  cardSource,
  when,
  byline,
  artifactId,
  postType,
  avatar,
  profileHref,
  makerFace,
  canDelete,
  canHide = false,
  hiddenFromHome = false,
  reactions,
  /** Thread pages: open the in-place object workspace when the face is clicked. */
  openObjectOnClick = false,
  /**
   * `thread` = AI reply footprint (face + title; no meta avatar/tools —
   * BubbleMeta owns Reply / &handle / hearts).
   */
  variant = 'gallery',
}: {
  href: string
  title: string
  typeLabel: string
  /** @deprecated kept for call-site compat; meta no longer shows the ask. */
  prompt?: string
  imageUrls?: string[] | null
  /** Maker-authored square HTML face. Wins over cover / facet when set. */
  cardSource?: string | null
  when: string
  byline?: string
  artifactId: string
  postType: ArtifactPostType | null
  avatar: ReactNode
  profileHref: string
  /** @deprecated Default face is a checkerboard; kept for call-site compat. */
  makerFace?: {
    avatarUrl?: string | null
    aura?: string
    rotation?: number
    zoom?: number
  }
  canDelete: boolean
  canHide?: boolean
  hiddenFromHome?: boolean
  reactions: ReactionCounts
  openObjectOnClick?: boolean
  variant?: 'gallery' | 'thread'
}) {
  const cover = imageUrls?.[0] || null
  const custom = Boolean(cardSource?.trim())
  const faceClass = custom
    ? ' has-custom'
    : cover
      ? ' has-cover'
      : ' is-checker'
  const faceRef = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    faceRef.current?.style.setProperty('--sand-card-tilt', `${randomSandCardTilt()}deg`)
  }, [])

  // Sorting through a pile: every touch settles the card at a new angle
  // instead of straightening it back to a mechanized grid.
  const nudgeTilt = () => {
    const el = faceRef.current
    if (!el) return
    const current = parseFloat(el.style.getPropertyValue('--sand-card-tilt')) || 0
    el.style.setProperty('--sand-card-tilt', `${nextSandCardTilt(current)}deg`)
  }

  return (
    <article className={`sand-profile-card-unit${postType === 'postcard' ? ' is-postcard' : ''}`}>
      <div className="sand-profile-card-stage">
        <Link
          ref={faceRef}
          className={`sand-profile-card${faceClass}`}
          href={href}
          aria-label={`Open ${title}`}
          onPointerEnter={nudgeTilt}
          onClick={openObjectOnClick
            ? () => window.dispatchEvent(new CustomEvent('sand:open-object'))
            : undefined}
        >
          {custom ? (
            <iframe
              key={cardSourceFingerprint(cardSource)}
              className="sand-profile-card-frame"
              srcDoc={cardSource || ''}
              title=""
              tabIndex={-1}
              aria-hidden="true"
              sandbox=""
            />
          ) : cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="sand-profile-card-cover" src={cover} alt="" loading="lazy" />
          ) : null}
        </Link>
      </div>
      <ProfileArtifactCardMeta
        href={href}
        title={title}
        typeLabel={typeLabel}
        when={when}
        byline={byline}
        artifactId={artifactId}
        postType={postType}
        avatar={avatar}
        profileHref={profileHref}
        canDelete={canDelete}
        canEditCard={canDelete}
        canHide={canHide}
        hiddenFromHome={hiddenFromHome}
        reactions={reactions}
        compact={variant === 'thread'}
      />
    </article>
  )
}
