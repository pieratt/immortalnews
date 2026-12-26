import type { Metadata } from 'next'
import TheoryPaper from './TheoryPaper'

const title = 'p(taste): a theory of taste'
const description =
  'Taste is how well a choice does by what its situation is for. A rubber duck on a coffin gets 0.12, and 0.61 if the dead loved rubber ducks. By Ben Pieratt, with Claude.'

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, siteName: 'Taste.Tennis', type: 'article' },
  twitter: { card: 'summary_large_image', title, description },
}

export default function TasteTheoryPage() {
  return <TheoryPaper />
}
