import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import { parseOldeUndoPayload, type OldeQuoteUndoSnapshot } from '@/lib/oldeUndo'
import { isOldePictureLayout } from '@/lib/oldeTechShared'

export const runtime = 'nodejs'

async function restoreQuote(snapshot: OldeQuoteUndoSnapshot, asAdmin: boolean, viewerId: string) {
  const existing = await prisma.quote.findUnique({
    where: { id: snapshot.id },
    select: { id: true, userId: true },
  })
  if (existing && existing.userId !== viewerId && !asAdmin) {
    return { ok: false as const, error: 'forbidden' }
  }
  if (!existing && snapshot.userId !== viewerId && !asAdmin) {
    return { ok: false as const, error: 'forbidden' }
  }

  const createdAt = new Date(snapshot.createdAt)
  const layout =
    snapshot.pictureLayout &&
    snapshot.pictureLayout !== 'masonry' &&
    isOldePictureLayout(snapshot.pictureLayout)
      ? snapshot.pictureLayout
      : null
  const data = {
    userId: snapshot.userId,
    userProfileId: snapshot.userProfileId,
    text: snapshot.text,
    comment: snapshot.comment,
    imageUrl: snapshot.imageUrl,
    links: (snapshot.links ?? Prisma.JsonNull) as Prisma.InputJsonValue,
    kind: snapshot.kind,
    pictureLayout: layout,
    citation: snapshot.citation,
    authorId: snapshot.authorId,
    workId: snapshot.workId,
    replyToId: snapshot.replyToId,
    visibility: snapshot.visibility === 'private' ? 'private' : 'public',
    queueFrom: snapshot.queueFrom,
    createdAt: Number.isNaN(createdAt.getTime()) ? undefined : createdAt,
  }

  if (existing) {
    await prisma.quote.update({
      where: { id: snapshot.id },
      data,
    })
  } else {
    try {
      await prisma.quote.create({
        data: { id: snapshot.id, ...data },
      })
    } catch {
      await prisma.quote.create({
        data: { id: snapshot.id, ...data, replyToId: null },
      })
    }
    await prisma.$executeRaw`
      SELECT setval(
        pg_get_serial_sequence('"Quote"', 'id'),
        (SELECT COALESCE(MAX(id), 1) FROM "Quote")
      )
    `
  }

  if (snapshot.workId && snapshot.workImageUrl !== undefined) {
    await prisma.quoteWork.updateMany({
      where: { id: snapshot.workId },
      data: { imageUrl: snapshot.workImageUrl },
    })
  }

  if (snapshot.visibility === 'private' && snapshot.queueFrom) {
    await prisma.quote.updateMany({
      where: { replyToId: snapshot.id, visibility: 'public' },
      data: { visibility: 'private' },
    })
    await prisma.archiveQueueClaim.updateMany({
      where: { quoteId: snapshot.id, status: 'posted' },
      data: { status: 'pending' },
    })
  }

  return { ok: true as const }
}

/** POST /api/quotes/undo — restore quote snapshots from Cmd+Z. */
export async function POST(request: NextRequest) {
  const viewer = await getArtifactUser()
  if (!viewer?.email) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const quotes = parseOldeUndoPayload(body)
  if (!quotes) return NextResponse.json({ error: 'bad_request' }, { status: 400 })

  const admin = isSiteAdmin(viewer)
  for (const snapshot of quotes) {
    const result = await restoreQuote(snapshot, admin, viewer.id)
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 403 })
    }
  }

  return NextResponse.json({ ok: true, restored: quotes.map(quote => quote.id) })
}
