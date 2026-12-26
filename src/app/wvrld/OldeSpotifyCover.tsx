'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { oldePostedPictureUrl } from '@/lib/cloudinary'
import { oldeSpotifyArtwork, oldeSpotifyDisplayTitle, oldeSpotifyOembedUrl } from '@/lib/oldeLinks'

/**
 * Mosaic Spotify face: album / playlist art only.
 * The official embed is too tall for a square cell. Clicking opens Spotify.
 */
export default function OldeSpotifyCover({
  href,
  image,
  title,
  stars,
}: {
  href: string
  image?: string | null
  title: string
  stars?: ReactNode
}) {
  const [art, setArt] = useState(oldeSpotifyArtwork({ image }))
  const [label, setLabel] = useState(oldeSpotifyDisplayTitle(title))

  useEffect(() => {
    const stored = oldeSpotifyArtwork({ image })
    const named = oldeSpotifyDisplayTitle(title)
    if (stored) setArt(stored)
    setLabel(named)
    if (stored && named) return
    const endpoint = oldeSpotifyOembedUrl(href)
    if (!endpoint) return
    let gone = false
    fetch(endpoint, { headers: { Accept: 'application/json' } })
      .then(response => (response.ok ? response.json() : null))
      .then((data: { thumbnail_url?: string; title?: string } | null) => {
        if (gone || !data) return
        const nextArt = data.thumbnail_url?.trim()
        const nextTitle = oldeSpotifyDisplayTitle(data.title)
        if (!stored && nextArt) setArt(nextArt)
        if (!named && nextTitle) setLabel(nextTitle)
      })
      .catch(() => {})
    return () => {
      gone = true
    }
  }, [href, image, title])

  return (
    <a
      className={`olde-spotify-cover${art ? '' : ' is-blank'}`}
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={label || title}
    >
      {art ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={oldePostedPictureUrl(art)} alt="" />
          <span className="olde-spotify-reflect" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={oldePostedPictureUrl(art)} alt="" />
          </span>
        </>
      ) : null}
      <span className="olde-hover-title">
        {stars}
        {label ? (
          <span className="olde-hover-lines">
            <span className="olde-hover-chip">{label}</span>
          </span>
        ) : null}
      </span>
    </a>
  )
}
