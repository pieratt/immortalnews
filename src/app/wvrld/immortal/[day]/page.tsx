import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isImmortalDay, immortalDayFull } from '@/lib/immortalShared'
import ImmortalDay from '../ImmortalDay'

type Props = { params: Promise<{ day: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { day } = await params
  const title = isImmortalDay(day) ? `IMMORTAL, ${immortalDayFull(day)}` : 'IMMORTAL'
  return {
    title: { absolute: title },
    description: 'Beauty and wisdom.',
    alternates: { types: { 'application/rss+xml': 'https://immortal.news/feed.xml' } },
    openGraph: { title, description: 'Beauty and wisdom.', type: 'website' },
    twitter: { card: 'summary', title, description: 'Beauty and wisdom.' },
  }
}

/** `/immortal/2026-12-25` — an earlier day's page. */
export default async function ImmortalDayPage({ params }: Props) {
  const { day } = await params
  if (!isImmortalDay(day)) notFound()
  return <ImmortalDay day={day} />
}
