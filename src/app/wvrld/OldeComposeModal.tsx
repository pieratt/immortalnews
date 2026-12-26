'use client'

import { useEffect, type ReactNode } from 'react'
import OldeWindow from './OldeWindow'
import OldeTabPull from './OldeTabPull'
import { WVRLD_EXTENSION_STORE_URL } from './OldeAboutBoard'

/**
 * Add as a desktop Window. Mosaic stays live underneath.
 * Open tabs and the extension install sit beneath the input.
 */
export default function OldeComposeModal({
  open,
  onClose,
  signedIn = true,
  head,
  children,
}: {
  open: boolean
  onClose: () => void
  signedIn?: boolean
  /** Tabs for the title row. Defaults to the single "Add" tab. */
  head?: ReactNode
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const focus = window.setTimeout(() => {
      document.getElementById('olde-quote-text')?.focus({ preventScroll: true })
    }, 40)
    return () => window.clearTimeout(focus)
  }, [open])

  return (
    <OldeWindow
      id="add"
      title="Add"
      open={open}
      onClose={onClose}
      defaultSize={{ w: 680, h: 480 }}
      autoHeight={false}
      cascade={2}
      className="olde-window olde-window-flush"
    >
      <div className="olde-window-fill olde-compose-body">
        <div className="olde-settings-head" data-drag-handle aria-label="Drag">
          <div className="olde-settings-tabs">
            {head ?? <span className="olde-settings-tab is-on">Add</span>}
          </div>
        </div>
        {children}
        <a
          className="olde-compose-install"
          href={WVRLD_EXTENSION_STORE_URL}
          target="_blank"
          rel="noreferrer"
        >
          install extension
        </a>
        <OldeTabPull signedIn={signedIn} />
      </div>
    </OldeWindow>
  )
}
