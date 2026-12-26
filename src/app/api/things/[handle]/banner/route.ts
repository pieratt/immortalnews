import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { canEditMakerAesthetic } from '@/lib/makerSettingsAuth'
import { requireProfileEditor, sandAccessErrorResponse } from '@/lib/sandAccess'
import { cloudinaryUploadBytes } from '@/lib/cloudinaryUpload'
import {
  clampOldeBannerCrop,
  isOldeHistoryPermutation,
  oldeBannerCrops,
  oldeBannerHistory,
  reorderOldeImageHistory,
} from '@/lib/oldeTechShared'
import { prisma } from '@/lib/prisma'

// Profile banner (3:1 header) — same shape as the avatar route, writing
// UserProfile.headerUrl. Every upload is also remembered in imageHistory
// ({type:'header'} records, newest first) so members keep a banner
// collection: PATCH re-crowns an old one, DELETE ?url= drops one.
const BANNER_FOLDER = 'wvrld/headers'
const MAX_BYTES = 8 * 1024 * 1024
const HISTORY_MAX = 24

type HistoryRecord = { type?: unknown; url?: unknown }

async function findTargetProfile(handle: string) {
  return prisma.userProfile.findFirst({
    where: {
      OR: [
        { slug: handle.toLowerCase() },
        { username: handle.toLowerCase() },
      ],
    },
    select: { id: true, username: true, slug: true, headerUrl: true, imageHistory: true },
  })
}

async function authorize(handle: string) {
  const access = await requireProfileEditor()
  if (!access.ok) {
    return { error: sandAccessErrorResponse(access.code) }
  }
  const viewer = access.user
  if (!viewer.profile) {
    return { error: NextResponse.json({ error: 'Profile required' }, { status: 400 }) }
  }
  const target = await findTargetProfile(handle)
  if (!target) {
    return { error: NextResponse.json({ error: 'Maker not found' }, { status: 404 }) }
  }
  if (!canEditMakerAesthetic({ viewer, targetProfile: target })) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { target }
}

function historyOf(target: { imageHistory: unknown }): HistoryRecord[] {
  return Array.isArray(target.imageHistory) ? (target.imageHistory as HistoryRecord[]) : []
}

function isHeaderRecord(rec: HistoryRecord, url?: string) {
  return rec?.type === 'header' && (url === undefined || rec.url === url)
}

function withBanner(history: HistoryRecord[], url: string): Prisma.InputJsonValue {
  const next = [
    { type: 'header', url, usedAt: new Date().toISOString() },
    ...history.filter(rec => !isHeaderRecord(rec, url)),
  ]
  // Cap only the header records; other imageHistory types pass through.
  let headers = 0
  return next.filter(rec => (isHeaderRecord(rec) ? ++headers <= HISTORY_MAX : true)) as Prisma.InputJsonValue
}

function bannersJson(profile: { headerUrl: string | null; imageHistory: unknown }) {
  return {
    headerUrl: profile.headerUrl,
    banners: oldeBannerHistory(profile),
    crops: oldeBannerCrops(profile),
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params
  const { target, error } = await authorize(handle)
  if (error) return error

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File) || !file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'Choose an image file' }, { status: 400 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Image must be under 8 MB' }, { status: 400 })
  }

  try {
    const bytes = Buffer.from(await file.arrayBuffer())
    const hash = crypto.createHash('sha256').update(bytes).digest('hex')
    const uploaded = await cloudinaryUploadBytes(bytes, file.type, hash, BANNER_FOLDER)
    // A banner that was set before history existed is still part of the
    // collection — fold it in before the new one takes the crown.
    let history = historyOf(target)
    if (target.headerUrl && !history.some(rec => isHeaderRecord(rec, target.headerUrl!))) {
      history = withBanner(history, target.headerUrl) as HistoryRecord[]
    }
    const updated = await prisma.userProfile.update({
      where: { id: target.id },
      data: {
        headerUrl: uploaded.secureUrl,
        imageHistory: withBanner(history, uploaded.secureUrl),
      },
      select: { headerUrl: true, imageHistory: true },
    })
    return NextResponse.json(bannersJson(updated))
  } catch (uploadError) {
    console.error('Banner upload failed', uploadError)
    return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 502 })
  }
}

