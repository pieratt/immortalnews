/**
 * Profile page wallpaper. Distinct from the 3:1 Banner strip — Settings
 * keeps that tab for later — but a member's existing banner is the
 * default wall until they pick something else.
 *
 * Black is the only paper. White, Haze, and Field used to be tiles;
 * a saved one of those reads as Black so it cannot paint the page
 * or the windows. Check and the house cave stay. Uploaded pictures
 * share the banner library.
 */

import type { CSSProperties } from 'react'
import {
  clampOldeBannerCrop,
  OLDE_BANNER_CROP_DEFAULT,
  OLDE_CHECKER_BANNER,
  OLDE_DEFAULT_BANNER,
  OLDE_DEFAULT_BANNER_CROP,
  oldeBannerCrops,
  type OldeBannerCrop,
} from '@/lib/oldeTechShared'

export const OLDE_WALLPAPER_EVENT = 'olde:wallpaper'
export const OLDE_PAGE_WALL_TYPE = 'pageWall'

export const OLDE_PAPER_BLACK = 'olde:paper:black'
export const OLDE_PAPER_WHITE = 'olde:paper:white'
export const OLDE_PAPER_HAZE = 'olde:paper:haze'
export const OLDE_PAPER_FIELD = 'olde:paper:field'

export type OldeWallFit = 'flush' | 'tile' | 'fit'
export type OldeWallKind = 'paper' | 'pattern' | 'image'
export type OldeWallPaperTone = 'black' | 'white' | 'haze' | 'field'

export type OldePageWallpaper = {
  url: string
  fit: OldeWallFit
  crop: OldeBannerCrop
}

export type OldeWallStock = {
  id: string
  label: string
  kind: OldeWallKind
  swatch?: string
  src?: string
  paper?: OldeWallPaperTone
}

export const OLDE_WALL_FITS: { id: OldeWallFit; label: string; hint: string }[] = [
  { id: 'flush', label: 'Flush', hint: 'Fill the page, crop the overflow.' },
  { id: 'tile', label: 'Tile', hint: 'Repeat the picture like wallpaper.' },
  { id: 'fit', label: 'Fit', hint: 'Show the whole picture, letterboxed.' },
]

export const OLDE_WALL_STOCK: OldeWallStock[] = [
  { id: OLDE_PAPER_BLACK, label: 'Black', kind: 'paper', swatch: '#000000', paper: 'black' },
  { id: OLDE_CHECKER_BANNER, label: 'Check', kind: 'pattern' },
  { id: OLDE_DEFAULT_BANNER, label: 'House', kind: 'image', src: OLDE_DEFAULT_BANNER },
]

/** Retired color tiles. A saved id still resolves, as Black. */
const RETIRED_PAPER_IDS = new Set([
  OLDE_PAPER_WHITE,
  OLDE_PAPER_HAZE,
  OLDE_PAPER_FIELD,
])

const PAPER_BY_ID: Record<string, OldeWallPaperTone> = {
  [OLDE_PAPER_BLACK]: 'black',
  [OLDE_PAPER_WHITE]: 'black',
  [OLDE_PAPER_HAZE]: 'black',
  [OLDE_PAPER_FIELD]: 'black',
}

const STOCK_IDS = new Set(OLDE_WALL_STOCK.map(item => item.id))

export function isOldeWallStock(url: string) {
  return STOCK_IDS.has(url)
}

export function oldeWallStockOf(url: string) {
  return OLDE_WALL_STOCK.find(item => item.id === url) ?? null
}

export function oldeWallKind(url: string): OldeWallKind {
  return oldeWallStockOf(url)?.kind ?? 'image'
}

export function oldeWallPaperTone(url: string): OldeWallPaperTone | null {
  return PAPER_BY_ID[url] ?? null
}

export function oldeWallNeedsFit(url: string) {
  return oldeWallKind(url) !== 'paper'
}

export function oldeWallImageSrc(url: string) {
  if (!url) return null
  const stock = oldeWallStockOf(url)
  if (stock) return stock.src ?? null
  return url
}

export function isOldeWallUrl(url: string) {
  return isOldeWallStock(url) || /^https?:\/\//i.test(url) || url.startsWith('/')
}

export function defaultOldeWallFit(url: string): OldeWallFit {
  const kind = oldeWallKind(url)
  if (kind === 'pattern') return 'tile'
  if (kind === 'paper') return 'flush'
  return 'flush'
}

export function clampOldeWallFit(value: unknown, fallback: OldeWallFit = 'flush'): OldeWallFit {
  return value === 'flush' || value === 'tile' || value === 'fit' ? value : fallback
}

export function oldeWallTileSize(zoom: number) {
  const framed = clampOldeBannerCrop({ zoom })
  return Math.round(96 * framed.zoom)
}

