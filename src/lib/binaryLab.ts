/**
 * Binary lab — split the already-classified URL library into a text
 * product and an image product without a new classification pass.
 *
 * Tools gate the product (longform vs look). Editors are Sims inside
 * that gate. Elements (mind/soul vs art) only rank.
 */

import { isOldeImageUrl, isOldeInstagramHotlink, isOldeInstagramWidgetStill, isOldeTweetUrl, oldeFaviconSrc, oldeInstagramHandle, oldeInstagramShortcode, oldeInstagramUsername, oldeKind, oldeTweetId, oldeTweetPhotoKey, extractOldeUrls, type OldeKind } from '@/lib/oldeLinks'
import { oldeDeskCreator, oldeGalleryCols, oldeSlugify } from '@/lib/oldeTechShared'
import { getTwitterUsername } from '@/lib/utils'

export const BINARY_TEXT_SIMS = [
  { id: 'jung', label: 'Jung', color: '#F0C94A', bg: '#F0C94A', ink: '#171717' },
  { id: 'leguin', label: 'Le Guin', color: '#C5D9A8', bg: '#C5D9A8', ink: '#171717' },
  { id: 'hofstadter', label: 'Hofstadter', color: '#8EC5FF', bg: '#8EC5FF', ink: '#171717' },
  { id: 'durant', label: 'Durant', color: '#C9B4FF', bg: '#C9B4FF', ink: '#171717' },
  { id: 'pg', label: 'PG', color: '#F0B27A', bg: '#F0B27A', ink: '#171717' },
] as const

export const BINARY_IMAGE_SIMS = [
  { id: 'wintour', label: 'Wintour', color: '#FF9BB0', bg: '#FF9BB0', ink: '#171717' },
  { id: 'nigo', label: 'Nigo', color: '#FFD36A', bg: '#FFD36A', ink: '#171717' },
  { id: 'rams', label: 'Rams', color: '#D4D4D4', bg: '#D4D4D4', ink: '#171717' },
  { id: 'flw', label: 'Wright', color: '#D7B896', bg: '#D7B896', ink: '#171717' },
  { id: 'muir', label: 'Muir', color: '#8FCB7A', bg: '#8FCB7A', ink: '#171717' },
  { id: 'punk', label: 'Punk', color: '#1A1A1A', bg: '#1A1A1A', ink: '#F2F2F2', outline: true },
] as const

export type BinaryProduct = 'text' | 'image'
export type BinaryTextSimId = (typeof BINARY_TEXT_SIMS)[number]['id']
export type BinaryImageSimId = (typeof BINARY_IMAGE_SIMS)[number]['id']
export type BinarySimId = BinaryTextSimId | BinaryImageSimId

export type BinarySim = {
  id: string
  label: string
  color: string
  bg: string
  ink: string
  outline?: boolean
}

export type BinarySimTheme = {
  bg: string
  ink: string
}

export type BinarySimThemes = Partial<Record<BinarySimId, BinarySimTheme>>

export const BINARY_PER_SIM = 72
export const BINARY_FEED_CAP = 600
export const BINARY_SIMILAR_CAP = 48
/** Binary pager is 3× the site feed (16) / grid (48) page. */
export const BINARY_PAGE_MULTIPLIER = 3
export const BINARY_FEED_PAGE = 16 * BINARY_PAGE_MULTIPLIER
export const BINARY_GRID_PAGE = 48 * BINARY_PAGE_MULTIPLIER
/** Target still height for a Binary image row before that row is scaled to fill. */
export const BINARY_ROW_HEIGHT = 350
export const BINARY_ROW_GAP = 6
/** Centered image column — rows flush to this measure, not the viewport. */
export const BINARY_COLUMN_WIDTH = 1280
export const BINARY_GATE = 0.7

export type BinaryRowUnit = {
  key: string
  aspects: number[]
}

export type BinaryPackedRow = {
  height: number
  filled: boolean
  units: { key: string; widths: number[] }[]
}

export type BinaryMasonryTile = {
  x: number
  y: number
  width: number
  height: number
}

export type BinaryMasonryKind = 'single' | 'column' | 'wide'

export type BinaryMasonrySlot = {
  key: string
  kind: BinaryMasonryKind
  x: number
  y: number
  width: number
  height: number
  span: number
  tiles: BinaryMasonryTile[]
}

export type BinaryMasonryPack = {
  width: number
  height: number
  columns: number
  colWidth: number
  slots: BinaryMasonrySlot[]
}

function binaryUnitWidth(aspects: number[], height: number) {
  return aspects.reduce((sum, aspect) => sum + height * Math.max(aspect, 0.05), 0)
}

/** Left-to-right justified rows: add posts until filling the measure would
    drop below a minimum height, then scale that row so it spans the column.
    Same-post stills are one unit (no gap) and never split. The last
    incomplete row stays at the target height so a leftover portrait does
    not become a full-bleed hero. */
export function packBinaryRows(
  units: BinaryRowUnit[],
  containerWidth: number,
  opts?: { targetHeight?: number; gap?: number; minHeight?: number },
): BinaryPackedRow[] {
  const targetHeight = opts?.targetHeight ?? BINARY_ROW_HEIGHT
  const gap = opts?.gap ?? BINARY_ROW_GAP
  const minHeight = opts?.minHeight ?? targetHeight * 0.7
  const width = Math.max(0, containerWidth)
  if (!units.length || width <= 0) return []

  function fillHeight(row: BinaryRowUnit[]) {
    const content = row.reduce((sum, unit) => sum + binaryUnitWidth(unit.aspects, 1), 0)
    const usable = width - gap * Math.max(0, row.length - 1)
    if (content <= 0) return targetHeight
    return usable / content
  }

  const rows: BinaryRowUnit[][] = []
  let current: BinaryRowUnit[] = []

  for (const unit of units) {
    if (!current.length) {
      current = [unit]
      continue
    }
    const trial = [...current, unit]
    if (fillHeight(trial) < minHeight) {
      rows.push(current)
      current = [unit]
      continue
    }
    current = trial
  }
  if (current.length) rows.push(current)

  return rows.map((row, index) => {
    const isLast = index === rows.length - 1
    const filledHeight = fillHeight(row)
    const fill = !isLast || filledHeight <= targetHeight
    const height = fill ? filledHeight : targetHeight
    return {
      height,
      filled: fill,
      units: row.map(unit => ({
        key: unit.key,
        widths: unit.aspects.map(aspect => Math.max(aspect, 0.05) * height),
      })),
    }
  })
}

