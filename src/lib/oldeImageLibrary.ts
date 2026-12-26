import { Prisma } from '@prisma/client'
import {
  clampOldeBannerCrop,
  isOldeHistoryPermutation,
  oldeAvatarCrops,
  oldeAvatarHistory,
  oldeBannerCrops,
  oldeBannerHistory,
  reorderOldeImageHistory,
} from '@/lib/oldeTechShared'

export const OLDE_IMAGE_HISTORY_MAX = 24

export type OldeImageType = 'avatar' | 'header'
export type HistoryRecord = { type?: unknown; url?: unknown; [key: string]: unknown }

export function imageHistoryOf(imageHistory: unknown): HistoryRecord[] {
  return Array.isArray(imageHistory) ? (imageHistory as HistoryRecord[]) : []
}

export function isImageRecord(rec: HistoryRecord, type: OldeImageType, url?: string) {
  return rec?.type === type && (url === undefined || rec.url === url)
}

export function withImageRecord(
  history: HistoryRecord[],
  type: OldeImageType,
  url: string,
): Prisma.InputJsonValue {
  const prior = history.find(rec => isImageRecord(rec, type, url))
  const next = [
    {
      ...(prior && typeof prior === 'object' ? prior : {}),
      type,
      url,
      usedAt: new Date().toISOString(),
    },
    ...history.filter(rec => !isImageRecord(rec, type, url)),
  ]
  let count = 0
  return next.filter(rec => (isImageRecord(rec, type) ? ++count <= OLDE_IMAGE_HISTORY_MAX : true)) as Prisma.InputJsonValue
}

export function ensureCurrentInHistory(
  history: HistoryRecord[],
  type: OldeImageType,
  currentUrl: string | null,
): HistoryRecord[] {
  if (!currentUrl || history.some(rec => isImageRecord(rec, type, currentUrl))) return history
  return withImageRecord(history, type, currentUrl) as HistoryRecord[]
}

type ImageSubject = {
  currentUrl: string | null
  imageHistory: unknown
}

export function avatarLibraryJson(subject: { avatarUrl: string | null; imageHistory: unknown }) {
  return {
    avatarUrl: subject.avatarUrl,
    avatars: oldeAvatarHistory(subject),
    crops: oldeAvatarCrops(subject),
  }
}

export function bannerLibraryJson(subject: { headerUrl: string | null; imageHistory: unknown }) {
  return {
    headerUrl: subject.headerUrl,
    banners: oldeBannerHistory(subject),
    crops: oldeBannerCrops(subject),
  }
}

export function knownUrls(subject: ImageSubject, type: OldeImageType) {
  return type === 'avatar'
    ? oldeAvatarHistory({ avatarUrl: subject.currentUrl, imageHistory: subject.imageHistory })
    : oldeBannerHistory({ headerUrl: subject.currentUrl, imageHistory: subject.imageHistory })
}

export function patchImageLibrary(
  subject: ImageSubject,
  type: OldeImageType,
  body: {
    url?: unknown
    urls?: unknown
    focusX?: unknown
    focusY?: unknown
    zoom?: unknown
  },
):
  | { ok: true; currentUrl: string | null; imageHistory: Prisma.InputJsonValue }
  | { ok: false; error: string; status: number } {
  const known = knownUrls(subject, type)
  const noun = type === 'avatar' ? 'avatars' : 'banners'

  if (isOldeHistoryPermutation(known, body.urls)) {
    const history = ensureCurrentInHistory(imageHistoryOf(subject.imageHistory), type, subject.currentUrl)
    return {
      ok: true,
      currentUrl: body.urls[0],
      imageHistory: reorderOldeImageHistory(history, type, body.urls) as Prisma.InputJsonValue,
    }
  }

  const url = typeof body.url === 'string' ? body.url : ''
  if (!url || !known.includes(url)) {
    return { ok: false, error: `Not one of this source's ${noun}`, status: 400 }
  }

  const hasCrop =
    typeof body.focusX === 'number'
    || typeof body.focusY === 'number'
    || typeof body.zoom === 'number'
  if (hasCrop) {
    let history = imageHistoryOf(subject.imageHistory)
    if (!history.some(rec => isImageRecord(rec, type, url))) {
      history = withImageRecord(history, type, url) as HistoryRecord[]
    }
    const prior = history.find(rec => isImageRecord(rec, type, url))
    const crop = clampOldeBannerCrop({
      focusX: typeof body.focusX === 'number' ? body.focusX : typeof prior?.focusX === 'number' ? prior.focusX : undefined,
      focusY: typeof body.focusY === 'number' ? body.focusY : typeof prior?.focusY === 'number' ? prior.focusY : undefined,
      zoom: typeof body.zoom === 'number' ? body.zoom : typeof prior?.zoom === 'number' ? prior.zoom : undefined,
    })
    const next = history.map(rec =>
      isImageRecord(rec, type, url)
        ? { ...rec, focusX: crop.focusX, focusY: crop.focusY, zoom: crop.zoom }
        : rec,
    )
    return {
      ok: true,
      currentUrl: subject.currentUrl,
      imageHistory: next as Prisma.InputJsonValue,
    }
  }

  const urls = [url, ...known.filter(entry => entry !== url)]
  const history = ensureCurrentInHistory(imageHistoryOf(subject.imageHistory), type, subject.currentUrl)
  return {
    ok: true,
    currentUrl: url,
    imageHistory: reorderOldeImageHistory(history, type, urls) as Prisma.InputJsonValue,
  }
}

export function addUploadedImage(
  subject: ImageSubject,
  type: OldeImageType,
  uploadedUrl: string,
): { currentUrl: string; imageHistory: Prisma.InputJsonValue } {
  const history = ensureCurrentInHistory(imageHistoryOf(subject.imageHistory), type, subject.currentUrl)
  return {
    currentUrl: uploadedUrl,
    imageHistory: withImageRecord(history, type, uploadedUrl),
  }
}

export function removeImageFromLibrary(
  subject: ImageSubject,
  type: OldeImageType,
  url: string | null,
): { currentUrl: string | null; imageHistory: Prisma.InputJsonValue } {
  if (!url) {
    return {
      currentUrl: null,
      imageHistory: (Array.isArray(subject.imageHistory)
        ? subject.imageHistory
        : []) as Prisma.InputJsonValue,
    }
  }
  const remaining = imageHistoryOf(subject.imageHistory).filter(rec => !isImageRecord(rec, type, url))
  const wasCurrent = subject.currentUrl === url
  const nextCurrent = wasCurrent
    ? (remaining.find(rec => isImageRecord(rec, type))?.url as string | undefined) ?? null
    : subject.currentUrl
  return {
    currentUrl: nextCurrent,
    imageHistory: remaining as Prisma.InputJsonValue,
  }
}
