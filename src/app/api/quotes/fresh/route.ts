import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import {
  oldeParseFilterList,
  oldeParseTab,
  oldeQuoteFilterRow,
  oldeRowMatches,
  quoteInclude,
  type OldeFilterState,
} from '@/lib/oldeTech'
import { oldeLatestIdByKind } from '@/lib/oldeLinks'

export const runtime = 'nodejs'

const FRESH_TAKE = 20
const HEADS_TAKE = 80

/** GET /api/quotes/fresh?since=ID — how many newer posts match this view.
 *  GET /api/quotes/fresh?heads=1 — newest public id per kind (app dots). */
export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams
  if (search.get('heads') === '1') {
    // Kind dots only need enough to classify the newest posts. The full
    // quote graph (author, profile, counts) was being shipped on a timer.
    const quotes = await prisma.quote.findMany({
      where: { visibility: 'public' },
      orderBy: { createdAt: 'desc' },
      take: HEADS_TAKE,
      select: {
        id: true,
        kind: true,
        imageUrl: true,
        links: true,
        repostOf: { select: { kind: true, imageUrl: true, links: true } },
      },
    })
    return NextResponse.json({ latest: oldeLatestIdByKind(quotes) })
  }

  const since = Number(search.get('since'))
  if (!Number.isInteger(since) || since < 0) {
    return NextResponse.json({ count: 0 })
  }

  const handle = (search.get('handle') || '').trim().toLowerCase()
  const author = (search.get('author') || '').trim().toLowerCase()
  const work = (search.get('work') || '').trim().toLowerCase()

  const quotes = await prisma.quote.findMany({
    where: {
      visibility: 'public',
      id: { gt: since },
      ...(handle
        ? { userProfile: { OR: [{ slug: handle }, { username: handle }] } }
        : {}),
      ...(author ? { author: { slug: author } } : {}),
      ...(author && work ? { work: { slug: work } } : {}),
    },
    include: quoteInclude,
    orderBy: { id: 'desc' },
    take: FRESH_TAKE,
  })

  const state: OldeFilterState = {
    tab: oldeParseTab(search.get('tab') ?? undefined),
    kind: oldeParseFilterList(search.get('kind') ?? undefined),
    src: oldeParseFilterList(search.get('src') ?? undefined),
    member: oldeParseFilterList(search.get('member') ?? undefined),
    era: oldeParseFilterList(search.get('era') ?? undefined),
  }

  const matched = quotes.filter(quote => oldeRowMatches(oldeQuoteFilterRow(quote), state))
  return NextResponse.json({
    count: matched.length,
    latestId: matched[0]?.id ?? since,
  })
}
