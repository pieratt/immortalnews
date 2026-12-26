import type { Metadata } from 'next'
import Link from 'next/link'

const description = 'How tasteful? Taste.Tennis — judge the pairing, watch the score change as the room or the object stays put.'

export const metadata: Metadata = {
  title: 'Taste.Tennis',
  description,
  openGraph: {
    title: 'Taste.Tennis',
    description,
    siteName: 'Taste.Tennis',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Taste.Tennis',
    description,
  },
}

export default function TasteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#000',
        color: '#fff',
        fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif",
        colorScheme: 'dark',
      }}
    >
      <div style={{ maxWidth: 560, margin: '0 auto', padding: '28px 20px 80px' }}>
        <header
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            marginBottom: 36,
          }}
        >
          <Link href="/taste" style={{ color: '#fff', textDecoration: 'none', fontWeight: 700, fontSize: 18, letterSpacing: 2 }}>
            TASTE.TENNIS
          </Link>
          <nav style={{ display: 'flex', gap: 18, fontSize: 12 }}>
            <Link href="/taste" style={{ color: '#fff', textDecoration: 'none' }}>Play</Link>
            <Link href="/taste/me" style={{ color: '#fff', textDecoration: 'none' }}>My Record</Link>
            <Link href="/taste/stats" style={{ color: '#fff', textDecoration: 'none' }}>The Data</Link>
          </nav>
        </header>
        {children}
      </div>
    </div>
  )
}
