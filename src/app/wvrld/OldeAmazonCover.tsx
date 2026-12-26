'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  isOldeAmazonAsinCover,
  oldeAmazonCoverSrc,
  oldeAmazonProductCover,
  oldeOpenLibraryCoverSearch,
} from '@/lib/oldeLinks'
import { isOldeUploadUrl } from '@/lib/oldeTechShared'
import { oldePostedPictureUrl } from '@/lib/cloudinary'
import { oldeAmazonTitleParts } from '@/lib/oldeTopFive'
import type { ReactNode } from 'react'

const HUNT_MS = 4000
const huntCache = new Map<string, Promise<string | null>>()
const lockCache = new Map<number, Promise<string | null>>()

function huntKey(title?: string | null, author?: string | null) {
  return `${(title || '').trim().toLowerCase()}\0${(author || '').trim().toLowerCase()}`
}

function withTimeout<T>(work: (signal: AbortSignal) => Promise<T | null>, ms: number) {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), ms)
  return work(controller.signal)
    .catch(() => null)
    .finally(() => window.clearTimeout(timer))
}

async function huntOpenLibraryCover(
  title?: string | null,
  author?: string | null,
  signal?: AbortSignal,
) {
  const endpoint = oldeOpenLibraryCoverSearch(title || '', author)
  if (!endpoint) return null
  try {
    const response = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      signal,
    })
    if (!response.ok) return null
    const data = (await response.json()) as { docs?: { cover_i?: number }[] }
    const id = data.docs?.find(doc => typeof doc.cover_i === 'number')?.cover_i
    return id ? `https://covers.openlibrary.org/b/id/${id}-M.jpg` : null
  } catch {
    return null
  }
}

function huntBookCover(title?: string | null, author?: string | null) {
  const short = coverHuntTitle(title)
  const key = huntKey(short, author)
  if (key === '\0') return Promise.resolve(null)
  const cached = huntCache.get(key)
  if (cached) return cached
  const job = withTimeout(signal => huntOpenLibraryCover(short, author, signal), HUNT_MS)
  huntCache.set(key, job)
  return job
}

function lockWorkCover(workId: number) {
  const cached = lockCache.get(workId)
  if (cached) return cached
  const job = fetch(`/api/quotes/work-cover?id=${workId}`)
    .then(res => (res.ok ? res.json() : null))
    .then((data: { imageUrl?: string | null } | null) => data?.imageUrl || null)
    .then(url => {
      if (!url) lockCache.delete(workId)
      return url
    })
    .catch(() => {
      lockCache.delete(workId)
      return null
    })
  lockCache.set(workId, job)
  return job
}

function isLockedCover(url?: string | null) {
  return Boolean(url && isOldeUploadUrl(url))
}

/** Amazon page screenshots are wide. A book cover is portrait or square. */
function coverIsSpread(img: HTMLImageElement) {
  const width = img.naturalWidth
  const height = img.naturalHeight
  return width >= 8 && height >= 8 && width / height > 1.4
}

/** "Laurus: The International Bestseller" searches as "Laurus". */
function coverHuntTitle(title?: string | null) {
  const raw = (title || '').trim()
  const head = raw.split(/[:|–—]/)[0]?.trim()
  return head || raw
}

/**
 * Mosaic Amazon face: the product image, centered in the tile.
 * Hover floats the title on a chip, the same way Spotify and YouTube do.
 * A stored portrait stays. A page screenshot is swapped for the
 * product image, then an Open Library cover if that image is missing.
 */
