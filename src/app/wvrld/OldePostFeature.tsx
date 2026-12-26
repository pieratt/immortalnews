import type { CSSProperties, ReactNode } from 'react'
import {
  isOldeImageUrl,
  oldeKind,
  oldePictureSourceUrl,
  oldePostFeatureStills,
  oldeQuoteOutboundUrl,
  type OldePageDesk,
} from '@/lib/oldeLinks'
import OldeFeatureMarks from './OldeFeatureMarks'
import OldeFeatureRow from './OldeFeatureRow'

/** A shared permalink (the tweet) beats opening the raw image file. */
function featureHref(
  quote: { imageUrl?: string | null; links?: unknown },
  src: string,
) {
  const own = oldePictureSourceUrl(quote, src)
  if (own && !isOldeImageUrl(own)) return own
  return oldeQuoteOutboundUrl(quote) || own
}

/**
 * The permalink's anchor. One picture hangs at two grid columns, two
 * share three, and a longer carousel takes the whole track as one
 * justified strip (equal heights, own widths). The stage is a fixed
 * wall sized from the viewport so the grid always shows below the
 * fold line. A text plate stands in when the post has no still.
 */
export type OldeFeatureMarkProps = {
  quoteId: number
  likeCount: number
  replyCount: number
  repostCount: number
  liked: boolean
  reposted: boolean
  canDelete: boolean
  viewerCanAct: boolean
  handle: string
  avatarSrc: string
  avatarStyle?: CSSProperties
}

export default function OldePostFeature({
  quote,
  plate,
  desk,
  marks,
}: {
  quote: { imageUrl?: string | null; links?: unknown; text?: string | null }
  plate: ReactNode
  desk: OldePageDesk
  marks?: OldeFeatureMarkProps
}) {
  const stills = oldePostFeatureStills(quote)
  if (!stills.length) {
    const kind = oldeKind(quote)
    return (
      <div className="olde-post-stage">
        <div className="olde-post-feature is-plate" data-feature={kind} data-desk={desk}>
          <div className="olde-wall-unit">
            <div data-olde-kind={kind}>{plate}</div>
          </div>
        </div>
      </div>
    )
  }

  const alt = (quote.text || '').replace(/\s+/g, ' ').trim()
  return (
    <div className="olde-post-stage">
      <OldeFeatureRow
        tiles={stills.map(src => ({ src, href: featureHref(quote, src) }))}
        alt={alt}
        desk={desk}
        marks={marks ? (
          <OldeFeatureMarks
            {...marks}
            shareUrl={oldeQuoteOutboundUrl(quote)}
          />
        ) : null}
      />
    </div>
  )
}
