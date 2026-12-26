import type { Metadata, Viewport } from 'next'
import './potluck.css'

const description = 'Ask for favorites on X. Everyone brings one, and the page sets the table.'

export const metadata: Metadata = {
  title: { absolute: 'Potluck' },
  description,
  openGraph: { title: 'Potluck', description, type: 'website' },
  twitter: { card: 'summary_large_image', title: 'Potluck', description },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#ffffff',
}

export const dynamic = 'force-dynamic'

/**
 * Potluck stands apart from the rest of the site: its own ground and
 * type, none of the site's rails.
 */
export default function PotluckLayout({ children }: { children: React.ReactNode }) {
  return <div className="pl-ground">{children}</div>
}
