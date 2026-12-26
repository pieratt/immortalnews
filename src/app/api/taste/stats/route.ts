import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

/**
 * GET /api/taste/stats — the whole matrix, guts exposed.
 * Per cell: n, mean, sd. Per context: discrimination (spread of its cell
 * means — flat contexts accept anything, spiky ones discriminate hard).
 * Per choice: charge (how much its tastefulness swings across contexts).
 */
export async function GET() {
  const [cards, votes, playerCount] = await Promise.all([
    prisma.tasteCard.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } }),
    prisma.tasteVote.findMany({ select: { contextId: true, choiceId: true, score: true } }),
    prisma.tastePlayer.count(),
  ])

  const contexts = cards.filter((c) => c.kind === 'context')
  const choices = cards.filter((c) => c.kind === 'choice')

  const byCell = new Map<string, number[]>()
  for (const v of votes) {
    const key = `${v.contextId}:${v.choiceId}`
    const arr = byCell.get(key) || []
    arr.push(v.score)
    byCell.set(key, arr)
  }

  const stat = (scores: number[]) => {
    const n = scores.length
    if (!n) return { n: 0, mean: null as number | null, sd: null as number | null }
    const mean = scores.reduce((s, x) => s + x, 0) / n
    const sd = n > 1 ? Math.sqrt(scores.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : 0
    return { n, mean: Math.round(mean * 100) / 100, sd: Math.round(sd * 100) / 100 }
  }

  const cells: Record<string, { n: number; mean: number | null; sd: number | null }> = {}
  for (const ctx of contexts) {
    for (const ch of choices) {
      const key = `${ctx.id}:${ch.id}`
      cells[key] = stat(byCell.get(key) || [])
    }
  }

  const spread = (means: number[]) => {
    if (means.length < 2) return null
    const m = means.reduce((s, x) => s + x, 0) / means.length
    return Math.round(Math.sqrt(means.reduce((s, x) => s + (x - m) ** 2, 0) / means.length) * 100) / 100
  }

  const contextStats = contexts.map((ctx) => {
    const means = choices
      .map((ch) => cells[`${ctx.id}:${ch.id}`])
      .filter((c) => c.mean !== null)
      .map((c) => c.mean as number)
    return {
      id: ctx.id,
      slug: ctx.slug,
      label: ctx.label,
      imageUrl: ctx.imageUrl,
      cellsVoted: means.length,
      // High = this context discriminates hard between choices.
      discrimination: spread(means),
    }
  })

  const choiceStats = choices.map((ch) => {
    const means = contexts
      .map((ctx) => cells[`${ctx.id}:${ch.id}`])
      .filter((c) => c.mean !== null)
      .map((c) => c.mean as number)
    return {
      id: ch.id,
      slug: ch.slug,
      label: ch.label,
      imageUrl: ch.imageUrl,
      cellsVoted: means.length,
      // High = the object's tastefulness depends heavily on where it is.
      charge: spread(means),
    }
  })

  // Most contested cells: highest sd with a minimum sample
  const contested = Object.entries(cells)
    .filter(([, c]) => c.n >= 3 && c.sd !== null)
    .sort((a, b) => (b[1].sd as number) - (a[1].sd as number))
    .slice(0, 10)
    .map(([key, c]) => {
      const [ctxId, chId] = key.split(':').map(Number)
      const ctx = contexts.find((x) => x.id === ctxId)
      const ch = choices.find((x) => x.id === chId)
      return {
        context: ctx?.label,
        choice: ch?.label,
        contextSlug: ctx?.slug,
        choiceSlug: ch?.slug,
        ...c,
      }
    })

  return NextResponse.json({
    totalVotes: votes.length,
    totalPlayers: playerCount,
    contexts: contextStats,
    choices: choiceStats,
    cells,
    contested,
  })
}
