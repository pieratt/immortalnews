import { ImageResponse } from 'next/og'

export const dynamic = 'force-dynamic'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'Taste.Tennis — the data'

export default async function Image() {
  let votes = 0
  let players = 0
  if (process.env.DATABASE_URL) {
    try {
      const { prisma } = await import('@/lib/prisma')
      ;[votes, players] = await Promise.all([
        prisma.tasteVote.count(),
        prisma.tastePlayer.count(),
      ])
    } catch {
      /* Live counts are optional for the card. */
    }
  }
  const countLine =
    votes || players ? `${votes} votes · ${players} judges` : 'the data'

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
        <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: 8, color: '#fff' }}>TASTE.TENNIS</div>
        <div style={{ fontSize: 90, fontWeight: 700, marginTop: 40 }}>{countLine}</div>
        <div style={{ fontSize: 30, color: '#999', marginTop: 24 }}>
          The guts are the product. Every number recomputed live from the raw votes.
        </div>
        <div style={{ fontSize: 22, color: '#555', marginTop: 60, letterSpacing: 3 }}>aenternet.com/taste/stats</div>
      </div>
    ),
    size
  )
}
