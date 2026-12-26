import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emptyHistogram } from '@/lib/tasteScore'

export const dynamic = 'force-dynamic'

/**
 * GET /api/taste/cell?context=<slug>&choice=<slug>
 * One cell in full: both cards, crowd histogram, and the caller's own
 * score if they've judged it. Powers the /taste/c/[context]/[choice] page.
 */
export async function GET(req: NextRequest) {
  const contextSlug = req.nextUrl.searchParams.get('context')
  const choiceSlug = req.nextUrl.searchParams.get('choice')
  if (!contextSlug || !choiceSlug) {
    return NextResponse.json({ error: 'missing slugs' }, { status: 400 })
  }

  const [context, choice] = await Promise.all([
    prisma.tasteCard.findUnique({ where: { slug: contextSlug } }),
    prisma.tasteCard.findUnique({ where: { slug: choiceSlug } }),
  ])
  if (!context || context.kind !== 'context' || !choice || choice.kind !== 'choice') {
    return NextResponse.json({ error: 'unknown cell' }, { status: 404 })
  }

  const votes = await prisma.tasteVote.findMany({
    where: { contextId: context.id, choiceId: choice.id },
    select: { score: true, playerId: true },
  })
  const histogram = emptyHistogram()
  for (const v of votes) {
    if (v.score >= 1 && v.score <= 3) histogram[v.score - 1]++
  }
  const n = votes.length
  const mean = n ? Math.round((votes.reduce((s, v) => s + v.score, 0) / n) * 100) / 100 : null

  const playerId = req.cookies.get('taste_player')?.value
  const yourScore = playerId ? votes.find((v) => v.playerId === playerId)?.score ?? null : null

  const pub = (c: typeof context) => ({ id: c.id, slug: c.slug, label: c.label, imageUrl: c.imageUrl })
  return NextResponse.json({
    context: pub(context),
    choice: pub(choice),
    cell: { n, mean, histogram },
    yourScore,
  })
}
