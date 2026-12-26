'use client'

import Link from 'next/link'
import type { CSSProperties } from 'react'
import { oldePrefixedHandle, oldeProfilePath, oldeQuotePath } from '@/lib/oldeTechShared'
import QuoteActions from './QuoteActions'

/** Corner chrome for one featured still: avatar, checker, ellipse. */
export default function OldeFeatureMarks({
  quoteId,
  likeCount,
  replyCount,
  repostCount,
  liked,
  reposted,
  canDelete,
  viewerCanAct,
  shareUrl,
  handle,
  avatarSrc,
  avatarStyle,
}: {
  quoteId: number
  likeCount: number
  replyCount: number
  repostCount: number
  liked: boolean
  reposted: boolean
  canDelete: boolean
  viewerCanAct: boolean
  shareUrl: string | null
  handle: string
  avatarSrc: string
  avatarStyle?: CSSProperties
}) {
  return (
    <>
      {handle ? (
        <Link
          href={oldeProfilePath(handle)}
          className="olde-mosaic-poster"
          aria-label={`${oldePrefixedHandle(handle)} on wvrld`}
          title={oldePrefixedHandle(handle)}
          onClick={event => event.stopPropagation()}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={avatarSrc} alt="" style={avatarStyle} />
        </Link>
      ) : null}
      <Link
        href={oldeQuotePath(quoteId)}
        className="olde-mosaic-post"
        aria-label="Open post"
        onClick={event => event.stopPropagation()}
      />
      <QuoteActions
        quoteId={quoteId}
        initialCount={likeCount}
        initialLiked={liked}
        replyCount={replyCount}
        repostCount={repostCount}
        initialReposted={reposted}
        canDelete={canDelete}
        viewerCanAct={viewerCanAct}
        surface="mosaic"
        shareUrl={shareUrl}
      />
    </>
  )
}