export default function OldeAmazonCover({
  image,
  href,
  links,
  title,
  author,
  workId,
  stars,
}: {
  image?: string | null
  href?: string | null
  links?: unknown
  title?: string | null
  author?: string | null
  workId?: number | null
  stars?: ReactNode
}) {
  const [src, setSrc] = useState(() => oldeAmazonCoverSrc({ image, href, links }))
  const [acceptedSrc, setAcceptedSrc] = useState<string | null>(null)
  const accepted = acceptedSrc === src
  const trustedRef = useRef(isLockedCover(src))
  const spreadHunt = useRef(false)
  const huntedFrom = useRef<string | null>(null)
  const coverRef = useRef<HTMLImageElement | null>(null)

  const judgeCover = (img: HTMLImageElement) => {
    const spread = coverIsSpread(img)
    const tiny = img.naturalWidth < 8
    /* The permalink sizes the cover from this, so a small file can
       stand at full size without its box breaking ratio. */
    if (!tiny && img.naturalHeight) {
      const stand = img.closest<HTMLElement>('.olde-amazon-stand')
      if (stand) {
        stand.style.setProperty('--cover-ratio', (img.naturalWidth / img.naturalHeight).toFixed(4))
        stand.dataset.measured = '1'
      }
    }
    if (!tiny && !spread) {
      trustedRef.current = isLockedCover(src) || !isOldeAmazonAsinCover(src)
      setAcceptedSrc(src)
      return
    }
    if (spread && spreadHunt.current) {
      if (huntedFrom.current !== src) setAcceptedSrc(src)
      return
    }
    if (tiny && isLockedCover(src)) return
    if (spreadHunt.current && !isOldeAmazonAsinCover(src)) return
    spreadHunt.current = true
    huntedFrom.current = src
    const apply = (next: string | null) => {
      if (next && next !== src) {
        trustedRef.current = false
        setSrc(next)
        return
      }
      setAcceptedSrc(src)
    }
    const product = oldeAmazonProductCover({ href, links })
    if (product && product !== src) {
      apply(product)
      return
    }
    if (tiny && workId) {
      void lockWorkCover(workId).then(next => {
        if (next && next !== src) apply(next)
        else void huntBookCover(coverHuntTitle(title), author).then(apply)
      })
      return
    }
    void huntBookCover(coverHuntTitle(title), author).then(apply)
  }

  useLayoutEffect(() => {
    spreadHunt.current = false
    huntedFrom.current = null
  }, [image, href, links, title, author, workId])

  useLayoutEffect(() => {
    const img = coverRef.current
    if (img?.complete && img.naturalWidth) judgeCover(img)
  })

  useEffect(() => {
    const stored = oldeAmazonCoverSrc({ image, href, links })
    trustedRef.current = isLockedCover(stored)
    /* A wide screenshot is the stored file. Once the judge swaps it for
       the product image, this effect must not put the screenshot back. */
    setSrc(current => {
      if (stored && huntedFrom.current === stored && current && current !== stored) return current
      return stored || current
    })
    if (stored) return
    let gone = false
    if (workId) {
      void lockWorkCover(workId).then(next => {
        if (gone || !next) return
        trustedRef.current = isLockedCover(next)
        setSrc(next)
      })
      return () => {
        gone = true
      }
    }
    void huntBookCover(title, author).then(next => {
      if (!gone && next && !trustedRef.current) setSrc(next)
    })
    return () => {
      gone = true
    }
  }, [image, href, links, title, author, workId])

  const rawTitle = (title || '').trim()
  const label = rawTitle ? oldeAmazonTitleParts(rawTitle).title : ''
  if (!src && !label && !href) return null

  const face = (
    <>
      {src ? (
      <span className="olde-amazon-stand">
      <img
        ref={coverRef}
        className={`olde-amazon-cover${accepted ? ' is-cover' : ''}`}
        src={oldePostedPictureUrl(src)}
        alt=""
        referrerPolicy="no-referrer"
        onLoad={event => judgeCover(event.currentTarget)}
        onError={() => {
          if (isLockedCover(src)) return
          if (workId) {
            void lockWorkCover(workId).then(next => {
              if (next) setSrc(next)
            })
            return
          }
          void huntBookCover(title, author).then(next => {
            if (next && !trustedRef.current) setSrc(next)
          })
        }}
      />
      <span className="olde-amazon-reflect" aria-hidden="true">
        <img src={oldePostedPictureUrl(src)} alt="" referrerPolicy="no-referrer" />
      </span>
      </span>
      ) : null}
      <span className="olde-hover-title">
        {stars}
        {label ? (
          <span className="olde-hover-lines">
            <span className="olde-hover-chip">{label}</span>
          </span>
        ) : null}
      </span>
    </>
  )

  const plateClass = `olde-amazon-plate${src ? '' : ' is-empty'}`
  if (!href) return <span className={plateClass}>{face}</span>

  return (
    <a className={plateClass} href={href} target="_blank" rel="noreferrer" aria-label={label || 'Amazon'}>
      {face}
    </a>
  )
}
