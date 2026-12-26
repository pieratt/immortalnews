'use client'

import OldeAboutBoard from './OldeAboutBoard'
import OldeWindow from './OldeWindow'

/**
 * About as a desktop Window: drag, resize, ratio memory.
 * Mosaic stays live underneath.
 */
export default function OldeAboutWindow({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  return (
    <OldeWindow
      id="about"
      title="?"
      open={open}
      onClose={onClose}
      defaultSize={{ w: 560, h: 420 }}
      autoHeight
      cascade={0}
    >
      <OldeAboutBoard />
    </OldeWindow>
  )
}