/** Panoramas this wide (or wider) span two masonry columns. */
export const BINARY_WIDE_ASPECT = 2
/** Roughly one in N singles gets a double-wide seat. */
export const BINARY_EMPHASIS_EVERY = 11

export function binaryMasonryEmphasis(key: string): boolean {
  let hash = 2166136261
  for (let index = 0; index < key.length; index++) {
    hash ^= key.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) % BINARY_EMPHASIS_EVERY === 0
}

/** Same-post stacks stay one column (flush). Singles span two when they
    are extremely wide, or occasionally for emphasis. */
export function binaryMasonrySpan(aspects: number[], columns: number, key = ''): number {
  if (columns <= 1 || aspects.length !== 1) return 1
  if (binaryAspect(aspects[0] ?? 1) >= BINARY_WIDE_ASPECT) return Math.min(2, columns)
  if (key && binaryMasonryEmphasis(key)) return Math.min(2, columns)
  return 1
}

export function binaryMasonryColumns(width: number): number {
  if (width < 520) return 1
  if (width < 800) return 2
  if (width < 1100) return 3
  return 4
}

const BINARY_ASPECT_MIN = 0.05

function binaryAspect(value: number) {
  return Math.max(value, BINARY_ASPECT_MIN)
}

function binarySlotWidth(span: number, colWidth: number, gap: number) {
  return span * colWidth + gap * Math.max(0, span - 1)
}

function binaryStackTiles(aspects: number[], width: number): {
  height: number
  tiles: BinaryMasonryTile[]
} {
  let y = 0
  const tiles = aspects.map(aspect => {
    const height = width / binaryAspect(aspect)
    const tile = { x: 0, y, width, height }
    y += height
    return tile
  })
  return { height: y, tiles }
}

/** Vertical masonry. Same-post stills stack flush in one column. Singles
    sit one column wide, except panoramas and the occasional emphasis
    tile, which span two. */
export function packBinaryMasonry(
  units: BinaryRowUnit[],
  containerWidth: number,
  opts?: { gap?: number; columns?: number; wide?: boolean; emphasis?: boolean },
): BinaryMasonryPack {
  const gap = opts?.gap ?? BINARY_ROW_GAP
  const width = Math.max(0, containerWidth)
  const columns = Math.max(1, opts?.columns ?? binaryMasonryColumns(width))
  if (!units.length || width <= 0) {
    return { width, height: 0, columns, colWidth: 0, slots: [] }
  }
  const colWidth = (width - gap * (columns - 1)) / columns
  const heights = Array.from({ length: columns }, () => 0)
  const slots: BinaryMasonrySlot[] = []
  let lastWide = false

  for (const unit of units) {
    const aspects = unit.aspects.length ? unit.aspects : [1]
    let span = opts?.wide === false
      ? 1
      : binaryMasonrySpan(aspects, columns, opts?.emphasis === false ? '' : unit.key)
    if (
      span > 1
      && lastWide
      && aspects.length === 1
      && binaryAspect(aspects[0]) < BINARY_WIDE_ASPECT
    ) {
      span = 1
    }
    const slotWidth = binarySlotWidth(span, colWidth, gap)
    const stacked = aspects.length > 1
      ? binaryStackTiles(aspects, slotWidth)
      : null
    const height = stacked
      ? stacked.height
      : slotWidth / binaryAspect(aspects[0] ?? 1)
    const tiles = stacked?.tiles ?? [{ x: 0, y: 0, width: slotWidth, height }]
    const kind: BinaryMasonryKind = aspects.length > 1
      ? 'column'
      : (span > 1 ? 'wide' : 'single')

    let bestStart = 0
    let bestY = Infinity
    for (let start = 0; start <= columns - span; start++) {
      let y = 0
      for (let col = start; col < start + span; col++) {
        y = Math.max(y, heights[col])
      }
      if (y < bestY - 0.5 || (Math.abs(y - bestY) <= 0.5 && start < bestStart)) {
        bestY = y
        bestStart = start
      }
    }

    slots.push({
      key: unit.key,
      kind,
      x: bestStart * (colWidth + gap),
      y: bestY,
      width: slotWidth,
      height,
      span,
      tiles,
    })
    const next = bestY + height + gap
    for (let col = bestStart; col < bestStart + span; col++) {
      heights[col] = next
    }
    lastWide = span > 1
  }

  const tallest = Math.max(0, ...heights)
  return {
    width,
    height: tallest > 0 ? Math.max(0, tallest - gap) : 0,
    columns,
    colWidth,
    slots,
  }
}

export const BINARY_LOOK_MAX = 0.5
export const BINARY_INSTRUCTIONS_MAX = 0.5
export const BINARY_SOURCE_MIN = 3

export const BINARY_SOURCE_META: Record<string, { label: string; host: string }> = {
  kindle: { label: 'Kindle', host: 'amazon.com' },
  twitter: { label: 'X', host: 'x.com' },
  tumblr: { label: 'Tumblr', host: 'tumblr.com' },
  instagram: { label: 'Instagram', host: 'instagram.com' },
  youtube: { label: 'YouTube', host: 'youtube.com' },
  spotify: { label: 'Spotify', host: 'spotify.com' },
}

export const BINARY_NAV_PLATFORMS = [
  { key: 'tweets', name: 'Twitter', host: 'https://x.com', color: '#000000', ink: '#f2f2f2' },
  { key: 'instagram', name: 'Instagram', host: 'https://www.instagram.com', color: '#c13584', ink: '#171717' },
] as const

export function isBinaryPlatformKind(value: unknown): boolean {
  return BINARY_NAV_PLATFORMS.some(entry => entry.key === value)
}

