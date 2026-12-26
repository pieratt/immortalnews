'use client'

import Link from 'next/link'
import { type CSSProperties } from 'react'
import {
  oldeAvatarCropVars,
  oldeProfilePath,
  type OldeAspect,
  type OldeBannerCrop,
} from '@/lib/oldeTechShared'
import { useOldeAspectDefaults } from './oldeView'

/**
 * Aesthetics / Mind / Soul flower. Alone it is the type mark
 * (folders, settings). With an owner, the owner's face is the
 * large avatar and the flower hangs off the top-right.
 */
export default function OldeAspectMark({
  aspect,
  href,
  owner,
  className,
  src,
  crop,
}: {
  aspect: Pick<OldeAspect, 'id' | 'handle' | 'label' | 'color' | 'colorTo'>
  href?: string
  owner?: { handle: string; src: string; style?: CSSProperties } | null
  className?: string
  src?: string | null
  crop?: OldeBannerCrop | null
}) {
  const defaults = useOldeAspectDefaults()
  const photo = src === undefined ? (defaults[aspect.id]?.src ?? null) : src
  const framed = crop !== undefined
    ? crop
    : src === undefined
      ? (defaults[aspect.id]?.crop ?? null)
      : null
  const radioHref = href ?? oldeProfilePath(aspect.handle)
  const mark = (
    <span
      className={`olde-aspect-orb${photo ? ' has-photo' : ''}`}
      style={
        {
          '--olde-aspect': aspect.color,
          '--olde-aspect-to': aspect.colorTo,
          ...(photo ? oldeAvatarCropVars(framed) : {}),
        } as CSSProperties
      }
      aria-hidden="true"
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" />
      ) : null}
    </span>
  )
  const flower = (
    <Link
      href={radioHref}
      className="olde-aspect-tomb"
      title={aspect.label}
      aria-label={aspect.label}
    >
      {mark}
    </Link>
  )

  if (owner) {
    return (
      <span className={`olde-aspect-stack${className ? ` ${className}` : ''}`}>
        <Link
          href={oldeProfilePath(owner.handle)}
          className="olde-ai-host"
          title={`@${owner.handle}`}
          aria-label={`@${owner.handle}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={owner.src} alt="" style={owner.style} />
        </Link>
        <span className="olde-ai-badge">{flower}</span>
      </span>
    )
  }

  if (!href && !className) return mark

  return (
    <span className={`olde-aspect-stack${className ? ` ${className}` : ''}`}>
      {href ? flower : mark}
    </span>
  )
}
