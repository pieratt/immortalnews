'use client'

import { useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { getOptimizedImageUrl } from '@/lib/cloudinary'
import { defaultAvatarDataUri } from '@/lib/defaultAvatar'
import { oldeAvatarCropVars, oldeAspectByHandle, type OldeBannerCrop } from '@/lib/oldeTechShared'
import OldeAspectMark from './OldeAspectMark'

/**
 * Profile face. Clicking pages through the member's past avatars —
 * viewing only, the current avatar in the DB is untouched. One face,
 * no dots: a second click is the whole control. Framing (pan/zoom)
 * matches Settings → Avatars. Radios wear the owner's face with
 * the type flower as a top-right mark.
 */
export default function OldeAvatarCycle({
  avatars,
  crops,
  handle,
  shape = 'circle',
  owner,
  aspectArt,
}: {
  avatars: string[]
  crops?: Record<string, OldeBannerCrop>
  handle: string
  /** Member faces stay round; source portraits are rounded lozenges. */
  shape?: 'circle' | 'lozenge'
  /** Radio faces wear the owner's mark as the large avatar. */
  owner?: { handle: string; src: string; style?: CSSProperties }
  /** Desk overlay for this radio's flower badge; house default if omitted. */
  aspectArt?: { src: string; crop: OldeBannerCrop | null } | null
}) {
  const aspect = oldeAspectByHandle(handle)
  const [index, setIndex] = useState(0)
  const canCycle = avatars.length > 1
  const chosen = avatars.length
    ? avatars[Math.min(index, avatars.length - 1)]
    : null
  const src = chosen
    ? getOptimizedImageUrl(chosen, { width: 800, height: 800 }) || chosen
    : defaultAvatarDataUri(handle)

  if (aspect) {
    return (
      <div className="olde-avatar-cycle olde-aspect-face">
        <OldeAspectMark
          aspect={aspect}
          owner={owner}
          {...(aspectArt !== undefined
            ? { src: aspectArt?.src ?? null, crop: aspectArt?.crop ?? null }
            : {})}
        />
      </div>
    )
  }

  const cycle = (
    <button
      type="button"
      className={`olde-avatar-cycle${canCycle ? ' is-cycle' : ''}${shape === 'lozenge' ? ' is-lozenge' : ''}`}
      disabled={!canCycle}
      aria-label={canCycle ? 'Next avatar' : undefined}
      onClick={() => {
        if (canCycle) setIndex(i => (i + 1) % avatars.length)
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className="olde-profile-avatar"
        style={oldeAvatarCropVars(chosen ? crops?.[chosen] : null)}
      />
    </button>
  )

  if (!owner) return cycle

  return (
    <div className="olde-avatar-stack">
      {cycle}
      <Link
        href={`/${encodeURIComponent(owner.handle)}`}
        className="olde-ai-owner"
        title={`@${owner.handle}`}
        aria-label={`Owned by @${owner.handle}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={owner.src} alt="" style={owner.style} />
      </Link>
    </div>
  )
}