export function binaryPlatformAvatarFallback(source: string): string {
  if (source === 'twitter') return oldeFaviconSrc('https://x.com', 64)
  if (source === 'instagram') return oldeFaviconSrc('https://www.instagram.com', 64)
  if (source === 'tumblr') return oldeFaviconSrc('https://www.tumblr.com', 64)
  return ''
}

export type BinaryPhase = 'filed' | 'classified' | 'clipped' | 'done'

export type BinaryItem = {
  id: number
  slot: string
  url: string
  href: string
  title: string
  source: string
  kind: OldeKind
  author: string
  creatorSlug: string
  work: string
  text: string
  imageUrl: string
  pictures: string[]
  avatarUrl: string
  people: string[]
  metric: Record<string, number>
  psycho: Record<string, number>
  /** Fresh ingest, still waiting on Kubrick / CLIP. Always surfaces. */
  pending?: boolean
}

export const BINARY_ALL_SIMS = [
  ...BINARY_TEXT_SIMS,
  ...BINARY_IMAGE_SIMS,
] as const satisfies readonly BinarySim[]

export const BINARY_SIM_TAGS: Record<string, string> = {
  jung: 'esoterica',
  leguin: 'worlds',
  hofstadter: 'pattern',
  durant: 'history',
  pg: 'essays',
  wintour: 'fashion',
  nigo: 'street',
  rams: 'form',
  flw: 'architecture',
  muir: 'nature',
  punk: 'punk',
}

export function binarySimTag(id: string) {
  return BINARY_SIM_TAGS[id] || id
}

export function binarySimsFor(product: BinaryProduct): readonly BinarySim[] {
  if (product === 'text') return BINARY_TEXT_SIMS
  const extra = BINARY_TEXT_SIMS.filter(
    sim => sim.id === 'jung' || sim.id === 'hofstadter' || sim.id === 'leguin',
  )
  return [...extra, ...BINARY_IMAGE_SIMS]
}

export type BinarySimGroup = {
  id: string
  label: string
  members: readonly string[]
  /** Kubrick member whose uploaded portrait stands in for the group. */
  face: string
  /** Degrees to rotate the triangle mark from pointing up. */
  turn: number
  wash: string
}

/** Radial band from top-right toward bottom-left: light, dark, light. */
export function binarySimWash(light: string, dark: string, far: string) {
  return `radial-gradient(135% 135% at 100% 0%, ${light} 0%, ${dark} 70%, ${far} 95%)`
}

export const BINARY_HOME_WASH = binarySimWash('#f4f4f4', '#141414', '#ececec')

export const BINARY_SIM_GROUPS: readonly BinarySimGroup[] = [
  { id: 'inside', label: 'Inside', members: ['hofstadter', 'pg'], face: 'hofstadter', turn: 270, wash: binarySimWash('#b8dcff', '#16345c', '#f3c9a0') },
  { id: 'outside', label: 'Outside', members: ['muir', 'flw'], face: 'muir', turn: 90, wash: binarySimWash('#d6ecc8', '#2f4a22', '#ecd9b4') },
  { id: 'above', label: 'Above', members: ['jung', 'leguin'], face: 'jung', turn: 0, wash: binarySimWash('#f6e08a', '#3d2463', '#ddd0ff') },
  { id: 'below', label: 'Below', members: ['nigo', 'rams', 'wintour', 'punk'], face: 'wintour', turn: 180, wash: binarySimWash('#ffd4b8', '#9a3048', '#ffe48a') },
]

const BINARY_GROUP_ALIASES: Record<string, string> = {
  mind: 'inside',
  body: 'outside',
  scale: 'outside',
  soul: 'above',
  spirit: 'above',
  style: 'below',
}

export function binarySimGroup(id: string): BinarySimGroup | undefined {
  const resolved = BINARY_GROUP_ALIASES[id] ?? id
  return BINARY_SIM_GROUPS.find(group => group.id === resolved)
}

export function binaryMemberSimIds(product: BinaryProduct, value?: string | null): string[] {
  if (!value) return []
  const group = binarySimGroup(value)
  if (group) return [...group.members]
  return isBinarySimId(product, value) ? [value] : []
}

export function isBinaryMemberFilter(product: BinaryProduct, value: string): boolean {
  if (binarySimGroup(value)) return true
  return isBinarySimId(product, value)
}