/**
 * PATCH { urls } — persist library order; the first url becomes current.
 * PATCH { url } — crown one banner (moves it to the front).
 * PATCH { url, focusX?, focusY?, zoom? } — save that banner's framing;
 * the crown is untouched.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params
  const { target, error } = await authorize(handle)
  if (error) return error

  const body = (await request.json().catch(() => ({}))) as {
    url?: unknown
    urls?: unknown
    focusX?: unknown
    focusY?: unknown
    zoom?: unknown
  }
  const known = oldeBannerHistory(target)

  if (isOldeHistoryPermutation(known, body.urls)) {
    let history = historyOf(target)
    if (target.headerUrl && !history.some(rec => isHeaderRecord(rec, target.headerUrl!))) {
      history = withBanner(history, target.headerUrl) as HistoryRecord[]
    }
    const updated = await prisma.userProfile.update({
      where: { id: target.id },
      data: {
        headerUrl: body.urls[0],
        imageHistory: reorderOldeImageHistory(history, 'header', body.urls) as Prisma.InputJsonValue,
      },
      select: { headerUrl: true, imageHistory: true },
    })
    return NextResponse.json(bannersJson(updated))
  }

  const url = typeof body.url === 'string' ? body.url : ''
  if (!url || !known.includes(url)) {
    return NextResponse.json({ error: 'Not one of your banners' }, { status: 400 })
  }

  const hasCrop =
    typeof body.focusX === 'number'
    || typeof body.focusY === 'number'
    || typeof body.zoom === 'number'
  if (hasCrop) {
    // A banner set before history existed may have no record yet — fold it
    // in first so the crop has somewhere to live.
    let history = historyOf(target)
    if (!history.some(rec => isHeaderRecord(rec, url))) {
      history = withBanner(history, url) as HistoryRecord[]
    }
    const prior = history.find(rec => isHeaderRecord(rec, url)) as
      | { focusX?: unknown; focusY?: unknown; zoom?: unknown }
      | undefined
    const crop = clampOldeBannerCrop({
      focusX:
        typeof body.focusX === 'number'
          ? body.focusX
          : typeof prior?.focusX === 'number'
            ? prior.focusX
            : undefined,
      focusY:
        typeof body.focusY === 'number'
          ? body.focusY
          : typeof prior?.focusY === 'number'
            ? prior.focusY
            : undefined,
      zoom:
        typeof body.zoom === 'number'
          ? body.zoom
          : typeof prior?.zoom === 'number'
            ? prior.zoom
            : undefined,
    })
    const next = history.map(rec =>
      isHeaderRecord(rec, url)
        ? { ...rec, focusX: crop.focusX, focusY: crop.focusY, zoom: crop.zoom }
        : rec,
    )
    const updated = await prisma.userProfile.update({
      where: { id: target.id },
      data: { imageHistory: next as Prisma.InputJsonValue },
      select: { headerUrl: true, imageHistory: true },
    })
    return NextResponse.json(bannersJson(updated))
  }

  const urls = [url, ...known.filter(entry => entry !== url)]
  let history = historyOf(target)
  if (target.headerUrl && !history.some(rec => isHeaderRecord(rec, target.headerUrl!))) {
    history = withBanner(history, target.headerUrl) as HistoryRecord[]
  }
  const updated = await prisma.userProfile.update({
    where: { id: target.id },
    data: {
      headerUrl: url,
      imageHistory: reorderOldeImageHistory(history, 'header', urls) as Prisma.InputJsonValue,
    },
    select: { headerUrl: true, imageHistory: true },
  })
  return NextResponse.json(bannersJson(updated))
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params
  const { target, error } = await authorize(handle)
  if (error) return error

  const url = request.nextUrl.searchParams.get('url')

  // No url = the legacy call: just unset the current banner.
  if (!url) {
    const updated = await prisma.userProfile.update({
      where: { id: target.id },
      data: { headerUrl: null },
      select: { headerUrl: true, imageHistory: true },
    })
    return NextResponse.json(bannersJson(updated))
  }

  const remaining = historyOf(target).filter(rec => !isHeaderRecord(rec, url))
  const wasCurrent = target.headerUrl === url
  const nextCurrent = wasCurrent
    ? (remaining.find(rec => isHeaderRecord(rec))?.url as string | undefined) ?? null
    : target.headerUrl
  const updated = await prisma.userProfile.update({
    where: { id: target.id },
    data: {
      headerUrl: nextCurrent,
      imageHistory: remaining as Prisma.InputJsonValue,
    },
    select: { headerUrl: true, imageHistory: true },
  })
  return NextResponse.json(bannersJson(updated))
}
