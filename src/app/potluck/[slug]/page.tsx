import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { loadPotluck, loadPotluckHead, loadPotluckViewer, potluckView } from '@/lib/potluck'
import { POTLUCK_KIND, potluckHeadline, potluckKindOf } from '@/lib/potluckShared'
import PotluckList from '../PotluckList'

type Props = { params: Promise<{ slug: string }> }

/**
 * What X shows under the link when it is posted. That happens before
 * the post exists, so the card has to stand on the kind alone; once the
 * thread is found, the asker's question names the page.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const potluck = /^[a-z0-9]{4,16}$/.test(slug) ? await loadPotluckHead(slug) : null
  if (!potluck) return {}
  const info = POTLUCK_KIND[potluckKindOf(potluck.kind)]
  const who = potluck.rootName || potluck.rootHandle
  const title = who ? `${info.title} — ${who}` : `${info.label}: a potluck`
  const description = potluck.rootText
    ? potluckHeadline(potluck.rootText)
    : `${info.invite} Reply on X and it lands on this list.`
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  }
}

/** `/potluck/{slug}` — the list. Anyone with the link can read it. */
export default async function PotluckPage({ params }: Props) {
  const { slug } = await params
  if (!/^[a-z0-9]{4,16}$/.test(slug)) notFound()
  const [potluck, viewer] = await Promise.all([loadPotluck(slug), loadPotluckViewer()])
  if (!potluck) notFound()
  return <PotluckList initial={await potluckView(potluck, viewer)} />
}