function binaryThemeHex(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : ''
  const hex = raw.startsWith('#') ? raw : `#${raw}`
  if (/^#[0-9a-f]{6}$/.test(hex)) return hex
  if (/^#[0-9a-f]{3}$/.test(hex)) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
  }
  return ''
}

export function binarySimThemes(
  profile?: { imageHistory?: unknown } | null,
): BinarySimThemes {
  const history = Array.isArray(profile?.imageHistory) ? profile.imageHistory : []
  const record = history.find(item =>
    item && typeof item === 'object' && (item as { type?: unknown }).type === 'binarySimThemes',
  ) as { themes?: unknown } | undefined
  if (!record?.themes || typeof record.themes !== 'object') return {}
  const themes: BinarySimThemes = {}
  for (const sim of BINARY_ALL_SIMS) {
    const raw = (record.themes as Record<string, unknown>)[sim.id]
    if (!raw || typeof raw !== 'object') continue
    const bg = binaryThemeHex((raw as { bg?: unknown }).bg)
    const ink = binaryThemeHex((raw as { ink?: unknown }).ink)
    if (bg && ink) themes[sim.id] = { bg, ink }
  }
  return themes
}

export function binarySimTheme(
  sim: BinarySim,
  themes?: BinarySimThemes,
): BinarySimTheme {
  return themes?.[sim.id as BinarySimId] ?? { bg: sim.bg, ink: sim.ink }
}

export function isBinarySimId(product: BinaryProduct, value: string): boolean {
  return binarySimsFor(product).some(sim => sim.id === value)
}

function num(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

export function binaryScoreMap(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const out: Record<string, number> = {}
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const n = num(raw)
    if (n > 0) out[key] = n
  }
  return out
}

export function binaryRecordOf(data: unknown): Record<string, unknown> {
  return data && typeof data === 'object' && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : {}
}

export function binaryFlag(data: unknown, key: string): boolean {
  const value = binaryRecordOf(data)[key]
  return value === true || value === 'true'
}

export function binaryPhaseOf(data: unknown): BinaryPhase | null {
  const phase = binaryRecordOf(data).binaryPhase
  if (phase === 'filed' || phase === 'classified' || phase === 'clipped' || phase === 'done') {
    return phase
  }
  return null
}

export function binaryIsPendingData(data: unknown): boolean {
  if (binaryFlag(data, 'binaryPending')) return true
  const phase = binaryPhaseOf(data)
  return phase === 'filed' || phase === 'classified'
}

export function binaryScoresFromData(data: unknown): {
  metric: Record<string, number>
  psycho: Record<string, number>
  feed: Record<string, unknown>
} {
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  const classification = record.classification && typeof record.classification === 'object'
    ? (record.classification as Record<string, unknown>)
    : {}
  const feed = record.feedItem && typeof record.feedItem === 'object'
    ? (record.feedItem as Record<string, unknown>)
    : {}
  return {
    metric: {
      ...binaryScoreMap(feed.metric),
      ...binaryScoreMap(classification.metric),
    },
    psycho: {
      ...binaryScoreMap(feed.psycho),
      ...binaryScoreMap(classification.psycho),
    },
    feed,
  }
}

export function binaryMax(scores: Record<string, number>, keys: readonly string[]): number {
  let max = 0
  for (const key of keys) {
    const n = scores[key] || 0
    if (n > max) max = n
  }
  return max
}

export function binaryHttpUrl(value: unknown): string {
  const url = typeof value === 'string' ? value.trim() : ''
  return /^https?:\/\//i.test(url) ? url : ''
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return ''
  }
}

export function binaryCanonicalTweetUrl(url: string): string | null {
  const id = oldeTweetId(url)
  if (!id) return null
  return `https://x.com/i/status/${id}`
}

export function binaryCanonicalInstagramUrl(url: string): string | null {
  const code = oldeInstagramShortcode(url)
  if (!code) return null
  const path = `https://www.instagram.com/${code.type === 'p' ? 'p' : 'reel'}/${code.code}/`
  // A named carousel slide is a different picture from the cover.
  return code.index ? `${path}?img_index=${code.index}` : path
}

export function binaryInstagramPostKey(url: string): string {
  const code = oldeInstagramShortcode(url)
  if (!code) return ''
  const base = code.code.toLowerCase()
  // Slide 1 is the cover. Later slides must not collapse into that row.
  return code.index && code.index > 1 ? `${base}#${code.index}` : base
}

export function binarySeedUrl(text: string, imageUrls: string[], token: string): string {
  const urls = extractOldeUrls(text)
  for (const url of urls) {
    const tweet = binaryCanonicalTweetUrl(url)
    if (tweet) return tweet
  }
  for (const url of urls) {
    const ig = binaryCanonicalInstagramUrl(url)
    if (ig) return ig
  }
  const first = urls.find(url => binaryHttpUrl(url))
  if (first) return first
  const picture = imageUrls.find(url => binaryHttpUrl(url))
  if (picture) return picture
  return `https://wvrld.com/binary/note/${token}`
}

export function binarySourceFromUrl(url: string): string {
  if (isOldeTweetUrl(url) || /(?:^|\.)x\.com$/i.test(hostOf(url))) return 'twitter'
  const host = hostOf(url)
  for (const [source, meta] of Object.entries(BINARY_SOURCE_META)) {
    if (host === meta.host || host.endsWith(`.${meta.host}`)) return source
  }
  return 'user'
}

function isPictureUrl(url: string): boolean {
  if (!url || !isOldeImageUrl(url) || isOldeInstagramHotlink(url)) return false
  if (isOldeInstagramWidgetStill(url)) return false
  if (/profile_images|t51\.2885-19\/|media-amazon\.com|amazon\.com\/images|ytimg\.com|i\.ytimg\.com/i.test(url)) {
    return false
  }
  return true
}

export function binaryPictureKey(url: string): string {
  const proxy = url.match(/\/api\/binary\/instagram-still\/(\d+)/)
  if (proxy) return `igstill:${proxy[1]}`
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    if (host.includes('cdninstagram') || host.endsWith('.fbcdn.net') || host === 'fbcdn.net') {
      const file = parsed.pathname.split('/').pop() || ''
      if (file) return `ig:${file.replace(/\.(webp|heic)$/i, '')}`
    }
  } catch {
    /* fall through */
  }
  return oldeTweetPhotoKey(url)
}

/** Iframely often returns the same Instagram photograph several times.
    Keep one durable still so the grid does not show a stacked clone. */
export function binaryInstagramPictures(urls: string[]): string[] {
  const seen = new Set<string>()
  const durable: string[] = []
  const rest: string[] = []
  for (const url of urls) {
    if (!url) continue
    const key = binaryPictureKey(url)
    if (seen.has(key)) continue
    seen.add(key)
    if (/^https?:\/\//i.test(url) && !isOldeInstagramHotlink(url) && !isOldeInstagramWidgetStill(url)) {
      durable.push(url)
    } else {
      rest.push(url)
    }
  }
  const pick = durable[0] || rest[0]
  return pick ? [pick] : []
}

export function binaryPicturesOf(row: {
  url?: string | null
  image1?: string | null
  feed: Record<string, unknown>
}): string[] {
  const extras = Array.isArray(row.feed.images) ? row.feed.images : []
  const avatar = binaryHttpUrl(row.feed.avatar)
  const avatarKey = avatar ? binaryPictureKey(avatar) : ''
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of [row.feed.thumbnail, row.image1, ...extras, row.url]) {
    const url = binaryHttpUrl(raw)
    if (!url || !isPictureUrl(url)) continue
    const key = binaryPictureKey(url)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(url)
  }
  if (avatarKey && out.length > 1) {
    return out.filter(url => binaryPictureKey(url) !== avatarKey)
  }
  return out
}