function pageWallRecord(profile?: { imageHistory?: unknown } | null) {
  const raw = Array.isArray(profile?.imageHistory) ? profile.imageHistory : []
  for (const rec of raw) {
    if (!rec || typeof rec !== 'object') continue
    const record = rec as {
      type?: unknown
      url?: unknown
      fit?: unknown
      focusX?: unknown
      focusY?: unknown
      zoom?: unknown
    }
    if (record.type !== OLDE_PAGE_WALL_TYPE) continue
    if (typeof record.url !== 'string' || !record.url) continue
    const url = RETIRED_PAPER_IDS.has(record.url) ? OLDE_PAPER_BLACK : record.url
    if (!isOldeWallUrl(url)) continue
    return url === record.url ? record : { ...record, url }
  }
  return null
}

function hasCropFields(crop?: Partial<OldeBannerCrop> | null) {
  return Boolean(
    crop
    && (
      typeof crop.focusX === 'number'
      || typeof crop.focusY === 'number'
      || typeof crop.zoom === 'number'
    ),
  )
}

function wallpaperFrom(
  url: string,
  crop?: Partial<OldeBannerCrop> | null,
  fit?: unknown,
): OldePageWallpaper {
  if (RETIRED_PAPER_IDS.has(url)) url = OLDE_PAPER_BLACK
  const nextFit = clampOldeWallFit(fit, defaultOldeWallFit(url))
  const framed = url === OLDE_DEFAULT_BANNER && !hasCropFields(crop)
    ? OLDE_DEFAULT_BANNER_CROP
    : clampOldeBannerCrop(crop)
  return { url, fit: nextFit, crop: framed }
}

/**
 * What a profile page paints. An explicit pageWall record wins; otherwise
 * the member's current banner becomes a flush wallpaper. No record and no
 * banner means the visitor's paper shows through.
 */
export function oldePageWallpaper(profile?: {
  headerUrl?: string | null
  imageHistory?: unknown
} | null): OldePageWallpaper | null {
  const saved = pageWallRecord(profile)
  if (saved) {
    return wallpaperFrom(saved.url as string, saved, saved.fit)
  }
  const banner = profile?.headerUrl
  if (banner && /^https?:\/\//i.test(banner)) {
    return wallpaperFrom(banner, oldeBannerCrops(profile)[banner], 'flush')
  }
  return null
}

/** Settings shelf: implicit Black when nothing is saved. */
export function oldeWallpaperOrPaper(profile?: {
  headerUrl?: string | null
  imageHistory?: unknown
} | null): OldePageWallpaper {
  return oldePageWallpaper(profile) ?? {
    url: OLDE_PAPER_BLACK,
    fit: 'flush',
    crop: OLDE_BANNER_CROP_DEFAULT,
  }
}

export function oldePageWallVars(wall: OldePageWallpaper) {
  const src = oldeWallImageSrc(wall.url)
  const kind = oldeWallKind(wall.url)
  const tile = `${oldeWallTileSize(wall.crop.zoom)}px`
  const position = `${wall.crop.focusX}% ${wall.crop.focusY}%`
  const image = src ? `url("${src.replace(/"/g, '\\"')}")` : 'none'
  const size = wall.fit === 'tile' ? tile : wall.fit === 'fit' ? 'contain' : 'cover'
  const repeat = wall.fit === 'tile' ? 'repeat' : 'no-repeat'
  return {
    '--olde-wall-image': kind === 'pattern' ? 'none' : image,
    '--olde-wall-size': size,
    '--olde-wall-position': position,
    '--olde-wall-repeat': repeat,
    '--olde-wall-color': '#000',
  } as CSSProperties
}

export function oldePageWallClass(wall: OldePageWallpaper | null | undefined) {
  if (!wall) return ''
  const kind = oldeWallKind(wall.url)
  const tone = oldeWallPaperTone(wall.url)
  return [
    'has-wall',
    `is-wall-${kind}`,
    `is-wall-${wall.fit}`,
    tone ? `is-wall-paper-${tone}` : '',
  ].filter(Boolean).join(' ')
}

export function announceOldeWallpaper(handle: string, wall: OldePageWallpaper | null) {
  window.dispatchEvent(
    new CustomEvent(OLDE_WALLPAPER_EVENT, { detail: { handle, wall } }),
  )
}

export function oldeWallpaperFromUnknown(value: unknown): OldePageWallpaper | null {
  if (!value || typeof value !== 'object') return null
  const rec = value as { url?: unknown; fit?: unknown; crop?: unknown }
  if (typeof rec.url !== 'string' || !rec.url || !isOldeWallUrl(rec.url)) return null
  const crop = rec.crop && typeof rec.crop === 'object'
    ? rec.crop as Partial<OldeBannerCrop>
    : rec as Partial<OldeBannerCrop>
  return wallpaperFrom(rec.url, crop, rec.fit)
}
