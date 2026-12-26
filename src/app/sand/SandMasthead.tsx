import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import type { AiFacetSettings } from '@/lib/makerAesthetic'
import MastheadShrink from './MastheadShrink'

function facetStyle(avatarUrl: string, facet?: AiFacetSettings): CSSProperties & Record<string, string> {
  const style: CSSProperties & Record<string, string> = { backgroundImage: `url(${avatarUrl})` }
  if (facet) {
    style['--ai-facet-rotation'] = `${facet.rotation}deg`
    style['--ai-facet-zoom'] = `${facet.zoom}%`
  }
  return style
}

/**
 * Shared left-column masthead: sticky at the top of the single scrolling
 * column, condenses into a slim bar once the feed starts moving. The avatar
 * and name always link back to the masthead's source page — the front feed
 * for the site, the profile for a maker.
 */
export function ColumnMasthead({
  href,
  name,
  subtitle,
  avatarUrl,
  aura,
  facetAvatarUrl,
  facet,
  actions,
  bio,
  meta,
}: {
  href: string
  name: string
  subtitle?: string
  avatarUrl?: string | null
  aura?: string
  /** When set, the avatar renders as the AI-facet tiling instead of a photo. */
  facetAvatarUrl?: string
  /** Saved facet settings (rotation + zoom) for the tiled avatar. */
  facet?: AiFacetSettings
  actions?: ReactNode
  /** Profile bio under the handle (left-nav lockup). */
  bio?: string | null
  /** Location / URL / counts under the bio. */
  meta?: ReactNode
}) {
  return (
    <>
      <MastheadShrink />
      <div className="public-profile-header public-feed-masthead">
        <Link
          className={`public-profile-avatar${facetAvatarUrl ? ' is-ai' : ''}`}
          href={href}
          aria-label={`Back to ${name}`}
          style={aura && !facetAvatarUrl ? { background: aura } : undefined}
        >
          {facetAvatarUrl ? (
            <span
              className="sand-ai-facet"
              style={facetStyle(facetAvatarUrl, facet)}
              aria-hidden="true"
            />
          ) : (
            avatarUrl && <img src={avatarUrl} alt="" />
          )}
        </Link>
        <Link href={href}>{name}</Link>
        {subtitle && <small>{subtitle}</small>}
        {bio?.trim() && <p className="public-feed-masthead-bio">{bio.trim()}</p>}
        {meta && <div className="public-feed-masthead-meta">{meta}</div>}
        {actions && <div className="public-feed-header-actions">{actions}</div>}
      </div>
    </>
  )
}

/**
 * @deprecated Site brand now lives as the top Sand row in SandNavLinks
 * (checkerboard + label). Kept only so older imports resolve if needed.
 */
export default function SandMasthead(_props: {
  siteAvatar?: string
  siteFacet?: AiFacetSettings
  siteBio?: string | null
}) {
  return null
}
