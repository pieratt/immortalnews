import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { canEditMakerAesthetic } from '@/lib/makerSettingsAuth'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'
import { cloudinaryUploadBytes } from '@/lib/cloudinaryUpload'
import {
  clampOldeBannerCrop,
  oldeBannerCrops,
  oldeBannerHistory,
  OLDE_DEFAULT_BANNER,
  OLDE_DEFAULT_BANNER_CROP,
} from '@/lib/oldeTechShared'
import {
  clampOldeWallFit,
  defaultOldeWallFit,
  isOldeWallStock,
  isOldeWallUrl,
  OLDE_PAGE_WALL_TYPE,
  oldePageWallpaper,
  oldeWallpaperOrPaper,
  type OldePageWallpaper,
} from '@/lib/oldeWallpaper'
import { prisma } from '@/lib/prisma'

const BANNER_FOLDER = 'wvrld/headers'
const MAX_BYTES = 8 * 1024 * 1024
const HISTORY_MAX = 24

type HistoryRecord = Record<string, unknown>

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
  const access = await requireSandCreator()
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
  return Array.isArray(target.imageHistory) ? [...(target.imageHistory as HistoryRecord[])] : []
}

function isHeaderRecord(rec: HistoryRecord, url?: string) {
  return rec?.type === 'header' && (url === undefined || rec.url === url)
}

function withBanner(history: HistoryRecord[], url: string): HistoryRecord[] {
  const next = [
    { type: 'header', url, usedAt: new Date().toISOString() },
    ...history.filter(rec => !isHeaderRecord(rec, url)),
  ]
  let headers = 0
  return next.filter(rec => (isHeaderRecord(rec) ? ++headers <= HISTORY_MAX : true))
}

function withPageWall(history: HistoryRecord[], wall: OldePageWallpaper): HistoryRecord[] {
  const rec: HistoryRecord = {
    type: OLDE_PAGE_WALL_TYPE,
    url: wall.url,
    fit: wall.fit,
    focusX: wall.crop.focusX,
    focusY: wall.crop.focusY,
    zoom: wall.crop.zoom,
    usedAt: new Date().toISOString(),
  }
  return [rec, ...history.filter(entry => entry?.type !== OLDE_PAGE_WALL_TYPE)]
}

function wallpaperJson(profile: { headerUrl: string | null; imageHistory: unknown }) {
  return {
    wallpaper: oldeWallpaperOrPaper(profile),
    banners: oldeBannerHistory(profile),
    headerUrl: profile.headerUrl,
  }
}

function knownUrls(target: { headerUrl: string | null; imageHistory: unknown }) {
  const current = oldePageWallpaper(target)?.url
  return new Set([
    ...oldeBannerHistory(target),
    ...(current ? [current] : []),
  ])
}

function allowedUrl(target: { headerUrl: string | null; imageHistory: unknown }, url: string) {
  return isOldeWallStock(url) || knownUrls(target).has(url)
}

function cropForUrl(
  target: { headerUrl: string | null; imageHistory: unknown },
  url: string,
  prior?: OldePageWallpaper | null,
): OldePageWallpaper['crop'] {
  if (prior?.url === url) return prior.crop
  if (url === OLDE_DEFAULT_BANNER) return OLDE_DEFAULT_BANNER_CROP
  return oldeBannerCrops(target)[url] ?? clampOldeBannerCrop(null)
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
    let history = historyOf(target)
    if (target.headerUrl && !history.some(rec => isHeaderRecord(rec, target.headerUrl!))) {
      history = withBanner(history, target.headerUrl)
    }
    history = withBanner(history, uploaded.secureUrl)
    const wall: OldePageWallpaper = {
      url: uploaded.secureUrl,
      fit: 'flush',
      crop: clampOldeBannerCrop(null),
    }
    const updated = await prisma.userProfile.update({
      where: { id: target.id },
      data: {
        headerUrl: uploaded.secureUrl,
        imageHistory: withPageWall(history, wall) as Prisma.InputJsonValue,
      },
      select: { headerUrl: true, imageHistory: true },
    })
    return NextResponse.json(wallpaperJson(updated))
  } catch (uploadError) {
    console.error('Wallpaper upload failed', uploadError)
    return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 502 })
  }
}

/**
 * PATCH { url, fit?, focusX?, focusY?, zoom? } — crown a stock paper or
 * one of the member's banners as the profile wallpaper. Framing updates
 * the existing pageWall without changing the Banner tab's current file.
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
    fit?: unknown
    focusX?: unknown
    focusY?: unknown
    zoom?: unknown
  }
  const url = typeof body.url === 'string' ? body.url : ''
  if (!url || !isOldeWallUrl(url) || !allowedUrl(target, url)) {
    return NextResponse.json({ error: 'Not one of your backgrounds' }, { status: 400 })
  }

  const prior = oldePageWallpaper(target)
  const crop = clampOldeBannerCrop({
    ...cropForUrl(target, url, prior),
    ...(typeof body.focusX === 'number' ? { focusX: body.focusX } : {}),
    ...(typeof body.focusY === 'number' ? { focusY: body.focusY } : {}),
    ...(typeof body.zoom === 'number' ? { zoom: body.zoom } : {}),
  })
  const wall: OldePageWallpaper = {
    url,
    fit: clampOldeWallFit(
      body.fit,
      prior?.url === url ? prior.fit : defaultOldeWallFit(url),
    ),
    crop,
  }
  const updated = await prisma.userProfile.update({
    where: { id: target.id },
    data: {
      imageHistory: withPageWall(historyOf(target), wall) as Prisma.InputJsonValue,
    },
    select: { headerUrl: true, imageHistory: true },
  })
  return NextResponse.json(wallpaperJson(updated))
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params
  const { target, error } = await authorize(handle)
  if (error) return error

  const remaining = historyOf(target).filter(rec => rec?.type !== OLDE_PAGE_WALL_TYPE)
  const updated = await prisma.userProfile.update({
    where: { id: target.id },
    data: { imageHistory: remaining as Prisma.InputJsonValue },
    select: { headerUrl: true, imageHistory: true },
  })
  return NextResponse.json(wallpaperJson(updated))
}
