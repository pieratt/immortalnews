import { Suspense } from 'react'
import type { Viewport } from 'next'
import { Newsreader } from 'next/font/google'
import './forum.css'
import './forum-phone.css'
import './forum-house-type.css'
import ForumProviders from './ForumProviders'
import { ForumShell } from './ForumBoard'
import { forumMetadata } from './forumMeta'
import ForumSkinRoot from './skins/ForumSkin'

/**
 * The reading serif a skin may ask for (see ./skins). It is only named here:
 * the browser fetches the file when a skin that uses it is on, and not before.
 */
const skinSerif = Newsreader({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  axes: ['opsz'],
  display: 'swap',
  preload: false,
  variable: '--forum-skin-serif',
})

export const metadata = forumMetadata

/**
 * The host app lays itself out 600 wide and shrinks to fit a phone. The forum
 * is built to the phone's own width instead, so type stays at its real size.
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
  themeColor: '#0a0a0a',
}

export default function ForumLayout({ children }: { children: React.ReactNode }) {
  return (
    <ForumProviders>
      <ForumSkinRoot fonts={skinSerif.variable}>
        <Suspense fallback={<p className="forum-empty">Loading…</p>}>
          <ForumShell>{children}</ForumShell>
        </Suspense>
      </ForumSkinRoot>
    </ForumProviders>
  )
}
