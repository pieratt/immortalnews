'use client'

import { type ReactNode } from 'react'
import { useOldeView } from './oldeView'

/**
 * Images-only still uses the picture gallery in Feed/Grid. Mosaic always
 * keeps whole posts so a photo grid stays one unit.
 */
export default function OldeRecordSwitch({
  galleryOnly,
  images,
  feed,
}: {
  galleryOnly: boolean
  images: ReactNode
  feed: ReactNode
}) {
  const { view } = useOldeView()
  const showImages = galleryOnly && view !== 'mosaic'
  return (
    <>
      <div hidden={showImages}>{feed}</div>
      {galleryOnly ? <div hidden={!showImages}>{images}</div> : null}
    </>
  )
}
