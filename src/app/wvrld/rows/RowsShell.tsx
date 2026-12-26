import type { ReactNode } from 'react'
import Link from 'next/link'
import { wvrldPrivacyPath, wvrldSmsPath, wvrldTermsPath } from '@/lib/wvrldRoutes'
import type { ShelfKind, ShelfViewer } from '@/lib/shelfShared'
import ShelfAdd from '../shelf/ShelfAdd'
import { RowsRow } from './RowsParts'
import './rows.css'

/**
 * Frame for every page of the Rows site: the rows the page hands it,
 * then a closing row of small print, and the Add window.
 */
export default function RowsShell({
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
      <div className="rows">
        {children}
        <footer className="rows-foot">
          <RowsRow label={<p className="rows-tiny rows-mute">Site</p>}>
            <nav className="rows-words rows-tiny" aria-label="Small print">
              <Link className="rows-word" href={wvrldPrivacyPath()}>Privacy</Link>
              <Link className="rows-word" href={wvrldTermsPath()}>Terms</Link>
              <Link className="rows-word" href={wvrldSmsPath()}>SMS</Link>
            </nav>
          </RowsRow>
        </footer>
      </div>
      {/* Outside .rows: the Add window is one of the site's windows
          and keeps their type, not the page's. */}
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
