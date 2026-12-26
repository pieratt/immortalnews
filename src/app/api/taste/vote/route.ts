import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emptyHistogram, isValidScore } from '@/lib/tasteScore'

export const dynamic = 'force-dynamic'

/**
 * POST /api/taste/vote — { contextId, choiceId, score (1–3) }
 * Creates the anonymous player on first vote (cookie `taste_player`).
 * Returns the crowd distribution for the cell after the vote lands.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  const contextId = Number(body?.contextId)
  const choiceId = Number(body?.choiceId)
  const score = Number(body?.score)

  if (!Number.isInteger(contextId) || !Number.isInteger(choiceId) || !isValidScore(score)) {
    return NextResponse.json({ error: 'invalid vote' }, { status: 400 })
  }

  const [context, choice] = await Promise.all([
    prisma.tasteCard.findUnique({ where: { id: contextId } }),
    prisma.tasteCard.findUnique({ where: { id: choiceId } }),
  ])
  if (!context || context.kind !== 'context' || !choice || choice.kind !== 'choice') {
    return NextResponse.json({ error: 'unknown cell' }, { status: 400 })
  }

  let playerId = req.cookies.get('taste_player')?.value || null
  let isNewPlayer = false
  if (playerId) {
    const exists = await prisma.tastePlayer.findUnique({ where: { id: playerId } })
    if (!exists) playerId = null
  }
  if (!playerId) {
    const player = await prisma.tastePlayer.create({ data: {} })
    playerId = player.id
    isNewPlayer = true
  }

  await prisma.tasteVote.upsert({
    where: { playerId_contextId_choiceId: { playerId, contextId, choiceId } },
    update: { score },
    create: { playerId, contextId, choiceId, score },
  })

  const votes = await prisma.tasteVote.findMany({
    where: { contextId, choiceId },
    select: { score: true },
  })
  const histogram = emptyHistogram()
  for (const v of votes) {
    if (v.score >= 1 && v.score <= 3) histogram[v.score - 1]++
  }
  const n = votes.length
  const mean = n ? votes.reduce((s, v) => s + v.score, 0) / n : 0
  const above = votes.filter((v) => v.score > score).length

  const res = NextResponse.json({
    ok: true,
    cell: {
      n,
      mean: Math.round(mean * 100) / 100,
      histogram,
      yourScore: score,
      stricterThanPct: n > 1 ? Math.round((above / (n - 1)) * 100) : null,
    },
  })

  if (isNewPlayer || !req.cookies.get('taste_player')) {
    res.cookies.set('taste_player', playerId, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 365 * 5,
      path: '/',
    })
  }
  return res
}
