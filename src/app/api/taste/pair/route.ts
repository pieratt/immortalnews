import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

// Hold one side for a single return, then flip. Pattern:
//   Cigar@Funeral → Cigar@Derby → Katana@Derby → Katana@Church → …
// Each image lives for exactly two balls, then the other side takes over.
const VOLLEY_LENGTH = 1
const VOLLEY_COOKIE = 'taste_volley'

type Hold = 'context' | 'choice'
type VolleyState = { hold: Hold; holdId: number; streak: number }

const pub = (c: { id: number; slug: string; label: string; imageUrl: string | null }) => ({
  id: c.id,
  slug: c.slug,
  label: c.label,
  imageUrl: c.imageUrl,
})

function parseVolley(raw: string | undefined): VolleyState | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as VolleyState
    if ((v.hold === 'context' || v.hold === 'choice') && Number.isInteger(v.holdId) && Number.isInteger(v.streak)) {
      return v
    }
  } catch {
    /* ignore */
  }
  return null
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

/**
 * GET /api/taste/pair — next context × choice cell for this player.
 * Volleys hop side-to-side: keep one side for one return, then flip.
 * Pass ?prevContext=&prevChoice= after a vote so the rally can continue.
 * A fresh load (no prev) starts a new serve — ignores any stale cookie.
 */
export async function GET(req: NextRequest) {
  const playerId = req.cookies.get('taste_player')?.value || null
  const prevContext = Number(req.nextUrl.searchParams.get('prevContext')) || null
  const prevChoice = Number(req.nextUrl.searchParams.get('prevChoice')) || null
  const continuing = Boolean(prevContext && prevChoice)
  let volley = continuing ? parseVolley(req.cookies.get(VOLLEY_COOKIE)?.value) : null

  const cards = await prisma.tasteCard.findMany({
    where: { active: true, imageUrl: { not: null } },
    orderBy: { sortOrder: 'asc' },
  })
  const contexts = cards.filter((c) => c.kind === 'context')
  const choices = cards.filter((c) => c.kind === 'choice')
  const totalCells = contexts.length * choices.length

  let voted = new Set<string>()
  if (playerId) {
    const votes = await prisma.tasteVote.findMany({
      where: { playerId },
      select: { contextId: true, choiceId: true },
    })
    voted = new Set(votes.map((v) => `${v.contextId}:${v.choiceId}`))
  }

  type Pair = [typeof contexts[number], typeof choices[number]]
  const open: Pair[] = []
  for (const ctx of contexts) {
    for (const ch of choices) {
      if (!voted.has(`${ctx.id}:${ch.id}`)) open.push([ctx, ch])
    }
  }

  const activeVoteCount = totalCells - open.length

  if (open.length === 0) {
    const res = NextResponse.json({ done: true, voteCount: activeVoteCount, totalCells })
    res.cookies.delete(VOLLEY_COOKIE)
    return res
  }

  // Advance / start the rally based on the previous ball
  if (continuing) {
    if (!volley) {
      // First return after the serve — randomly pick which side stays put
      const hold: Hold = Math.random() < 0.5 ? 'context' : 'choice'
      volley = {
        hold,
        holdId: hold === 'context' ? prevContext! : prevChoice!,
        streak: 1,
      }
    } else if (volley.streak >= VOLLEY_LENGTH) {
      // Change ends: lock the side that was just moving
      const hold: Hold = volley.hold === 'context' ? 'choice' : 'context'
      volley = {
        hold,
        holdId: hold === 'context' ? prevContext! : prevChoice!,
        streak: 1,
      }
    } else {
      volley = { ...volley, streak: volley.streak + 1 }
    }
  }

  let pool = open
  if (volley) {
    const held = open.filter(([ctx, ch]) =>
      volley!.hold === 'context' ? ctx.id === volley!.holdId : ch.id === volley!.holdId
    )
    if (held.length > 0) {
      pool = held
    } else if (continuing) {
      // Held side exhausted — flip to the other side from the previous ball
      const otherHold: Hold = volley.hold === 'context' ? 'choice' : 'context'
      const otherId = otherHold === 'context' ? prevContext! : prevChoice!
      const flipped = open.filter(([ctx, ch]) =>
        otherHold === 'context' ? ctx.id === otherId : ch.id === otherId
      )
      if (flipped.length > 0) {
        pool = flipped
        volley = { hold: otherHold, holdId: otherId, streak: 1 }
      } else {
        volley = null
      }
    } else {
      volley = null
    }
  }

  const [context, choice] = pick(pool)

  // Cold serve: seed the volley from this pair so the first return can hold a side
  if (!continuing) {
    const hold: Hold = Math.random() < 0.5 ? 'context' : 'choice'
    volley = {
      hold,
      holdId: hold === 'context' ? context.id : choice.id,
      streak: 0,
    }
  }

  const res = NextResponse.json({
    context: pub(context),
    choice: pub(choice),
    voteCount: activeVoteCount,
    totalCells,
    volley: volley
      ? {
          hold: volley.hold,
          streak: volley.streak,
          length: VOLLEY_LENGTH,
        }
      : null,
  })

  if (volley) {
    res.cookies.set(VOLLEY_COOKIE, JSON.stringify(volley), {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7,
      path: '/',
    })
  } else {
    res.cookies.delete(VOLLEY_COOKIE)
  }

  return res
}
