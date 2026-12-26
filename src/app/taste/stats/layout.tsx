import type { Metadata } from 'next'

const description =
  'The guts of Taste.Tennis, live: the full context × choice matrix, which rooms discriminate hardest, which objects are most volatile, and where the crowd splits.'

export const metadata: Metadata = {
  title: 'Taste.Tennis — The Data',
  description,
  openGraph: { title: 'Taste.Tennis — The Data', description },
  twitter: { card: 'summary_large_image', title: 'Taste.Tennis — The Data', description },
}

export default function TasteStatsLayout({ children }: { children: React.ReactNode }) {
  return children
}
