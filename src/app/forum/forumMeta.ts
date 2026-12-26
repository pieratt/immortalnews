import type { Metadata } from 'next'
import { FORUM_SITE_ORIGIN } from '@/lib/siteHosts'

/** The one line a pasted link shows. Nothing else rides along with it. */
export const FORUM_LINK_TITLE = 'The Exploder’s Club'

/**
 * Everything a link preview reads. The forum lives inside another product's
 * app, so it has to name itself in full or it unfurls as the host. The
 * description is cleared on purpose: the card is the name and the bomb
 * (opengraph-image.png, a capture of the front page), and no other words.
 */
export const forumMetadata: Metadata = {
  title: { absolute: FORUM_LINK_TITLE },
  metadataBase: new URL(FORUM_SITE_ORIGIN),
  description: null,
  openGraph: {
    title: FORUM_LINK_TITLE,
    url: '/',
    siteName: FORUM_LINK_TITLE,
    type: 'website',
  },
  twitter: { card: 'summary_large_image', title: FORUM_LINK_TITLE },
}
