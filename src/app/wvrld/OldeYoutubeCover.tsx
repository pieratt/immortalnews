'use client'

import { useState, type ReactNode } from 'react'
import { oldePostedPictureUrl } from '@/lib/cloudinary'
import { oldeYoutubePoster, oldeYoutubePosterFallback } from '@/lib/oldeLinks'

/**
 * YouTube face: the still only. The official embed is too loud for a
 * grid (and a feed). Clicking opens YouTube, unless `openHref` points
 * at the tweet a video rode in on.
 */
export default function OldeYoutubeCover({
  href,
  openHref,
  image,
  title,
  source,
  stars,
}: {
  href: string
  openHref?: string | null
  image?: string | null
  title: string
  source?: string | null
  stars?: ReactNode
}) {
  const fallback = oldeYoutubePosterFallback(href)
  const [art, setArt] = useState(oldeYoutubePoster(href, { image }))

  const demote = () => {
    if (fallback && art !== fallback) setArt(fallback)
    else if (art) setArt(null)
  }

  return (
    <a
      className={`olde-youtube-cover${art ? '' : ' is-blank'}`}
      href={openHref || href}
      target="_blank"
      rel="noreferrer"
      aria-label={title}
    >
      {art ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={oldePostedPictureUrl(art)}
          alt=""
          onError={demote}
          onLoad={event => {
            const img = event.currentTarget
            // Missing maxres is often a 120×90 placeholder, not a 404.
            if (
              /maxresdefault|ytimg\.com/i.test(img.currentSrc || img.src) &&
              img.naturalWidth > 0 &&
              img.naturalWidth <= 120
            ) {
              demote()
            }
          }}
        />
      ) : null}
      <span className="olde-youtube-meta olde-hover-title">
        {stars}
        <span className="olde-hover-lines" aria-hidden>
          <span className="olde-youtube-title olde-hover-chip">{title}</span>
        </span>
        {source?.trim() ? (
          <span className="olde-youtube-source">{source.trim()}</span>
        ) : null}
      </span>
    </a>
  )
}
