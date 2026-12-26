import type { Metadata } from 'next'
import { mono, sans } from '../fonts'
import Cards from './Cards'
import '../theory.css'
import './cards.css'

export const metadata: Metadata = { title: 'p(taste): images', robots: { index: false, follow: false } }

/**
 * The images for posting p(taste), drawn from the same numbers as the page.
 * All of them in a column, or one alone at full size with ?only=duck (or funeral,
 * loved, jeep, og), which is how the PNGs are made.
 */
export default async function TheoryCardsPage({ searchParams }: { searchParams: Promise<{ only?: string }> }) {
  const { only } = await searchParams
  return (
    <div className={`tc-page ${sans.variable} ${mono.variable}`}>
      <Cards only={only} />
    </div>
  )
}