/** Fold newly found tweet stills into classificationData.feedItem.images. */
export function mergeBinaryFeedImages(
  classificationData: unknown,
  image1: string | null,
  photos: string[],
): {
  classificationData: Record<string, unknown>
  image1: string | null
  images: string[]
  added: number
} {
  const record = classificationData && typeof classificationData === 'object'
    ? { ...(classificationData as Record<string, unknown>) }
    : {}
  const feed = record.feedItem && typeof record.feedItem === 'object'
    ? { ...(record.feedItem as Record<string, unknown>) }
    : {}
  const prior = binaryPicturesOf({ url: null, image1, feed })
  const seen = new Set(prior.map(binaryPictureKey))
  const images = [...prior]
  let added = 0
  for (const photo of photos) {
    const url = binaryHttpUrl(photo)
    if (!url || !isPictureUrl(url)) continue
    const key = binaryPictureKey(url)
    if (seen.has(key)) continue
    seen.add(key)
    images.push(url)
    added += 1
  }
  feed.images = images
  record.feedItem = feed
  const nextImage1 = image1 && isPictureUrl(image1) ? image1 : (images[0] || image1)
  return { classificationData: record, image1: nextImage1, images, added }
}

export function binaryExpandImageItems(item: BinaryItem, pictures = item.pictures): BinaryItem[] {
  const urls = pictures.length ? pictures : (item.imageUrl ? [item.imageUrl] : [])
  if (urls.length <= 1) {
    return [{
      ...item,
      imageUrl: urls[0] || item.imageUrl,
      pictures: urls,
      slot: urls[0] ? binaryPictureKey(urls[0]) : (item.slot || 'text'),
    }]
  }
  return urls.map(url => ({
    ...item,
    imageUrl: url,
    pictures: urls,
    slot: binaryPictureKey(url),
  }))
}

/** Split stills into left-to-right columns for an in-post masonry pile. */
export function binaryPictureColumns(urls: string[]): string[][] {
  const cols = oldeGalleryCols(urls.length)
  return Array.from({ length: cols }, (_, col) => urls.filter((_, i) => i % cols === col))
}

export function binaryImageUrl(row: {
  url?: string | null
  image1?: string | null
  feed: Record<string, unknown>
}): string {
  return binaryPicturesOf(row)[0] || ''
}

export function binaryTextOf(row: {
  title?: string | null
  feed: Record<string, unknown>
}): { text: string; author: string; work: string } {
  const feedText = typeof row.feed.fullText === 'string' ? row.feed.fullText.trim() : ''
  const title = typeof row.feed.title === 'string' ? row.feed.title.trim() : (row.title || '').trim()
  const text = feedText.length >= 40 ? feedText : ''
  return {
    text,
    author: typeof row.feed.author === 'string' ? row.feed.author.trim() : '',
    work: title,
  }
}

export function binaryCreatorOf(row: {
  author: string
  people: string[]
}): string {
  const fromAuthor = oldeDeskCreator(row.author)
  if (fromAuthor) return fromAuthor
  for (const person of row.people) {
    const name = oldeDeskCreator(person)
    if (name) return name
  }
  return ''
}

/** X screen name — 1–15 letters, digits, underscore. */
export function binaryTwitterHandle(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim().replace(/^@/, '') : ''
  return /^[A-Za-z0-9_]{1,15}$/.test(raw) ? raw : ''
}

