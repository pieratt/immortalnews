import type { Metadata } from 'next'
import TheoryPaper from './TheoryPaper'

const title = 'A Theory of Taste: the long draft'
const description =
  'Taste is a measure of a subject’s success within an environment’s intent. Four propositions, nine worked studies and what follows from them. By Ben Pieratt, with Claude.'

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, siteName: 'Taste.Tennis', type: 'article' },
  twitter: { card: 'summary_large_image', title, description },
}

/** The longer, earlier draft of the argument. The short version is the page above this one, /taste/theory. */
export default function TasteTheoryFullPage() {
  return <TheoryPaper />
}
