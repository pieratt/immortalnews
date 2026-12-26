import type { ReactNode } from 'react'
import Link from 'next/link'
import { wvrldPrivacyPath, wvrldSmsPath, wvrldTermsPath } from '@/lib/wvrldRoutes'
import type { ShelfKind, ShelfViewer } from '@/lib/shelfShared'
import ShelfMark from './ShelfMark'
import ShelfAdd from './ShelfAdd'
import ShelfAction from './ShelfAction'
import ShelfLookSwitch from './ShelfLookSwitch'
import './shelf.css'

/**
 * Frame for a shelf page: the mark in the corner, the page, the closing
 * links, and the Add window. The front page and every profile share it.
 */
export default function ShelfShell({
  viewer,
  viewerBanner,
  kind,
  children,
}: {
  viewer: ShelfViewer
  /** Banner behind the composer's poster line. */
  viewerBanner: string
  /** The one shelf this page shows, if it shows only one. */
  kind: ShelfKind | null
  children: ReactNode
}) {
  return (
    <>
      <div className="shelf">
        <ShelfMark />
        {children}
        <footer className="shelf-wrap shelf-foot">
          <nav className="shelf-foot-links" aria-label="Site">
            <ShelfAction action="about" className="shelf-link">About</ShelfAction>
            <Link className="shelf-link" href={wvrldPrivacyPath()}>Privacy</Link>
            <Link className="shelf-link" href={wvrldTermsPath()}>Terms</Link>
            <Link className="shelf-link" href={wvrldSmsPath()}>SMS</Link>
          </nav>
          {/* This page is the Tiles look. The other looks are one press away. */}
          <div className="shelf-foot-links" role="group" aria-label="Look">
            <ShelfLookSwitch look="tiles" className="shelf-link" />
          </div>
        </footer>
      </div>
      {/* Outside .shelf: the Add window is one of the site's windows
          and keeps their type, not the shelf's. */}
      <ShelfAdd
        signedIn={Boolean(viewer)}
        viewerHandle={viewer?.handle ?? null}
        viewerName={viewer?.name ?? null}
        viewerBanner={viewerBanner}
        kind={kind}
      />
    </>
  )
}
