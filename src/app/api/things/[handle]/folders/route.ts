import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { canEditMakerAesthetic } from '@/lib/makerSettingsAuth'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'
import { cloudinaryUploadBytes } from '@/lib/cloudinaryUpload'
import {
  clampOldeBannerCrop,
  isOldeFolderId,
  isOldeWallSlotId,
  oldeAspectWalls,
  oldeFolderHidden,
  oldeFolderWallCrops,
  oldeFolderWallHistory,
  oldeFolderWallLibrary,
  oldeFolderWalls,
  oldeSimWalls,
  oldeStoredWalls,
  type OldeFolderId,
  type OldeWallSlotId,
} from '@/lib/oldeTechShared'
import { prisma } from '@/lib/prisma'

const WALL_FOLDER = 'wvrld/folder-walls'
const MAX_BYTES = 8 * 1024 * 1024
const HISTORY_MAX = 12

type HistoryRecord = {
  type?: unknown
  walls?: unknown
  url?: unknown
  id?: unknown
  focusX?: unknown
  focusY?: unknown
  zoom?: unknown
}

async function findTargetProfile(handle: string) {
  return prisma.userProfile.findFirst({
    where: {
      OR: [
        { slug: handle.toLowerCase() },
        { username: handle.toLowerCase() },
      ],
    },
    select: { id: true, username: true, slug: true, imageHistory: true },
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
  return Array.isArray(target.imageHistory) ? (target.imageHistory as HistoryRecord[]) : []
}

function isFolderWall(rec: HistoryRecord, id?: string, url?: string) {
  return (
    rec?.type === 'folderWall'
    && (id === undefined || rec.id === id)
    && (url === undefined || rec.url === url)
  )
}

function withFolderPrefs(
  history: HistoryRecord[],
  walls: ReturnType<typeof oldeStoredWalls>,
  hidden: OldeFolderId[],
): HistoryRecord[] {
  const next = history.filter(rec => rec?.type !== 'folderWalls')
  next.push({
    type: 'folderWalls',
    walls,
    ...(hidden.length ? { hidden } : {}),
  })
  return next
}

function withFolderWall(
  history: HistoryRecord[],
  id: OldeWallSlotId,
  url: string,
  crop?: { focusX: number; focusY: number; zoom: number },
): HistoryRecord[] {
  const prior = history.find(rec => isFolderWall(rec, id, url))
  const next = [
    {
      ...(prior && typeof prior === 'object' ? prior : {}),
      type: 'folderWall',
      id,
      url,
      usedAt: new Date().toISOString(),
      ...(crop
        ? { focusX: crop.focusX, focusY: crop.focusY, zoom: crop.zoom }
        : {}),
    },
    ...history.filter(rec => !isFolderWall(rec, id, url)),
  ]
  let kept = 0
  return next.filter(rec => (isFolderWall(rec, id) ? ++kept <= HISTORY_MAX : true))
}

function prefsJson(profile: { imageHistory: unknown }) {
  return {
    walls: oldeFolderWalls(profile),
    aspects: oldeAspectWalls(profile),
    sims: oldeSimWalls(profile),
    hidden: oldeFolderHidden(profile),
    library: oldeFolderWallLibrary(profile),
    crops: oldeFolderWallCrops(profile),
  }
}

async function savePrefs(
  target: { id: number; imageHistory: unknown },
  history: HistoryRecord[],
) {
  const updated = await prisma.userProfile.update({
    where: { id: target.id },
    data: { imageHistory: history as Prisma.InputJsonValue },
    select: { imageHistory: true },
  })
  return NextResponse.json(prefsJson(updated))
}

/**
 * POST multipart { file, id } — upload a wallpaper for one folder slot.
 * PATCH { id, hidden } — show/hide a type folder.
 * PATCH { id, url: null } — stop using a custom wall (library stays).
 * PATCH { id, url } — crown a wall from that slot's library.
 * PATCH { id, url, focusX?, focusY?, zoom? } — save framing; crown untouched.
 * DELETE ?id=&url= — drop a wall from that slot's library.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params
  const { target, error } = await authorize(handle)
  if (error) return error

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  const idRaw = typeof form?.get('id') === 'string' ? String(form.get('id')) : ''
  if (!isOldeWallSlotId(idRaw)) {
    return NextResponse.json({ error: 'Unknown folder' }, { status: 400 })
  }
  const id = idRaw
  if (!(file instanceof File) || !file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'Choose an image file' }, { status: 400 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Image must be under 8 MB' }, { status: 400 })
  }

  try {
    const bytes = Buffer.from(await file.arrayBuffer())
    const hash = crypto.createHash('sha256').update(bytes).digest('hex')
    const uploaded = await cloudinaryUploadBytes(bytes, file.type, hash, WALL_FOLDER)
    const walls = {
      ...oldeStoredWalls(target),
      [id]: uploaded.secureUrl,
    }
    const history = withFolderPrefs(
      withFolderWall(historyOf(target), id, uploaded.secureUrl),
      walls,
      oldeFolderHidden(target),
    )
    return await savePrefs(target, history)
  } catch (uploadError) {
    console.error('Folder wallpaper upload failed', uploadError)
    return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 502 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params
  const { target, error } = await authorize(handle)
  if (error) return error

  const body = (await request.json().catch(() => ({}))) as {
    id?: unknown
    url?: unknown
    hidden?: unknown
    focusX?: unknown
    focusY?: unknown
    zoom?: unknown
  }
  const id = typeof body.id === 'string' ? body.id : ''
  if (!isOldeWallSlotId(id)) {
    return NextResponse.json({ error: 'Unknown folder' }, { status: 400 })
  }

  const walls = { ...oldeStoredWalls(target) }
  let hidden = oldeFolderHidden(target)
  let history = historyOf(target)

  if (typeof body.hidden === 'boolean') {
    if (!isOldeFolderId(id) || id === 'all') {
      return NextResponse.json({ error: 'All stays on the page' }, { status: 400 })
    }
    const next = new Set(hidden)
    if (body.hidden) next.add(id)
    else next.delete(id)
    hidden = [...next]
    return await savePrefs(target, withFolderPrefs(history, walls, hidden))
  }

  const url = typeof body.url === 'string' ? body.url : ''
  const hasCrop =
    typeof body.focusX === 'number'
    || typeof body.focusY === 'number'
    || typeof body.zoom === 'number'

  if (body.url === null || body.url === '') {
    delete walls[id]
    return await savePrefs(target, withFolderPrefs(history, walls, hidden))
  }

  if (!url) {
    return NextResponse.json({ error: 'Pass a url, null, or hidden' }, { status: 400 })
  }

  const known = oldeFolderWallHistory(target, id)
  if (!known.includes(url)) {
    return NextResponse.json({ error: 'Not one of this folder\'s wallpapers' }, { status: 400 })
  }

  if (hasCrop) {
    const prior = history.find(rec => isFolderWall(rec, id, url)) as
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
    history = withFolderWall(history, id, url, crop)
    return await savePrefs(target, withFolderPrefs(history, walls, hidden))
  }

  walls[id] = url
  history = withFolderWall(history, id, url)
  return await savePrefs(target, withFolderPrefs(history, walls, hidden))
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params
  const { target, error } = await authorize(handle)
  if (error) return error

  const idRaw = request.nextUrl.searchParams.get('id') || ''
  const url = request.nextUrl.searchParams.get('url') || ''
  if (!isOldeWallSlotId(idRaw) || !url) {
    return NextResponse.json({ error: 'Unknown folder' }, { status: 400 })
  }
  const id = idRaw

  const walls = { ...oldeStoredWalls(target) }
  const hidden = oldeFolderHidden(target)
  let history = historyOf(target).filter(rec => !isFolderWall(rec, id, url))
  if (walls[id] === url) {
    const nextCurrent = history.find(rec => isFolderWall(rec, id) && typeof rec.url === 'string')
    if (typeof nextCurrent?.url === 'string' && nextCurrent.url) walls[id] = nextCurrent.url
    else delete walls[id]
  }
  history = withFolderPrefs(history, walls, hidden)
  return await savePrefs(target, history)
}
