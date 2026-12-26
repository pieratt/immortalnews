import { ImageResponse } from 'next/og'
import { computeVerdict } from '@/lib/tasteVerdict'

export const dynamic = 'force-dynamic'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'Taste.Tennis — a taste record'

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  let votes: Array<{ score: number; choiceId: number }> = []
  if (process.env.DATABASE_URL) {
    try {
      const { prisma } = await import('@/lib/prisma')
      votes = await prisma.tasteVote.findMany({
        where: { playerId: id },
        select: { score: true, choiceId: true },
      })
    } catch {
      /* Live votes are optional for the card. */
    }
  }
  const verdict = computeVerdict(votes)
  const countLine = `${votes.length} judgment${votes.length === 1 ? '' : 's'}`

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#000',
          color: '#fff',
          fontFamily: 'Helvetica, Arial, sans-serif',
        }}
      >
        <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: 8 }}>TASTE.TENNIS</div>
        <div style={{ fontSize: 36, color: '#999', marginTop: 46 }}>{countLine}</div>
        {verdict ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ fontSize: 76, fontWeight: 700, marginTop: 12 }}>{verdict.verdict}</div>
            {verdict.statement ? (
              <div style={{ fontSize: 32, color: '#999', marginTop: 22, fontStyle: 'italic' }}>{verdict.statement}</div>
            ) : null}
          </div>
        ) : (
          <div style={{ fontSize: 60, fontWeight: 700, marginTop: 12 }}>a taste record</div>
        )}
        <div style={{ fontSize: 22, color: '#555', marginTop: 56, letterSpacing: 3 }}>aenternet.com/taste</div>
      </div>
    ),
    size
  )
}
