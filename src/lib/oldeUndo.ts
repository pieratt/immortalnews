/**
 * Session undo for queue arrange and post edits. Snapshots are the
 * quote fields as they were before a mutation; restore writes them
 * back verbatim (no librarian, no unfurl).
 */

import { applyOldeGalleryOrder, parseOldeLinks, type OldeGalleryItem } from './oldeLinks'

export type OldeQuoteUndoSnapshot = {
  id: number
  userId: string
  userProfileId: number
  text: string
  comment: string | null
  imageUrl: string | null
  links: unknown
  kind: string | null
  pictureLayout: string | null
  citation: string | null
  authorId: number | null
  workId: number | null
  workImageUrl: string | null
  replyToId: number | null
  visibility: string
  queueFrom: string | null
  createdAt: string
}

export type OldeUndoQuoteInput = {
  id: number
  userId: string
  userProfileId: number
  text: string
  comment?: string | null
  imageUrl?: string | null
  links?: unknown
  kind?: string | null
  pictureLayout?: string | null
  citation?: string | null
  authorId?: number | null
  workId?: number | null
  work?: { imageUrl?: string | null } | null
  replyToId?: number | null
  visibility: string
  queueFrom?: string | null
  createdAt: Date | string
}

export function snapshotOldeQuote(
  quote: OldeUndoQuoteInput,
  gallery?: OldeGalleryItem[],
): OldeQuoteUndoSnapshot {
  const createdAt =
    quote.createdAt instanceof Date ? quote.createdAt.toISOString() : String(quote.createdAt)
  const base: OldeQuoteUndoSnapshot = {
    id: quote.id,
    userId: quote.userId,
    userProfileId: quote.userProfileId,
    text: quote.text ?? '',
    comment: quote.comment ?? null,
    imageUrl: quote.imageUrl ?? null,
    links: quote.links ?? null,
    kind: quote.kind ?? null,
    pictureLayout: quote.pictureLayout ?? null,
    citation: quote.citation ?? null,
    authorId: quote.authorId ?? null,
    workId: quote.workId ?? null,
    workImageUrl: quote.work?.imageUrl ?? null,
    replyToId: quote.replyToId ?? null,
    visibility: quote.visibility,
    queueFrom: quote.queueFrom ?? null,
    createdAt,
  }
  if (!gallery?.length) return base
  const applied = applyOldeGalleryOrder(parseOldeLinks(quote.links), gallery, quote.text ?? '')
  return {
    ...base,
    imageUrl: applied.imageUrl,
    links: applied.links,
    text: applied.text,
  }
}

function asId(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    const id = Number.parseInt(value, 10)
    return Number.isFinite(id) && id > 0 ? id : null
  }
  return null
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

/** Body `{ quotes: Snapshot[] }` from Cmd+Z. */
export function parseOldeUndoPayload(body: unknown): OldeQuoteUndoSnapshot[] | null {
  if (!body || typeof body !== 'object') return null
  const quotes = (body as { quotes?: unknown }).quotes
  if (!Array.isArray(quotes) || !quotes.length) return null
  const out: OldeQuoteUndoSnapshot[] = []
  for (const row of quotes) {
    if (!row || typeof row !== 'object') continue
    const rec = row as Record<string, unknown>
    const id = asId(rec.id)
    const userId = asString(rec.userId)
    const userProfileId = asId(rec.userProfileId)
    const visibility = asString(rec.visibility)
    const createdAt = asString(rec.createdAt)
    if (!id || !userId || !userProfileId || !visibility || !createdAt) continue
    out.push({
      id,
      userId,
      userProfileId,
      text: typeof rec.text === 'string' ? rec.text : '',
      comment: asString(rec.comment),
      imageUrl: asString(rec.imageUrl),
      links: rec.links ?? null,
      kind: asString(rec.kind),
      pictureLayout: asString(rec.pictureLayout),
      citation: asString(rec.citation),
      authorId: asId(rec.authorId),
      workId: asId(rec.workId),
      workImageUrl: asString(rec.workImageUrl),
      replyToId: asId(rec.replyToId),
      visibility: visibility === 'private' ? 'private' : 'public',
      queueFrom: asString(rec.queueFrom),
      createdAt,
    })
  }
  return out.length ? out : null
}
