'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Ellipsis, Heart, Image as ImageIcon, MessageCircle, Star } from 'lucide-react'
import {
  binaryClaimedBy,
  binarySimTheme,
  binarySimHref,
  binarySimilarHref,
  binaryCreatorHref,
  binaryPlatformAvatarFallback,
  type BinaryItem,
  type BinaryProduct,
  type BinarySimThemes,
} from '@/lib/binaryLab'
import { defaultAvatarDataUri } from '@/lib/defaultAvatar'
import { oldeHighlightVars } from '../oldeHighlight'
import OldePicRemove from '../OldePicRemove'

function BinaryReact({ href }: { href: string }) {
  return (
    <footer className="olde-quote-react">
      <span className="olde-react-run">
        {href ? (
          <a href={href} target="_blank" rel="noreferrer" className="olde-react" title="Open" aria-label="Open">
            <MessageCircle className="olde-react-icon" size={20} strokeWidth={2.25} aria-hidden />
          </a>
        ) : (
          <span className="olde-react" aria-hidden>
            <MessageCircle className="olde-react-icon" size={20} strokeWidth={2.25} />
          </span>
        )}
        <button type="button" className="olde-react" title="Like" aria-label="Like">
          <Heart className="olde-react-icon" size={20} strokeWidth={2.25} aria-hidden />
        </button>
        <BinarySave />
      </span>
      <span className="olde-react-overflow">
        <span className="olde-react" aria-hidden>
          <Ellipsis className="olde-react-icon" size={20} strokeWidth={2.25} />
        </span>
      </span>
    </footer>
  )
}

function BinaryStill({
  src,
  alt,
  onAspect,
}: {
  src: string
  alt: string
  onAspect?: (ratio: number) => void
}) {
  const report = (image: HTMLImageElement) => {
    if (!image.naturalWidth || !image.naturalHeight) return
    onAspect?.(image.naturalWidth / image.naturalHeight)
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className="olde-quote-picture"
      referrerPolicy="no-referrer"
      onLoad={event => report(event.currentTarget)}
      ref={image => {
        if (image?.complete) report(image)
      }}
    />
  )
}

function BinarySave() {
  const [saved, setSaved] = useState(false)
  return (
    <button
      type="button"
      className="olde-react olde-react-save"
      data-on={saved || undefined}
      onClick={() => setSaved(on => !on)}
      title={saved ? 'Unsave' : 'Save'}
      aria-label={saved ? 'Unsave' : 'Save'}
    >
      <Star className="olde-react-icon" size={20} strokeWidth={2.25} aria-hidden fill={saved ? 'currentColor' : 'none'} />
    </button>
  )
}

