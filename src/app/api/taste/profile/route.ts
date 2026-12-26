import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

/**
 * GET /api/taste/profile        — own profile via cookie
 * GET /api/taste/profile?id=…   — public (unlisted) profile by player id
 *
 * Returns the player's vote record plus, per vote, the crowd mean for the
 * same cell — so the profile can show where they sit vs. consensus.
 */
export async function GET(req: NextRequest) {
  const sharedId = req.nextUrl.searchParams.get('id')
  const playerId = sharedId || req.cookies.get('taste_player')?.value

  if (!playerId) return NextResponse.json({ player: null, votes: [] })

  const player = await prisma.tastePlayer.findUnique({ where: { id: playerId } })
  if (!player) return NextResponse.json({ player: null, votes: [] })

  const votes = await prisma.tasteVote.findMany({
    where: { playerId },
    include: {
      context: { select: { id: true, slug: true, label: true, imageUrl: true } },
      choice: { select: { id: true, slug: true, label: true, imageUrl: true } },
    },
    orderBy: { createdAt: 'desc' },
  })

  // Crowd means for every cell this player voted on
  const cellVotes = votes.length
    ? await prisma.tasteVote.groupBy({
        by: ['contextId', 'choiceId'],
        where: { OR: votes.map((v) => ({ contextId: v.contextId, choiceId: v.choiceId })) },
        _avg: { score: true },
        _count: true,
      })
    : []
  const crowd = new Map(cellVotes.map((c) => [`${c.contextId}:${c.choiceId}`, { mean: c._avg.score, n: c._count }]))

  const rows = votes.map((v) => {
    const cell = crowd.get(`${v.contextId}:${v.choiceId}`)
    return {
      context: v.context,
      choice: v.choice,
      score: v.score,
      crowdMean: cell?.mean ? Math.round(cell.mean * 100) / 100 : null,
      crowdN: cell?.n ?? 0,
      createdAt: v.createdAt,
    }
  })

  // Divergence: mean |your score - crowd mean| over cells with >1 voter
  const diffs = rows
    .filter((r) => r.crowdN > 1 && r.crowdMean !== null)
    .map((r) => Math.abs(r.score - (r.crowdMean as number)))
  const divergence = diffs.length
    ? Math.round((diffs.reduce((s, x) => s + x, 0) / diffs.length) * 100) / 100
    : null

  return NextResponse.json({
    player: { id: player.id, handle: player.handle, createdAt: player.createdAt, isOwn: !sharedId },
    votes: rows,
    divergence,
  })
}
