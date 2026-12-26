import Link from 'next/link'
import type { CSSProperties } from 'react'

/**
 * Every maker's AI gets its own avatar, derived from theirs: the user avatar
 * rotated (45° steps), zoomed, and repeat-tiled from the center — a faceted
 * lens in the same palette, but clearly not the person. Shape is a rounded
 * square. When `href` is set, clicks go to that maker's profile.
 */
export default function AiFacetAvatar({
  avatarUrl,
  aura,
  rotation,
  zoom,
  className,
  href,
  label,
}: {
  avatarUrl?: string | null
  aura?: string
  rotation?: number
  zoom?: number
  className?: string
  /** Profile URL — same destination as the human avatar beside the query. */
  href?: string
  /** Accessible name when the avatar is a link. */
  label?: string
}) {
  const style: CSSProperties & Record<string, string> = avatarUrl
    ? { backgroundImage: `url(${avatarUrl})` }
    : { backgroundImage: aura || 'none' }
  if (typeof rotation === 'number') style['--ai-facet-rotation'] = `${rotation}deg`
  if (typeof zoom === 'number') style['--ai-facet-zoom'] = `${zoom}%`
  const cls = `sand-feed-avatar is-ai${className ? ` ${className}` : ''}`
  const facet = <span className="sand-ai-facet" style={style} aria-hidden="true" />

  if (href) {
    return (
      <Link className={cls} href={href} aria-label={label || 'View profile'}>
        {facet}
      </Link>
    )
  }

  return (
    <span className={cls} aria-hidden="true">
      {facet}
    </span>
  )
}
