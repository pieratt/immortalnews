import Link from 'next/link'
import type { ReactNode } from 'react'
import SandHeartIcon from '../SandHeartIcon'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'

/**
 * Fixed rails framing the stack column (twitter-style), right-aligned
 * against the column's left hairline. The site variant carries the
 * wordmark + nav; passing an identity block (profile stacks) swaps the
 * front-page chrome for avatar/bio at the top with the heartbreak home
 * mark and a login button sitting lower in the same alignment. The right
 * rail is the empty balancing frame the attribution meta aligns to.
 */
export default function StackRails({
  identity,
  viewToggle,
}: {
  identity?: ReactNode
  viewToggle?: ReactNode
}) {
  return (
    <>
      <aside className="sand-vstack-rail is-left">
        {identity ? (
          <>
            {identity}
            {viewToggle && (
              <nav className="sand-vstack-rail-nav" aria-label="View">
                {viewToggle}
              </nav>
            )}
            <div className="sand-vstack-rail-home">
              <Link className="sand-vstack-rail-heart" href={WWWISH_PREFIX} aria-label="Home" title="Home">
                <SandHeartIcon />
              </Link>
              <Link className="sand-vstack-rail-login" href="/login">Log in</Link>
            </div>
          </>
        ) : (
          <>
            <Link className="sand-vstack-rail-logo" href={WWWISH_PREFIX} aria-label="wwwish you were here">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/wwwish-you-were-here.svg" alt="wwwish you were here" width={400} height={204} />
            </Link>
            <nav className="sand-vstack-rail-nav" aria-label="Site">
              <Link href={WWWISH_PREFIX}>Home</Link>
              <Link href={`${WWWISH_PREFIX}/new`}>New Postcard</Link>
              <Link href={`${WWWISH_PREFIX}/bookmarks`}>Bookmarks</Link>
              <Link href={`${WWWISH_PREFIX}/activity`}>Activity</Link>
              <Link href={`${WWWISH_PREFIX}/members`}>Members</Link>
              {viewToggle}
            </nav>
          </>
        )}
      </aside>
      <aside className="sand-vstack-rail is-right" aria-hidden="true" />
    </>
  )
}
