import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { canEditMakerAesthetic } from '@/lib/makerSettingsAuth'
import { requireProfileEditor, sandAccessErrorResponse } from '@/lib/sandAccess'
import { cloudinaryUploadBytes } from '@/lib/cloudinaryUpload'
import {
  clampOldeBannerCrop,
  isOldeHistoryPermutation,
  oldeAvatarCrops,
  oldeAvatarHistory,
  reorderOldeImageHistory,
} from '@/lib/oldeTechShared'
import { prisma } from '@/lib/prisma'

// Profile avatar — same shape as the banner route, writing
// UserProfile.avatarUrl. Every upload is also remembered in imageHistory
// ({type:'avatar'} records, newest first) so members keep an avatar
// collection: PATCH re-crowns an old one, DELETE ?url= drops one.
const AVATAR_FOLDER = 'wvrld/avatars'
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
    select: { id: true, username: true, slug: true, avatarUrl: true, imageHistory: true },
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

function isAvatarRecord(rec: HistoryRecord, url?: string) {
  return rec?.type === 'avatar' && (url === undefined || rec.url === url)
}

function withAvatar(history: HistoryRecord[], url: string): Prisma.InputJsonValue {
  const prior = history.find(rec => isAvatarRecord(rec, url))
  const next = [
    {
      ...(prior && typeof prior === 'object' ? prior : {}),
      type: 'avatar',
      url,
      usedAt: new Date().toISOString(),
    },
    ...history.filter(rec => !isAvatarRecord(rec, url)),
  ]
  let avatars = 0
  return next.filter(rec => (isAvatarRecord(rec) ? ++avatars <= HISTORY_MAX : true)) as Prisma.InputJsonValue
}

function avatarsJson(profile: { avatarUrl: string | null; imageHistory: unknown }) {
  return {
    avatarUrl: profile.avatarUrl,
    avatars: oldeAvatarHistory(profile),
    crops: oldeAvatarCrops(profile),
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
    const uploaded = await cloudinaryUploadBytes(bytes, file.type, hash, AVATAR_FOLDER)
    let history = historyOf(target)
    if (target.avatarUrl && !history.some(rec => isAvatarRecord(rec, target.avatarUrl!))) {
      history = withAvatar(history, target.avatarUrl) as HistoryRecord[]
    }
    const updated = await prisma.userProfile.update({
      where: { id: target.id },
      data: {
        avatarUrl: uploaded.secureUrl,
        imageHistory: withAvatar(history, uploaded.secureUrl),
      },
      select: { avatarUrl: true, imageHistory: true },
    })
    return NextResponse.json(avatarsJson(updated))
  } catch (uploadError) {
    console.error('Avatar upload failed', uploadError)
    return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 502 })
  }
}

/**
 * PATCH { urls } — persist library order; the first url becomes current.
 * PATCH { url } — crown one avatar (moves it to the front).
 * PATCH { url, focusX?, focusY?, zoom? } — save that avatar's framing;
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
  const known = oldeAvatarHistory(target)

  if (isOldeHistoryPermutation(known, body.urls)) {
    let history = historyOf(target)
    if (target.avatarUrl && !history.some(rec => isAvatarRecord(rec, target.avatarUrl!))) {
      history = withAvatar(history, target.avatarUrl) as HistoryRecord[]
    }
    const updated = await prisma.userProfile.update({
      where: { id: target.id },
      data: {
        avatarUrl: body.urls[0],
        imageHistory: reorderOldeImageHistory(history, 'avatar', body.urls) as Prisma.InputJsonValue,
      },
      select: { avatarUrl: true, imageHistory: true },
    })
    return NextResponse.json(avatarsJson(updated))
  }

  const url = typeof body.url === 'string' ? body.url : ''
  if (!url || !known.includes(url)) {
    return NextResponse.json({ error: 'Not one of your avatars' }, { status: 400 })
  }

  const hasCrop =
    typeof body.focusX === 'number'
    || typeof body.focusY === 'number'
    || typeof body.zoom === 'number'
  if (hasCrop) {
    let history = historyOf(target)
    if (!history.some(rec => isAvatarRecord(rec, url))) {
      history = withAvatar(history, url) as HistoryRecord[]
    }
    const prior = history.find(rec => isAvatarRecord(rec, url)) as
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
      isAvatarRecord(rec, url)
        ? { ...rec, focusX: crop.focusX, focusY: crop.focusY, zoom: crop.zoom }
        : rec,
    )
    const updated = await prisma.userProfile.update({
      where: { id: target.id },
      data: { imageHistory: next as Prisma.InputJsonValue },
      select: { avatarUrl: true, imageHistory: true },
    })
    return NextResponse.json(avatarsJson(updated))
  }

  const urls = [url, ...known.filter(entry => entry !== url)]
  let history = historyOf(target)
  if (target.avatarUrl && !history.some(rec => isAvatarRecord(rec, target.avatarUrl!))) {
    history = withAvatar(history, target.avatarUrl) as HistoryRecord[]
  }
  const updated = await prisma.userProfile.update({
    where: { id: target.id },
    data: {
      avatarUrl: url,
      imageHistory: reorderOldeImageHistory(history, 'avatar', urls) as Prisma.InputJsonValue,
    },
    select: { avatarUrl: true, imageHistory: true },
  })
  return NextResponse.json(avatarsJson(updated))
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params
  const { target, error } = await authorize(handle)
  if (error) return error

  const url = request.nextUrl.searchParams.get('url')

  // No url = the legacy call: just unset the current avatar.
  if (!url) {
    const updated = await prisma.userProfile.update({
      where: { id: target.id },
      data: { avatarUrl: null },
      select: { avatarUrl: true, imageHistory: true },
    })
    return NextResponse.json(avatarsJson(updated))
  }

  const remaining = historyOf(target).filter(rec => !isAvatarRecord(rec, url))
  const wasCurrent = target.avatarUrl === url
  const nextCurrent = wasCurrent
    ? (remaining.find(rec => isAvatarRecord(rec))?.url as string | undefined) ?? null
    : target.avatarUrl
  const updated = await prisma.userProfile.update({
    where: { id: target.id },
    data: {
      avatarUrl: nextCurrent,
      imageHistory: remaining as Prisma.InputJsonValue,
    },
    select: { avatarUrl: true, imageHistory: true },
  })
  return NextResponse.json(avatarsJson(updated))
}
