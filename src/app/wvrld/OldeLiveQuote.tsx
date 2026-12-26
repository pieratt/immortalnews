'use client'

import { useEffect, useState } from 'react'
import {
  oldeAvatarCropStyle,
  oldeAvatarSrc,
  oldeProfileHandle,
  oldeWhen,
} from '@/lib/oldeTechShared'
import {
  oldeKind,
  oldePictureSourceUrl,
  oldeQuoteHasMosaicText,
  oldeQuoteIsMosaicVisual,
  oldeQuoteIsVisual,
  oldeQuoteOutboundUrl,
  oldeQuotePictures,
  oldeQuoteSourceCredit,
  oldeXUserAttrs,
  oldeTumblrAttrs,
} from '@/lib/oldeLinks'
import {
  OLDE_FEED_INSERT_EVENT,
  OLDE_FEED_REMOVE_EVENT,
  OLDE_FEED_SETTLE_EVENT,
  type OldeFeedInsertDetail,
  type OldeFeedRemoveDetail,
} from './oldePendingPost'
import QuoteCard, { type QuoteWithRefs } from './QuoteCard'
import { type OldeImageItem } from './OldeImageGrid'

function asQuote(raw: Record<string, unknown>): QuoteWithRefs | null {
  if (typeof raw.id !== 'number') return null
  return raw as unknown as QuoteWithRefs
}

export function oldeLiveImageItems(quote: QuoteWithRefs): OldeImageItem[] {
  const pictures = oldeQuotePictures(quote)
  if (!pictures.length) return []
  const profile = quote.userProfile
  return pictures.map(imageUrl => ({
    id: quote.id,
    imageUrl,
    imageUrls: pictures,
    alt: quote.author?.name || quote.text || 'Picture entry',
    avatarSrc: oldeAvatarSrc(profile),
    avatarStyle: oldeAvatarCropStyle(profile),
    handle: oldeProfileHandle(profile),
    name: profile.title ?? null,
    when: oldeWhen(new Date(quote.createdAt)),
    canEdit: true,
    sourceHref: oldePictureSourceUrl(quote, imageUrl) ?? oldeQuoteOutboundUrl(quote),
  }))
}

/** Mosaic filters read these off the element they were given, before this
 * component renders. A live row has to carry the same attributes the
 * server thread already has on its outer node. */
export function oldeLiveThreadFace(quote: QuoteWithRefs) {
  const display = quote.repostOf ?? quote
  return {
    'data-olde-quote': String(quote.id),
    'data-olde-visual': oldeQuoteIsMosaicVisual(display) || oldeQuoteIsVisual(display) ? '1' : '0',
    'data-olde-kind': oldeKind(display),
    'data-olde-src': oldeQuoteSourceCredit(display)?.slug || '',
    'data-olde-member': oldeProfileHandle(quote.userProfile),
    'data-olde-text': oldeQuoteHasMosaicText(display) ? '1' : '0',
    ...oldeXUserAttrs(display),
    ...oldeTumblrAttrs(display),
  }
}

export function OldeLiveThread({ quote }: { quote: QuoteWithRefs }) {
  const handle = oldeProfileHandle(quote.userProfile)
  return (
    <div
      className="olde-thread"
      data-olde-live="1"
      data-arrange-id={`quote:${quote.id}`}
      {...oldeLiveThreadFace(quote)}
    >
      <QuoteCard
        quote={quote}
        likedByViewer={false}
        canDelete
        viewerCanAct
        viewerHandle={handle}
        viewerName={quote.userProfile?.title ?? null}
      />
    </div>
  )
}

export function useOldeLiveQuotes(resetKey = '') {
  const [quotes, setQuotes] = useState<QuoteWithRefs[]>([])

  useEffect(() => {
    setQuotes([])
  }, [resetKey])

  useEffect(() => {
    const onInsert = (event: Event) => {
      const detail = (event as CustomEvent<OldeFeedInsertDetail>).detail
      const quote = detail?.quote ? asQuote(detail.quote) : null
      if (!quote) return
      setQuotes(prev => (prev.some(row => row.id === quote.id) ? prev : [quote, ...prev]))
    }
    const onSettle = () => setQuotes([])
    const onRemove = (event: Event) => {
      const id = (event as CustomEvent<OldeFeedRemoveDetail>).detail?.id
      if (typeof id !== 'number') return
      setQuotes(prev => prev.filter(row => row.id !== id))
    }
    window.addEventListener(OLDE_FEED_INSERT_EVENT, onInsert)
    window.addEventListener(OLDE_FEED_REMOVE_EVENT, onRemove)
    window.addEventListener(OLDE_FEED_SETTLE_EVENT, onSettle)
    return () => {
      window.removeEventListener(OLDE_FEED_INSERT_EVENT, onInsert)
      window.removeEventListener(OLDE_FEED_REMOVE_EVENT, onRemove)
      window.removeEventListener(OLDE_FEED_SETTLE_EVENT, onSettle)
    }
  }, [])

  return quotes
}
