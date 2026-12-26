'use client'

import OldeAboutBoard from './OldeAboutBoard'
import OldeWindow from './OldeWindow'

/**
 * First-landing welcome. Same window as About: drag, resize, ESC closes.
 */
export default function OldeWelcomeWindow({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  return (
    <OldeWindow
      id="welcome"
      title="Welcome"
      open={open}
      onClose={onClose}
      defaultSize={{ w: 560, h: 420 }}
      autoHeight
      cascade={0}
    >
      <OldeAboutBoard welcome />
    </OldeWindow>
  )
}
