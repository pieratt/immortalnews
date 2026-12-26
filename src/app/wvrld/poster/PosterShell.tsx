import type { ReactNode } from 'react'
import Link from 'next/link'
import { wvrldPrivacyPath, wvrldSmsPath, wvrldTermsPath } from '@/lib/wvrldRoutes'
import type { ShelfKind, ShelfViewer } from '@/lib/shelfShared'
import ShelfAdd from '../shelf/ShelfAdd'
import ShelfLookSwitch from '../shelf/ShelfLookSwitch'
import PosterMenu from './PosterMenu'
import './poster.css'

/**
 * Frame for a shelf page in the Poster look: the page, the small print,
 * and the corner menu that holds everything there is to press (Add, the
 * viewer's profile, Settings, About, and the way back to everyone).
 */
export default function PosterShell({
  viewer,
  viewerBanner,
  kind,
  here,
  children,
}: {
  viewer: ShelfViewer
  /** Banner behind the composer's poster line. */
  viewerBanner: string
  /** The one shelf this page shows, if it shows only one. */
  kind: ShelfKind | null
  /** Whose page this is, for the corner menu. */
  here: 'everyone' | 'mine' | 'other'
  children: ReactNode
}) {
  return (
    <>
      <div className="poster">
        {children}

        <footer className="poster-foot">
          <div className="poster-wrap poster-foot-in">
            <nav className="poster-foot-links" aria-label="Small print">
              <Link className="poster-foot-link" href={wvrldPrivacyPath()}>Privacy</Link>
              <Link className="poster-foot-link" href={wvrldTermsPath()}>Terms</Link>
              <Link className="poster-foot-link" href={wvrldSmsPath()}>SMS</Link>
            </nav>
            <div className="poster-foot-links" role="group" aria-label="Look">
              <span className="poster-foot-label">Look</span>
              <ShelfLookSwitch look="poster" className="poster-foot-link" />
            </div>
          </div>
        </footer>
      </div>
      <PosterMenu viewer={viewer} kind={kind} here={here} />
      {/* Outside .poster: the Add window is one of the site's windows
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