function SimCredit({
  simHref,
  sim,
}: {
  simHref: string
  sim: { id: string; label: string; bg: string; ink: string }
}) {
  return (
    <div className="olde-quote-who">
      <div className="olde-credit-flow">
        <div className="olde-credit olde-credit-keeper">
          <Link href={simHref} className="olde-credit-banner-link" aria-label={sim.label}>
            <span
              className="olde-credit-banner olde-binary-face"
              style={{ background: sim.bg, color: sim.ink }}
              aria-hidden
            >
              {sim.label.slice(0, 1)}
            </span>
          </Link>
          <div className="olde-credit-id">
            <p className="olde-credit-name">
              <Link href={simHref} className="olde-credit-poster">
                {sim.label}
              </Link>
              <Link href={simHref} className="olde-credit-handle">
                /{sim.id}
              </Link>
            </p>
            <p className="olde-credit-found">
              found by <Link href={simHref}>{sim.label}</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

function CreatorMark({
  item,
}: {
  item: BinaryItem
}) {
  const handle = item.author.replace(/^@/, '') || item.creatorSlug
  const href = binaryCreatorHref(item)
  const fallback = binaryPlatformAvatarFallback(item.source)
    || (item.creatorSlug ? defaultAvatarDataUri(item.creatorSlug) : '')
  const src = item.avatarUrl || fallback
  if (!src) return null
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={event => {
        if (!fallback || event.currentTarget.src === fallback) return
        event.currentTarget.src = fallback
      }}
    />
  )
  if (!href) {
    return <span className="olde-binary-maker" title={handle ? `@${handle}` : undefined}>{img}</span>
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="olde-binary-maker"
      title={handle ? `@${handle}` : 'Open post'}
      aria-label={handle ? `@${handle}` : 'Open post'}
    >
      {img}
    </a>
  )
}

export default function BinaryCard({
  item,
  product,
  canDelete = false,
  simThemes,
  frame,
  onAspect,
}: {
  item: BinaryItem
  product: BinaryProduct
  canDelete?: boolean
  simThemes?: BinarySimThemes
  frame?: { width: number; height: number; x?: number; y?: number }
  onAspect?: (ratio: number) => void
}) {
  const router = useRouter()
  const cardRef = useRef<HTMLElement>(null)
  const [gone, setGone] = useState(false)
  const [busy, setBusy] = useState(false)
  const baseSim = binaryClaimedBy(item, product)
  const theme = binarySimTheme(baseSim, simThemes)
  const sim = { ...baseSim, ...theme }
  const author = item.creatorSlug ? item.author : ''
  const work = item.work && item.work !== author ? item.work : ''
  const href = item.href || (/^https?:\/\//i.test(item.url) ? item.url : '')
  const simHref = binarySimHref(product, sim.id)
  const markStyle = oldeHighlightVars({ bg: sim.bg, ink: sim.ink })
  const alt = work || author || sim.label
  const pictures = item.pictures.length ? item.pictures : (item.imageUrl ? [item.imageUrl] : [])
  const hoverStill = pictures[0] || ''

  useLayoutEffect(() => {
    if (product !== 'text' || !onAspect) return
    const el = cardRef.current
    if (!el) return
    const report = () => {
      const width = el.offsetWidth
      const height = el.offsetHeight
      if (width > 0 && height > 0) onAspect(width / height)
    }
    report()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(report)
    observer.observe(el)
    return () => observer.disconnect()
  }, [onAspect, product, item.text, hoverStill])

  async function remove() {
    if (busy) return
    setBusy(true)
    try {
      const response = await fetch('/api/binary/library', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          imageUrl: product === 'image' ? item.imageUrl : undefined,
        }),
      })
      if (!response.ok) return
      setGone(true)
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  if (gone) return null

  const hover = (
    <div className="olde-binary-hover">
      {canDelete ? (
        <OldePicRemove
          label="Delete"
          disabled={busy}
          onClick={() => void remove()}
        />
      ) : null}
      {product === 'text' && hoverStill ? (
        <span className="olde-binary-hover-still">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={hoverStill} alt="" referrerPolicy="no-referrer" />
        </span>
      ) : null}
      {product === 'image' ? (
        <CreatorMark item={item} />
      ) : (
        <SimCredit simHref={simHref} sim={sim} />
      )}
      <div className="olde-quote-foot">
        <div className="olde-credit olde-credit-react">
          <BinaryReact href={href} />
        </div>
      </div>
    </div>
  )

  if (product === 'image') {
    const picture = item.imageUrl ? (
      <BinaryStill src={item.imageUrl} alt={alt} onAspect={onAspect} />
    ) : null
    return (
      <article
        className="olde-quote olde-binary-tile is-image"
        style={{
          ...markStyle,
          ...(frame
            ? {
                width: frame.width,
                height: frame.height,
                left: frame.x ?? 0,
                top: frame.y ?? 0,
                flex: '0 0 auto',
              }
            : {}),
        }}
      >
        <div className="olde-quote-card">
          <div className="olde-quote-body">
            <div className="olde-quote-slab olde-binary-image-slab">
              {picture ? (
                <Link href={binarySimilarHref(item)} className="olde-quote-pic olde-binary-open">
                  {picture}
                </Link>
              ) : null}
            </div>
          </div>
        </div>
        {hover}
      </article>
    )
  }

  const quote = (
    <blockquote className="olde-quote-text">
      <span className="olde-quote-marklight">
        <span className="olde-quote-mark-text">{item.text}</span>
        {(author || hoverStill) ? (
          <span className="olde-quote-card-source">
            {author ? <span className="olde-quote-card-source-name">{author}</span> : null}
            {hoverStill ? (
              <ImageIcon
                className="olde-binary-has-pic"
                size={16}
                strokeWidth={2.25}
                aria-hidden
                title="Has image"
              />
            ) : null}
          </span>
        ) : null}
      </span>
    </blockquote>
  )

  return (
    <article
      ref={cardRef}
      className={`olde-quote olde-binary-text${hoverStill ? ' has-pics' : ''}`}
      style={{
        ...markStyle,
        ...(frame
          ? {
              width: frame.width,
              left: frame.x ?? 0,
              top: frame.y ?? 0,
              flex: '0 0 auto',
            }
          : {}),
      }}
    >
      <div className="olde-quote-card">
        <div className="olde-quote-body">
          <div className="olde-quote-slab">
            {href ? (
              <a href={href} target="_blank" rel="noreferrer" className="olde-binary-open">
                {quote}
              </a>
            ) : quote}
          </div>
        </div>
      </div>
      {hover}
    </article>
  )
}
