'use client'

import { createPortal } from 'react-dom'
import type { CSSProperties, ReactNode } from 'react'
import type { OldePeekPlacement } from './oldePeek'

/**
 * The magnification hover: a large picture card that rides the cursor,
 * with optional credit/metadata underneath. Portaled to body so CSS
 * columns and overflow:hidden tiles cannot clip it.
 */
export default function OldeImagePeek({
  at,
  src,
  children,
}: {
  at: OldePeekPlacement
  src: string
  children?: ReactNode
}) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <div
      className="olde-peek-post"
      style={
        {
          left: at.left,
          top: at.top,
          transform: at.transform,
          '--olde-peek-max': `${at.maxHeight}px`,
        } as CSSProperties
      }
    >
      <div className="olde-quote-slab olde-peek-post-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" />
      </div>
      {children}
    </div>,
    document.body,
  )
}
