import type { Metadata } from 'next'
import { prisma } from '@/lib/prisma'
import { computeVerdict } from '@/lib/tasteVerdict'
import ProfileView from '../../ProfileView'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const votes = await prisma.tasteVote.findMany({
    where: { playerId: id },
    select: { score: true, choiceId: true },
  })
  const verdict = computeVerdict(votes)
  const description = verdict
    ? `${votes.length} judgments — ${verdict.verdict}. ${verdict.statement ?? ''}`.trim()
    : `A taste record with ${votes.length} judgment${votes.length === 1 ? '' : 's'}.`

  return {
    title: 'Taste.Tennis — A Record',
    description,
    openGraph: { title: 'Taste.Tennis — A Record', description },
    twitter: { card: 'summary_large_image', title: 'Taste.Tennis — A Record', description },
  }
}

export default async function SharedTasteRecord({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <ProfileView sharedId={id} />
}