/** Twitter profile stills live on pbs.twimg.com/profile_images. */
export function binaryTwitterAvatar(urls: unknown[]): string {
  for (const raw of urls) {
    const url = binaryHttpUrl(raw)
    if (!/pbs\.twimg\.com\/profile_images\//i.test(url)) continue
    return url.replace(/_(?:normal|bigger|mini)(\.(?:jpe?g|png|webp))$/i, '_400x400$1')
  }
  return ''
}

export function binaryInstagramHandle(value: unknown): string {
  return oldeInstagramUsername(value)
}

export function binaryInstagramAvatar(urls: unknown[]): string {
  for (const raw of urls) {
    const url = binaryHttpUrl(raw)
    if (!url) continue
    if (/t51\.\d+-19\//i.test(url) || /\/profile[_-]?pic/i.test(url)) return url
  }
  for (const raw of urls) {
    const url = binaryHttpUrl(raw)
    if (url) return url
  }
  return ''
}

function binaryInstagramFace(id: number, feed: Record<string, unknown>): string {
  const raw = binaryInstagramAvatar([feed.avatar, feed.authorAvatar])
  if (!raw) return ''
  return isOldeInstagramHotlink(raw) ? binaryInstagramAvatarHref(id) : raw
}

export function binaryTumblrAvatar(urls: unknown[]): string {
  for (const raw of urls) {
    const url = binaryHttpUrl(raw)
    if (/media\.tumblr\.com\/avatar_/i.test(url)) return url
  }
  return ''
}

/** Copy a filed platform face onto other posts from the same account. */
export function binarySharePlatformAvatars(items: BinaryItem[]): BinaryItem[] {
  const faces = new Map<string, string>()
  for (const item of items) {
    if (!item.avatarUrl || !item.creatorSlug) continue
    if (item.source !== 'twitter' && item.source !== 'instagram' && item.source !== 'tumblr') continue
    const key = `${item.source}:${item.creatorSlug.toLowerCase()}`
    if (!faces.has(key)) faces.set(key, item.avatarUrl)
  }
  if (!faces.size) return items
  return items.map(item => {
    if (item.avatarUrl || !item.creatorSlug) return item
    const face = faces.get(`${item.source}:${item.creatorSlug.toLowerCase()}`)
    return face ? { ...item, avatarUrl: face } : item
  })
}

export function binaryHref(row: { url?: string | null; feed: Record<string, unknown> }): string {
  return binaryHttpUrl(row.url)
    || binaryHttpUrl(row.feed.parentUrl)
    || binaryHttpUrl(row.feed.url)
    || ''
}

const BINARY_SOURCE_KIND: Record<string, OldeKind> = {
  twitter: 'tweets',
  spotify: 'music',
  youtube: 'video',
  instagram: 'instagram',
  kindle: 'words',
}

export function binaryKindOf(row: {
  source: string
  url: string
  href: string
  imageUrl: string
}): OldeKind {
  if (row.source === 'tumblr') return row.imageUrl ? 'images' : 'words'
  if (BINARY_SOURCE_KIND[row.source]) return BINARY_SOURCE_KIND[row.source]
  return oldeKind({
    imageUrl: row.imageUrl || undefined,
    links: (row.href || row.url)
      ? [{
        url: row.href || row.url,
        host: '',
        kind: 'card',
        title: null,
        description: null,
        image: null,
      }]
      : [],
  })
}

export function binaryPassesTextGate(
  metric: Record<string, number>,
  psycho: Record<string, number>,
  text: string,
): boolean {
  if (text.length < 40) return false
  if ((metric.longform || 0) < BINARY_GATE) return false
  if ((metric.look || 0) >= BINARY_LOOK_MAX) return false
  return binaryMax(psycho, BINARY_TEXT_SIMS.map(sim => sim.id)) >= BINARY_GATE
}

export function binaryPassesImageGate(
  metric: Record<string, number>,
  psycho: Record<string, number>,
  imageUrl: string,
  source?: string,
): boolean {
  if (!imageUrl) return false
  if ((metric.look || 0) < BINARY_GATE) return false
  if ((metric.longform || 0) >= BINARY_LOOK_MAX) return false
  if ((metric.instructions || 0) >= BINARY_INSTRUCTIONS_MAX) return false
  if (source === 'instagram' || source === 'tumblr') return true
  return binaryMax(psycho, BINARY_IMAGE_SIMS.map(sim => sim.id)) >= BINARY_GATE
}

export function binaryRank(item: BinaryItem, product: BinaryProduct, sim?: string): number {
  if (sim) {
    const ids = binaryMemberSimIds(product, sim)
    if (ids.length) return Math.max(...ids.map(id => item.psycho[id] || 0))
    return item.psycho[sim] || 0
  }
  if (product === 'text') {
    return Math.max(
      item.metric.mind || 0,
      item.metric.soul || 0,
      binaryMax(item.psycho, BINARY_TEXT_SIMS.map(entry => entry.id)),
    )
  }
  return Math.max(
    item.metric.art || 0,
    binaryMax(item.psycho, BINARY_IMAGE_SIMS.map(entry => entry.id)),
  )
}

export function binaryClaimedBy(item: BinaryItem, product: BinaryProduct): BinarySim {
  const sims = binarySimsFor(product)
  let best = sims[0]
  let score = -1
  for (const sim of sims) {
    const n = item.psycho[sim.id] || 0
    if (n > score) {
      score = n
      best = sim
    }
  }
  return best
}

export function binarySimProduct(simId: string): BinaryProduct {
  return BINARY_TEXT_SIMS.some(sim => sim.id === simId) ? 'text' : 'image'
}

export function binarySimHref(product: BinaryProduct, simId: string) {
  return `${product === 'text' ? '/binary/text' : '/binary/image'}?member=${encodeURIComponent(simId)}`
}

export function binarySimilarHref(item: Pick<BinaryItem, 'id' | 'slot'>) {
  const slot = item.slot && item.slot !== 'text' ? `?slot=${encodeURIComponent(item.slot)}` : ''
  return `/binary/image/${item.id}${slot}`
}

export function binaryInstagramStillHref(id: number) {
  return `/api/binary/instagram-still/${id}`
}

export function binaryInstagramAvatarHref(id: number) {
  return `/api/binary/instagram-avatar/${id}`
}

export function binarySrcHref(product: BinaryProduct, slug: string) {
  return `${product === 'text' ? '/binary/text' : '/binary/image'}?src=${encodeURIComponent(slug)}`
}

export function binaryCreatorHref(item: Pick<BinaryItem, 'href' | 'url'>): string {
  if (item.href) return item.href
  return /^https?:\/\//i.test(item.url || '') ? item.url : ''
}

function peopleOf(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((name): name is string => typeof name === 'string' && name.trim().length > 0)
}

export function binaryItemFromRow(row: {
  id: number
  url: string
  title: string | null
  image1: string | null
  source: string
  classificationData: unknown
}): BinaryItem | null {
  const { metric, psycho, feed } = binaryScoresFromData(row.classificationData)
  const textFields = binaryTextOf({ title: row.title, feed })
  let pictures = binaryPicturesOf({ url: row.url, image1: row.image1, feed })
  if (row.source === 'instagram') {
    pictures = binaryInstagramPictures(
      pictures.length ? pictures : [binaryInstagramStillHref(row.id)],
    )
  }
  const imageUrl = pictures[0] || ''
  const record = row.classificationData && typeof row.classificationData === 'object'
    ? (row.classificationData as Record<string, unknown>)
    : {}
  const classification = record.classification && typeof record.classification === 'object'
    ? (record.classification as Record<string, unknown>)
    : {}
  const people = [...new Set([
    ...peopleOf(classification.people),
    ...peopleOf(record.people),
    ...peopleOf(feed.people),
  ])]
  const href = binaryHref({ url: row.url, feed })
  const twitterHandle = row.source === 'twitter'
    ? (
      binaryTwitterHandle(feed.author)
      || binaryTwitterHandle(getTwitterUsername(href))
      || binaryTwitterHandle(getTwitterUsername(row.url))
    )
    : ''
  const instagramHandle = row.source === 'instagram'
    ? (
      binaryInstagramHandle(feed.author)
      || oldeInstagramHandle(href)
      || oldeInstagramHandle(row.url)
    )
    : ''
  const avatarUrl = row.source === 'twitter'
    ? binaryTwitterAvatar([feed.avatar, feed.thumbnail, row.image1])
    : row.source === 'instagram'
      ? binaryInstagramFace(row.id, feed)
      : row.source === 'tumblr'
        ? binaryTumblrAvatar([feed.avatar, feed.thumbnail, row.image1])
        : ''
  const creator = twitterHandle || instagramHandle || binaryCreatorOf({ author: textFields.author, people })
  const poster = twitterHandle || instagramHandle
  return {
    id: row.id,
    slot: imageUrl ? binaryPictureKey(imageUrl) : 'text',
    url: row.url,
    href,
    title: textFields.work || row.title || '',
    source: row.source,
    kind: binaryKindOf({
      source: row.source,
      url: row.url,
      href,
      imageUrl,
    }),
    author: poster || creator || textFields.author,
    creatorSlug: poster
      ? poster.toLowerCase()
      : (creator ? oldeSlugify(creator) : ''),
    work: textFields.work,
    text: textFields.text,
    imageUrl,
    pictures,
    avatarUrl,
    people,
    metric,
    psycho,
    pending: binaryIsPendingData(row.classificationData) || undefined,
  }
}

export function binaryMatchesKind(
  item: Pick<BinaryItem, 'source' | 'kind'>,
  kinds: string[],
): boolean {
  if (kinds.includes(item.kind)) return true
  if (kinds.includes('instagram') && item.source === 'instagram') return true
  if (kinds.includes('tweets') && item.source === 'twitter') return true
  if (kinds.includes('tumblr') && item.source === 'tumblr') return true
  return false
}

export function binarySelectItems(
  items: BinaryItem[],
  product: BinaryProduct,
  opts: {
    sim?: string
    src?: string[]
    who?: string[]
    kind?: string[]
    sort?: 'recent' | 'random'
  } = {},
): BinaryItem[] {
  const pending = items.filter(item => item.pending)
  let pool = items.filter(item => !item.pending)
  if (opts.kind?.length) {
    pool = pool.filter(item => binaryMatchesKind(item, opts.kind!))
  }
  if (opts.src?.length) {
    pool = pool.filter(item => item.creatorSlug && opts.src!.includes(item.creatorSlug))
  }
  if (opts.who?.length) {
    pool = pool.filter(item =>
      binaryAuthorsOf(item).some(person => opts.who!.includes(person.slug)),
    )
  }
  if (opts.sim && isBinaryMemberFilter(product, opts.sim)) {
    const ids = binaryMemberSimIds(product, opts.sim)
    pool = pool
      .filter(item => ids.some(id => (item.psycho[id] || 0) >= BINARY_GATE))
      .sort((a, b) => binaryRank(b, product, opts.sim) - binaryRank(a, product, opts.sim))
    return binaryWithPending(pending, pool).slice(0, BINARY_FEED_CAP)
  }

  if (opts.kind?.length) {
    const ranked = pool.slice().sort((a, b) => binaryRank(b, product) - binaryRank(a, product))
    if (opts.sort === 'random') {
      for (let i = ranked.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        const swap = ranked[i]
        ranked[i] = ranked[j]
        ranked[j] = swap
      }
    }
    return binaryWithPending(pending, ranked).slice(0, BINARY_FEED_CAP)
  }

  const mixed = binaryInterleaveBySim(pool, product)
  if (opts.sort === 'random') {
    const next = mixed.slice()
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const swap = next[i]
      next[i] = next[j]
      next[j] = swap
    }
    return binaryWithPending(pending, next).slice(0, BINARY_FEED_CAP)
  }
  return binaryWithPending(pending, mixed).slice(0, BINARY_FEED_CAP)
}

/** Walk each Sim's own ranking in lockstep so All is a mix of tastes, not
    one global high-score pile. Skip a consecutive same-creator pick when
    that Sim still has another unseen post. */
export function binaryInterleaveBySim(items: BinaryItem[], product: BinaryProduct): BinaryItem[] {
  const queues = binarySimsFor(product).map(sim =>
    items
      .filter(item => (item.psycho[sim.id] || 0) >= BINARY_GATE)
      .sort((a, b) => (b.psycho[sim.id] || 0) - (a.psycho[sim.id] || 0))
      .slice(0, BINARY_PER_SIM),
  )
  if (product === 'image') {
    const instagram = items
      .filter(item => item.source === 'instagram')
      .sort((a, b) => b.id - a.id)
      .slice(0, BINARY_PER_SIM)
    if (instagram.length) queues.push(instagram)
  }
  const taken = new Set<number>()
  const mixed: BinaryItem[] = []
  let lastSlug = ''
  let progressed = true
  while (progressed) {
    progressed = false
    for (const queue of queues) {
      const next = queue.find(item => !taken.has(item.id) && item.creatorSlug !== lastSlug)
        || queue.find(item => !taken.has(item.id))
      if (!next) continue
      taken.add(next.id)
      mixed.push(next)
      lastSlug = next.creatorSlug
      progressed = true
    }
  }
  return mixed
}

function binaryWithPending(pending: BinaryItem[], rest: BinaryItem[]): BinaryItem[] {
  if (!pending.length) return rest
  const seen = new Set(pending.map(item => `${item.id}:${item.slot}`))
  return [...pending, ...rest.filter(item => !seen.has(`${item.id}:${item.slot}`))]
}

export type BinarySourceGroup = 'source' | 'author' | 'creator'

export function binarySourceGroup(item: Pick<BinaryItem, 'source' | 'kind'>): BinarySourceGroup {
  if (item.source === 'twitter' || item.source === 'instagram') return 'source'
  if (item.source === 'kindle' || item.kind === 'words' || item.kind === 'pdf') return 'author'
  return 'creator'
}

export function binarySourceCounts(
  items: BinaryItem[],
  opts?: { min?: number; keep?: string[] },
): {
  value: string
  label: string
  count: number
  avatar: string
  group: BinarySourceGroup
}[] {
  const min = opts?.min ?? BINARY_SOURCE_MIN
  const keep = new Set(opts?.keep ?? [])
  const counts = new Map<string, {
    label: string
    count: number
    avatar: string
    group: BinarySourceGroup
  }>()
  for (const item of items) {
    if (!item.creatorSlug) continue
    const label = item.source === 'twitter' || item.source === 'instagram'
      ? `@${item.author.replace(/^@/, '')}`
      : item.author
    const bucket = counts.get(item.creatorSlug)
    if (bucket) {
      bucket.count += 1
      if (!bucket.avatar && item.avatarUrl) bucket.avatar = item.avatarUrl
    } else {
      counts.set(item.creatorSlug, {
        label,
        count: 1,
        avatar: item.avatarUrl,
        group: binarySourceGroup(item),
      })
    }
  }
  return [...counts.entries()]
    .map(([value, entry]) => ({
      value,
      label: entry.label,
      count: entry.count,
      avatar: entry.avatar,
      group: entry.group,
    }))
    .filter(entry => entry.count >= min || keep.has(entry.value))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

/** Named people extracted from classification — writers, thinkers, artists
    mentioned in the post, not the Twitter account that carried it. */
export function binaryAuthorsOf(item: Pick<BinaryItem, 'people' | 'author' | 'source' | 'creatorSlug'>): {
  slug: string
  name: string
}[] {
  const twitterSlug = item.source === 'twitter' || item.source === 'instagram' ? item.creatorSlug : ''
  const seen = new Set<string>()
  const out: { slug: string; name: string }[] = []
  const candidates = [...item.people]
  if (item.source !== 'twitter' && item.source !== 'instagram') candidates.unshift(item.author)
  for (const raw of candidates) {
    const name = oldeDeskCreator(raw)
    if (!name) continue
    const slug = oldeSlugify(name)
    if (!slug || seen.has(slug)) continue
    if (twitterSlug && slug === twitterSlug) continue
    seen.add(slug)
    out.push({ slug, name })
  }
  return out
}

export function binaryPictureOf(item: Pick<BinaryItem, 'pictures' | 'imageUrl'>): string {
  return item.pictures[0] || item.imageUrl || ''
}

export const BINARY_PEEK_POSTS = 4

export type BinaryPeekPost = {
  pictures: string[]
}

function binaryPeekPictures(item: Pick<BinaryItem, 'pictures' | 'imageUrl'>): string[] {
  if (item.pictures.length) return item.pictures
  return item.imageUrl ? [item.imageUrl] : []
}

function pushPeekPost(
  bucket: Record<string, BinaryPeekPost[]>,
  key: string,
  post: BinaryPeekPost,
) {
  const list = bucket[key] ?? (bucket[key] = [])
  if (list.length >= BINARY_PEEK_POSTS) return
  list.push(post)
}

/** Newest still per Sim / source / extracted author, for catalog peeks. */
export function binaryLatestPictures(
  items: BinaryItem[],
  product: BinaryProduct,
): { sim: Record<string, string>; src: Record<string, string>; who: Record<string, string> } {
  const posts = binaryLatestPeekPosts(items, product)
  const first = (list?: BinaryPeekPost[]) => list?.[0]?.pictures[0] || ''
  const sim: Record<string, string> = {}
  const src: Record<string, string> = {}
  const who: Record<string, string> = {}
  for (const [key, list] of Object.entries(posts.sim)) {
    const url = first(list)
    if (url) sim[key] = url
  }
  for (const [key, list] of Object.entries(posts.src)) {
    const url = first(list)
    if (url) src[key] = url
  }
  for (const [key, list] of Object.entries(posts.who)) {
    const url = first(list)
    if (url) who[key] = url
  }
  return { sim, src, who }
}

/** Newest posts (same-id groups stay together) per Sim / source / author. */
export function binaryLatestPeekPosts(
  items: BinaryItem[],
  product: BinaryProduct,
): {
  sim: Record<string, BinaryPeekPost[]>
  src: Record<string, BinaryPeekPost[]>
  who: Record<string, BinaryPeekPost[]>
} {
  const sim: Record<string, BinaryPeekPost[]> = {}
  const src: Record<string, BinaryPeekPost[]> = {}
  const who: Record<string, BinaryPeekPost[]> = {}
  const seen = new Set<number>()
  const ordered = items.slice().sort((a, b) => b.id - a.id)
  for (const item of ordered) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    const pictures = binaryPeekPictures(item)
    if (!pictures.length) continue
    const post = { pictures }
    if (item.creatorSlug) pushPeekPost(src, item.creatorSlug, post)
    for (const person of binaryAuthorsOf(item)) {
      pushPeekPost(who, person.slug, post)
    }
    for (const entry of binarySimsFor(product)) {
      if ((item.psycho[entry.id] || 0) < BINARY_GATE) continue
      pushPeekPost(sim, entry.id, post)
    }
  }
  return { sim, src, who }
}

export function binaryAuthorCounts(
  items: BinaryItem[],
  opts?: { min?: number; keep?: string[] },
): { value: string; label: string; count: number }[] {
  const min = opts?.min ?? 1
  const keep = new Set(opts?.keep ?? [])
  const counts = new Map<string, { label: string; count: number }>()
  for (const item of items) {
    for (const person of binaryAuthorsOf(item)) {
      const bucket = counts.get(person.slug)
      if (bucket) bucket.count += 1
      else counts.set(person.slug, { label: person.name, count: 1 })
    }
  }
  return [...counts.entries()]
    .map(([value, entry]) => ({
      value,
      label: entry.label,
      count: entry.count,
    }))
    .filter(entry => entry.count >= min || keep.has(entry.value))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

export function binaryKindCounts(items: BinaryItem[]): Partial<Record<OldeKind, number>> {
  const out: Partial<Record<OldeKind, number>> = {}
  for (const item of items) {
    out[item.kind] = (out[item.kind] ?? 0) + 1
  }
  return out
}

export function binarySimCounts(
  items: BinaryItem[],
  product: BinaryProduct,
): Record<string, number> {
  const out: Record<string, number> = {}
  for (const sim of binarySimsFor(product)) {
    out[sim.id] = items.filter(item => (item.psycho[sim.id] || 0) >= BINARY_GATE).length
  }
  return out
}

export function binaryGroupCounts(
  items: BinaryItem[],
  product: BinaryProduct,
): Record<string, number> {
  const out: Record<string, number> = {}
  for (const group of BINARY_SIM_GROUPS) {
    const ids = binaryMemberSimIds(product, group.id)
    out[group.id] = items.filter(item =>
      ids.some(id => (item.psycho[id] || 0) >= BINARY_GATE),
    ).length
  }
  return out
}
