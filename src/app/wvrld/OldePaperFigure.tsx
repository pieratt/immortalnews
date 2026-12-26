'use client'

import { useState } from 'react'

/** YouTube answers a missing maxresdefault with a 120px grey still, not an error. */
const PLACEHOLDER_WIDTH = 120

/** The lead picture of a paper section; disappears rather than show a broken frame. */
export default function OldePaperFigure({
  href,
  external,
  src,
  fallback,
  fit,
}: {
  href: string
  external: boolean
  src: string
  fallback: string | null
  fit: 'cover' | 'contain'
}) {
  const [current, setCurrent] = useState(src)
  const [gone, setGone] = useState(false)
  if (gone) return null

  const retreat = () => {
    if (fallback && current !== fallback) setCurrent(fallback)
    else setGone(true)
  }

  return (
    <a
      className="olde-paper-figure"
      href={href}
      tabIndex={-1}
      aria-hidden="true"
      data-fit={fit}
      {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={current}
        alt=""
        loading="lazy"
        decoding="async"
        onError={retreat}
        onLoad={event => {
          if (event.currentTarget.naturalWidth <= PLACEHOLDER_WIDTH) retreat()
        }}
      />
    </a>
  )
}
