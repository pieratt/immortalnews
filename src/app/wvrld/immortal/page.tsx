import type { Metadata } from 'next'
import ImmortalDay from './ImmortalDay'

export const metadata: Metadata = {
  title: { absolute: 'IMMORTAL' },
  description: 'Beauty and wisdom.',
  alternates: { types: { 'application/rss+xml': 'https://immortal.news/feed.xml' } },
  openGraph: { title: 'IMMORTAL', description: 'Beauty and wisdom.', type: 'website' },
  twitter: { card: 'summary', title: 'IMMORTAL', description: 'Beauty and wisdom.' },
}

/** `/immortal` — the front page: today's. */
export default function ImmortalPage() {
  return <ImmortalDay day={null} />
}
