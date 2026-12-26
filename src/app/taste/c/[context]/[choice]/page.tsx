import type { Metadata } from 'next'
import { prisma } from '@/lib/prisma'
import CellView from './CellView'

type Params = Promise<{ context: string; choice: string }>

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { context, choice } = await params
  const [ctx, ch] = await Promise.all([
    prisma.tasteCard.findUnique({ where: { slug: context } }),
    prisma.tasteCard.findUnique({ where: { slug: choice } }),
  ])
  const title = ctx && ch ? `${ch.label} at ${ctx.label} — Taste.Tennis` : 'Taste.Tennis'
  const description = 'How tasteful? Cast your judgment.'
  return {
    title,
    description,
    openGraph: { title, description },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export default async function CellPage({ params }: { params: Params }) {
  const { context, choice } = await params
  return <CellView contextSlug={context} choiceSlug={choice} />
}
