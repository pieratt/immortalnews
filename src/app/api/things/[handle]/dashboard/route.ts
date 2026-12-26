import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import {
  applyOldeDashboardOp,
  defaultOldeDashboardOrder,
  isOldeDashboardCardId,
  oldeDashboardState,
  parseOldeDashboardOrder,
  resolveOldeDashboardQuotes,
  withOldeDashboardOrder,
  type OldeDashboardOp,
  type OldeDashboardState,
} from '@/lib/oldeDashboardOrder'
import { oldeProfileDashboardRows, selectOldeProfileFolderLeads } from '@/lib/oldeFeedPage'
import { loadOldeFeedCatalog } from '@/lib/oldeFeedLoad'
import { canonicalOldeAiHandle, oldeFolderHidden, oldeProfileSlugWhere } from '@/lib/oldeTechShared'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'

const OPS = new Set<OldeDashboardOp>(['front', 'back', 'hide', 'show', 'reorder'])

function sameState(a: OldeDashboardState, b: OldeDashboardState) {
  return a.order.join('|') === b.order.join('|')
    && a.hidden.join(',') === b.hidden.join(',')
    && a.skipped.join('|') === b.skipped.join('|')
}

/**
 * PATCH /api/things/[handle]/dashboard
 * `{ order }` saves a drag and keeps hidden posts.
 * `{ op, cardId, quoteId }` sends a card to the front, the back, onto the
 * dashboard, or off it.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const viewer = await getArtifactUser()
  if (!viewer?.email) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  const { handle } = await params
  const requested = decodeURIComponent(handle).toLowerCase()
  const canonical = canonicalOldeAiHandle(requested) ?? requested
  const profile = await prisma.userProfile.findFirst({
    where: { OR: oldeProfileSlugWhere(canonical) },
    select: { id: true, userId: true, imageHistory: true },
  })
  if (!profile) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (profile.userId !== viewer.id && !isSiteAdmin(viewer)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = await request.json().catch(() => null) as {
    op?: unknown
    order?: unknown
    cardId?: unknown
    quoteId?: unknown
  } | null
  const op = typeof body?.op === 'string' ? body.op : null
  if (op && !OPS.has(op as OldeDashboardOp)) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const state = oldeDashboardState(profile)
  const catalog = await loadOldeFeedCatalog()
  const hiddenFolders = oldeFolderHidden(profile)
  const quoteId = typeof body?.quoteId === 'number' ? body.quoteId : Number(body?.quoteId)
  const hasQuote = Number.isInteger(quoteId) && quoteId > 0
  const cardId = typeof body?.cardId === 'string' ? body.cardId : null

  let next: OldeDashboardState
  if (!op || op === 'reorder') {
    const order = parseOldeDashboardOrder(body?.order)
    if (!order.length) return NextResponse.json({ error: 'bad_request' }, { status: 400 })
    next = { ...state, order }
  } else {
    if ((op === 'hide' || op === 'show') && !hasQuote) {
      return NextResponse.json({ error: 'bad_request' }, { status: 400 })
    }
    if ((op === 'front' || op === 'back') && (!cardId || !isOldeDashboardCardId(cardId))) {
      return NextResponse.json({ error: 'bad_request' }, { status: 400 })
    }
    if (op === 'hide' || op === 'show') {
      const row = catalog.find(item => item.id === quoteId)
      if (!row || row.profileId !== profile.id || row.replyToId != null) {
        return NextResponse.json({ error: 'bad_request' }, { status: 400 })
      }
    }
    const leads = selectOldeProfileFolderLeads(catalog, profile.id, hiddenFolders, state.hidden)
    const resolved = resolveOldeDashboardQuotes(state, leads)
    const cardForQuote = hasQuote
      ? resolved.find(card => card.quoteId === quoteId)?.cardId ?? null
      : null
    next = applyOldeDashboardOp(state, op as OldeDashboardOp, {
      cardId,
      quoteId: hasQuote ? quoteId : null,
      defaultOrder: defaultOldeDashboardOrder(leads, state.skipped),
      cardForQuote,
    })
  }

  if (!sameState(state, next)) {
    const history = withOldeDashboardOrder(profile.imageHistory, next)
    await prisma.userProfile.update({
      where: { id: profile.id },
      data: { imageHistory: history as Prisma.InputJsonValue },
    })
  }

  const listedIds = oldeProfileDashboardRows(catalog, profile.id, hiddenFolders, next)
    .flatMap(row => row.ids)
  return NextResponse.json({
    ok: true,
    order: next.order,
    hidden: next.hidden,
    skipped: next.skipped,
    listedIds,
  })
}
