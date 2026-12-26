import { after, NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { getArtifactAdminActor, getArtifactUser } from '@/lib/artifactAuth'
import {
  binaryPicturesOf,
  binaryPictureKey,
  type BinaryProduct,
} from '@/lib/binaryLab'
import {
  enrichBinaryPost,
  fileBinaryPost,
  lookupBinaryByToken,
  trashBinaryByToken,
} from '@/lib/binaryIngest'
import { clearBinaryLibraryCache } from '@/lib/binaryLabLoad'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const maxDuration = 60

function asProduct(value: unknown): BinaryProduct {
  return value === 'image' ? 'image' : 'text'
}

function urlIdFrom(raw: unknown): number | null {
  const id = typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? ''), 10)
  return Number.isFinite(id) && id > 0 ? id : null
}

function feedOf(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== 'object') return {}
  const feed = (data as { feedItem?: unknown }).feedItem
  return feed && typeof feed === 'object' ? (feed as Record<string, unknown>) : {}
}

/**
 * DELETE { id, imageUrl? } — drop one still from a tweet gallery, or trash
 * the URL row when it is the last picture / a text card.
 */
export async function DELETE(request: NextRequest) {
  const admin = await getArtifactAdminActor()
  if (!admin?.email || !admin.profile) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await request.json().catch(() => ({}))) as {
    id?: unknown
    imageUrl?: unknown
  }
  const id = urlIdFrom(body.id)
  if (!id) return NextResponse.json({ error: 'bad_request' }, { status: 400 })

  const row = await prisma.uRL.findUnique({
    where: { id },
    select: { id: true, url: true, image1: true, classificationData: true, isTrashed: true },
  })
  if (!row || row.isTrashed) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : ''
  const pictures = binaryPicturesOf({
    url: row.url,
    image1: row.image1,
    feed: feedOf(row.classificationData),
  })
  const dropKey = imageUrl ? binaryPictureKey(imageUrl) : ''
  const kept = dropKey
    ? pictures.filter(url => binaryPictureKey(url) !== dropKey)
    : []

  if (!imageUrl || kept.length === 0) {
    await prisma.uRL.update({
      where: { id },
      data: { isTrashed: true },
    })
    clearBinaryLibraryCache()
    return NextResponse.json({ ok: true, trashed: true })
  }

  const record = row.classificationData && typeof row.classificationData === 'object'
    ? { ...(row.classificationData as Record<string, unknown>) }
    : {}
  const feed = feedOf(row.classificationData)
  record.feedItem = { ...feed, images: kept }
  await prisma.uRL.update({
    where: { id },
    data: {
      image1: kept[0],
      classificationData: record as Prisma.InputJsonValue,
    },
  })
  clearBinaryLibraryCache()
  return NextResponse.json({ ok: true, trashed: false, remaining: kept.length })
}

/** GET ?token= — reattach a Binary ingest to the utility bar. */
export async function GET(request: NextRequest) {
  const viewer = await getArtifactUser()
  if (!viewer?.email || !viewer.profile) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }
  const token = request.nextUrl.searchParams.get('token')?.trim() || ''
  const product = asProduct(request.nextUrl.searchParams.get('product'))
  if (!token) return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  const found = await lookupBinaryByToken(token, product)
  if (!found) return NextResponse.json({ items: [] })
  return NextResponse.json({
    ok: true,
    id: found.urlId,
    items: found.items,
    phase: found.phase,
  })
}

/**
 * POST { text, imageUrl?, imageUrls?, clientToken, product, enrich?, id? }
 * File a paste into the URL library, then Kubrick / CLIP / cluster after
 * the response (and again if the client asks to enrich).
 */
export async function POST(request: NextRequest) {
  const viewer = await getArtifactUser()
  if (!viewer?.email || !viewer.profile) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'bad_request' }, { status: 400 })

  const product = asProduct(body.product)
  const token = typeof body.clientToken === 'string' ? body.clientToken.trim() : ''
  const enrich = body.enrich === true
  const urlId = urlIdFrom(body.id)

  if (enrich) {
    if (!urlId && !token) return NextResponse.json({ error: 'bad_request' }, { status: 400 })
    const filed = urlId
      ? { urlId }
      : await lookupBinaryByToken(token, product)
    if (!filed) return NextResponse.json({ error: 'not_found' }, { status: 404 })
    const result = await enrichBinaryPost({
      urlId: filed.urlId,
      product,
      userId: viewer.id,
    })
    if (!result) return NextResponse.json({ error: 'not_found' }, { status: 404 })
    return NextResponse.json({
      ok: true,
      id: result.urlId,
      items: result.items,
      phase: result.phase,
    })
  }

  if (!token) return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  const text = typeof body.text === 'string' ? body.text : ''
  const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : ''
  const extra = Array.isArray(body.imageUrls)
    ? body.imageUrls.filter((url): url is string => typeof url === 'string' && url.trim().length > 0)
    : []
  const imageUrls = [...new Set([imageUrl, ...extra].filter(Boolean))]
  if (!text.trim() && !imageUrls.length) {
    return NextResponse.json({ error: 'empty' }, { status: 400 })
  }

  const result = await fileBinaryPost({
    text,
    imageUrls,
    product,
    userId: viewer.id,
    token,
  })

  after(() => {
    void enrichBinaryPost({
      urlId: result.urlId,
      product,
      userId: viewer.id,
    }).catch(() => undefined)
  })

  return NextResponse.json({
    ok: true,
    id: result.urlId,
    items: result.items,
    phase: result.phase,
  })
}

/** STOP chase: trash a fresh ingest by token. */
export async function PATCH(request: NextRequest) {
  const viewer = await getArtifactUser()
  if (!viewer?.email || !viewer.profile) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }
  const body = (await request.json().catch(() => null)) as { token?: unknown; stop?: unknown } | null
  const token = typeof body?.token === 'string' ? body.token.trim() : ''
  if (!token || body?.stop !== true) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
  const trashed = await trashBinaryByToken(token, viewer.id)
  return NextResponse.json({ ok: true, trashed })
}
