/**
 * Wvrld site helpers (no prisma, no server-only imports).
 * The quote card is a client component (edit-in-place), so everything it
 * needs lives here; `oldeTech.ts` re-exports all of it for server callers.
 */

import type { CSSProperties } from 'react'
import { getOptimizedImageUrl } from '@/lib/cloudinary'
import {
  defaultAvatarDataUri,
  EARTH_ANCHORS,
  LIME as OLDE_LIME,
  hsl,
  rng,
  seedFrom,
} from '@/lib/defaultAvatar'

export { OLDE_LIME }
import { oldeFaviconSrc, oldeKind, type OldeKind } from '@/lib/oldeLinks'

/**
 * The platform channels — the rail's Source list renders from this.
 * Each carries a brand color that lights its row on hover.
 * `guest` folders stay off the desk until an entry actually files there.
 */
export const OLDE_CHANNELS: {
  kind: OldeKind
  label: string
  brand: string
  emoji: string
  /** Branded favicon for the platform rows (Spotify / YouTube / X). */
  icon?: string
  /** Folder stock for the Types tray — the source's own color, which can
      diverge from `brand` (X files under black, not legacy twitter blue). */
  folder?: string
  /** Black or white folders wear an outline so they read on black paper. */
  folderOutline?: boolean
  /** Hide from the desk until this type has at least one entry. */
  guest?: boolean
}[] = [
  { kind: 'words', label: '.txt', brand: '#8a7a66', emoji: '📚', folder: '#b3925e' },
  { kind: 'chat', label: '.chat', brand: '#10a37f', emoji: '💬', icon: oldeFaviconSrc('https://chatgpt.com', 64), folder: '#000000', folderOutline: true, guest: true },
  { kind: 'music', label: '.spotify', brand: '#1db954', emoji: '🎧', icon: oldeFaviconSrc('https://open.spotify.com', 64), folder: '#1db954' },
  { kind: 'radio', label: 'vvorldwide', brand: '#ffff00', emoji: 'VV', folder: '#ffff00' },
  { kind: 'video', label: '.youtube', brand: '#f00', emoji: '📺', icon: oldeFaviconSrc('https://www.youtube.com', 64), folder: '#f00' },
  { kind: 'images', label: '.jpg', brand: '#2F6FED', emoji: '🖼️', folder: '#2F6FED' },
  { kind: 'tweets', label: '.x', brand: '#1da1f2', emoji: '🪺', icon: oldeFaviconSrc('https://x.com', 64), folder: '#000000', folderOutline: true },
  { kind: 'xusers', label: 'Profiles', brand: '#8A8A8A', emoji: '@', folder: '#8A8A8A', guest: true },
  { kind: 'tumblr', label: 'Tumblr', brand: '#36465D', emoji: 't', icon: '/nav/tumblr.svg?v=2', folder: '#36465D', guest: true },
  { kind: 'pdf', label: '.pdf', brand: '#E5252A', emoji: '📄', folder: '#E5252A', guest: true },
  { kind: 'gif', label: 'GIF', brand: '#5B21B6', emoji: 'GIF', folder: '#5B21B6', guest: true },
  { kind: 'amazon', label: '.amazon', brand: '#ff9900', emoji: '📦', icon: oldeFaviconSrc('https://www.amazon.com', 64), folder: '#ff9900' },
  { kind: 'instagram', label: '.instagram', brand: '#e4405f', emoji: '📷', icon: oldeFaviconSrc('https://www.instagram.com', 64), folder: '#c13584', guest: true },
  { kind: 'wikipedia', label: 'Wikipedia', brand: '#000', emoji: 'W', icon: oldeFaviconSrc('https://www.wikipedia.org', 64), folder: '#ffffff', folderOutline: true, guest: true },
  { kind: 'websites', label: 'www', brand: '#111111', emoji: '🌐', folder: '#ffffff', folderOutline: true, guest: true },
]

/**
 * The channels as rail filter options — Source rides the top of the
 * filter stack, each row carrying its count and its platform brand
 * color. (No All row: an unfiltered rail IS all.)
 */
export function oldeDomainOptions(counts: Partial<Record<OldeKind, number>>): {
  value: string
  label: string
  count: number
  brand: string
  emoji: string
  icon?: string
}[] {
  return OLDE_CHANNELS.filter(channel => !channel.guest || (counts[channel.kind] ?? 0) > 0).map(
    channel => ({
      value: channel.kind,
      label: channel.label,
      count: counts[channel.kind] ?? 0,
      brand: channel.brand,
      emoji: channel.emoji,
      icon: channel.icon,
    }),
  )
}

export const QUOTE_TEXT_MAX = 2000
export const QUOTE_CITATION_MAX = 200
export const ATTRIBUTION_MAX = 160

/**
 * A pasted quotation — opening quotes and a real passage — not a caption
 * or the poster's own aside. Media posts still file these as the highlight
 * card; only unmarked leftover prose becomes the remark.
 */
export function looksLikeQuotedPassage(note: string): boolean {
  const trimmed = (note || '').trim()
  if (trimmed.length < 40) return false
  return /^["“«]/.test(trimmed)
}
/** Year field: "1989", "380 BC", "-380". */
export const OLDE_YEAR_MAX = 16
/** Filter bucket for any year before 1 AD. */
export const OLDE_ERA_ANCIENT = 'ancient'

/** Cloudinary folder for member-posted pictures. */
export const OLDE_UPLOAD_FOLDER = 'wvrld/oldetech'

/**
 * A posted picture must be one of ours — a Cloudinary delivery URL inside the
 * wvrld/oldetech folder — so the quotes API can't be used to hotlink arbitrary hosts.
 */
export function isOldeUploadUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return (
      parsed.protocol === 'https:'
      && parsed.hostname === 'res.cloudinary.com'
      && parsed.pathname.includes(`/${OLDE_UPLOAD_FOLDER}/`)
    )
  } catch {
    return false
  }
}

/** Strip tracking params so hunt URLs compare equal across Wikipedia/Open Library variants. */
export function oldeNormalizeImageUrl(url: string): string {
  try {
    const parsed = new URL(url.trim())
    const kept = new URLSearchParams()
    parsed.searchParams.forEach((value, key) => {
      if (!key.startsWith('utm_')) kept.set(key, value)
    })
    parsed.search = kept.toString()
    return parsed.href.replace(/\?$/, '')
  } catch {
    return url.trim()
  }
}

export function oldeImageUrlsMatch(a: string, b: string): boolean {
  if (!a.trim() || !b.trim()) return a.trim() === b.trim()
  return oldeNormalizeImageUrl(a) === oldeNormalizeImageUrl(b)
}

/** A member upload, or a cover already on the quote / work being emended. */
export function oldeAllowedImageUrl(
  url: string,
  stored: Iterable<string | null | undefined>,
): boolean {
  const next = url.trim()
  if (!next) return true
  if (isOldeUploadUrl(next)) return true
  for (const candidate of stored) {
    if (candidate && oldeImageUrlsMatch(next, candidate)) return true
  }
  return false
}

export const QUOTE_WORK_KINDS = [
  'book',
  'essay',
  'speech',
  'poem',
  'song',
  'letter',
  'interview',
  'film',
  // Media-link kinds — a YouTube post files its video, a Spotify post its song.
  'video',
  // Visual kinds — for picture entries sourced by the print-room curator.
  'painting',
  'photograph',
  'sculpture',
  'illustration',
  'other',
] as const

export type QuoteWorkKind = (typeof QUOTE_WORK_KINDS)[number]

/* One source page per PRIMARY creator. Book metadata loves to pack the
   whole title-page crew into the author line — "Marcus Aurelius, Ryan
   Holiday, and Gregory Hays", "Seneca (translated by Robin Campbell)" —
   and each variant used to mint its own QuoteAuthor. Translators,
   editors, and foreword writers never get profiles. */

/** A secondary-contributor clause: everything from here on is credits, not the author. */
const OLDE_CREDIT_CLAUSE =
  /(?:^|[,;:(]|\s)\s*(?:and\s+|with\s+)?(?:an?\s+)?(?:new\s+)?(?:translat\w*|trans\.|edited\b|editors?\b|editing\b|eds?\.|introduc\w*|foreword|preface|afterword|annotat\w*|commentar\w*|compil\w*|adapted\s+by|adaptation\b|illustrat\w*|abridg\w*|revised\s+by|selected\s+by|notes\s+by|retold\s+by|version\s+by|et\s+al\b)/i

/** ", Jr." style tails that belong to the first name, not a second person. */
const OLDE_NAME_SUFFIX = /^(?:jr|sr|ii|iii|iv|ph\.?\s?d|m\.?d|esq)\.?$/i

/** Institutions and bands aren't lists of people — never split their names. */
const OLDE_NOT_A_PERSON =
  /\b(?:for|of|the|centre|center|institute|institution|society|foundation|university|college|church|school|press|museum|bureau|department|committee|association|council|agency|magazine|journal|review|project|orchestra|ensemble|band|choir|company|studios?|collective)\b/i

/**
 * Cut a multi-name attribution down to its primary creator.
 * "Marcus Aurelius, Ryan Holiday, and Gregory Hays" → "Marcus Aurelius";
 * "Will Durant and GP Editors" → "Will Durant". Conservative on duos
 * that read as one billing: "Will and Ariel Durant" / "Simon & Garfunkel"
 * stay whole, because the left side alone is not a full name.
 */
export function oldePrimaryCreator(raw: string): string {
  const cleaned = (raw || '').replace(/\s+/g, ' ').trim()
  if (!cleaned) return ''

  // Parenthetical credits vanish wholesale: "Seneca (trans. Robin Campbell)".
  let name = cleaned.replace(/\s*\([^)]*\)/g, piece =>
    OLDE_CREDIT_CLAUSE.test(piece) ? '' : piece,
  ).trim()

  // Cut from the first credit clause on. A clause at position 0 means the
  // whole line is a credit ("Translated by Gregory Hays") — leave it alone
  // rather than reduce it to nothing.
  const credit = name.search(OLDE_CREDIT_CLAUSE)
  if (credit > 0) name = name.slice(0, credit)
  name = name.replace(/[,;:]\s*$/, '').replace(/\s+(?:and|&|with)\s*$/i, '').trim()

  // An institution ("St Ethelburga's Centre for Reconciliation and Peace")
  // is one name, not a list of people — no further splitting.
  if (!OLDE_NOT_A_PERSON.test(name)) {
    // First comma/semicolon segment, re-attaching "Jr."-style suffixes.
    const segments = name.split(/\s*[,;]\s*/).filter(Boolean)
    if (segments.length > 1) {
      name = segments[0]
      if (OLDE_NAME_SUFFIX.test(segments[1])) name = `${name}, ${segments[1]}`
    }

    // "A and B" / "A & B": keep the left side only when it stands as a
    // full name on its own (2+ words) — otherwise the pair shares a billing.
    const duo = name.split(/\s+(?:and|&)\s+/i)
    if (duo.length > 1 && duo[0].trim().split(' ').length >= 2) {
      name = duo[0].trim()
    }
  }

  name = name.trim()
  return name || cleaned
}

const OLDE_GENERIC_CREATOR =
  /^(playlist|unknown|anonymous|untitled|n\/a|various artists|various|chartorigin)$/i

/**
 * A name that belongs in the Sources grid: a writer, painter, band,
 * photographer — not the X handle, Tumblr blog, or playlist title the
 * asset arrived through.
 */
export function oldeLooksLikeCreator(raw: string): boolean {
  const name = (raw || '').replace(/\s+/g, ' ').trim()
  if (!name) return false
  if (OLDE_GENERIC_CREATOR.test(name)) return false
  if (/^@/.test(name) || /^https?:\/\//i.test(name)) return false
  if (/^(?:translated|trans\.|edited|editors?|illustrated|compiled|adapted|notes)\b/i.test(name)) {
    return false
  }
  const letters = name.replace(/[^A-Za-z]/g, '')
  if (letters.length >= 6 && name === name.toUpperCase()) return false
  if (!/\s/.test(name)) {
    if (/[a-z][A-Z]/.test(name)) return false
    if (name === name.toLowerCase()) return false
    if (/\d/.test(name) || /_/.test(name)) return false
  }
  return true
}

/** Primary creator name when it is source-grid material; otherwise empty. */
export function oldeDeskCreator(raw: string): string {
  const name = oldePrimaryCreator(raw)
  return oldeLooksLikeCreator(name) ? name : ''
}

/** Normalize a name/title into a URL slug: "Ralph Waldo Emerson" → "ralph-waldo-emerson". */
export function oldeSlugify(input: string) {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

/** Core relations every rendered quote needs (also used for repostOf nesting). */
export const quoteCoreInclude = {
  author: true,
  work: true,
  userProfile: {
    select: {
      username: true,
      slug: true,
      title: true,
      avatarUrl: true,
      headerUrl: true,
      imageHistory: true,
      highlightBg: true,
      highlightInk: true,
    },
  },
  _count: { select: { quoteLikes: true, replies: true, reposts: true } },
} as const

/** Standard include shape for rendering a quote card (one level of thread context). */
export const quoteInclude = {
  ...quoteCoreInclude,
  replyTo: {
    include: {
      userProfile: { select: { username: true, slug: true } },
      author: { select: { name: true, slug: true } },
    },
  },
  repostOf: { include: quoteCoreInclude },
} as const

/**
 * Stock face for a source with no hunted portrait: a quiet off-black-on-
 * off-black checkerboard (the banner checker's language, one step lighter
 * so it reads on the page). A data URI so every `<img>` slot — desk tiles,
 * index rows, library — takes it without special casing.
 */
export const OLDE_CHECKER_FACE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
    + '<defs><pattern id="c" width="16" height="16" patternUnits="userSpaceOnUse">'
    + '<rect width="16" height="16" fill="#101010"/>'
    + '<rect width="8" height="8" fill="#1d1d1d"/>'
    + '<rect x="8" y="8" width="8" height="8" fill="#1d1d1d"/>'
    + '</pattern></defs>'
    + '<rect width="64" height="64" fill="url(#c)"/></svg>',
)}`

/** Portrait for a quoted source: hunted image, else the house checker. */
export function oldeSourceFace(author: { imageUrl?: string | null; slug?: string }) {
  return author.imageUrl || OLDE_CHECKER_FACE
}

/**
 * QuoteAuthor rows store the current face as `imageUrl`. The member
 * library helpers speak `avatarUrl` / `headerUrl` / `imageHistory`, so
 * this is the one adapter source pages and APIs share.
 */
export function oldeAuthorMedia(author?: {
  imageUrl?: string | null
  headerUrl?: string | null
  imageHistory?: unknown
} | null) {
  return {
    avatarUrl: author?.imageUrl ?? null,
    headerUrl: author?.headerUrl ?? null,
    imageHistory: author?.imageHistory,
  }
}

/* ─── Brand apps ── every source wears its own seeded colorway ──────────
   Not wired into the live frontend yet. Kept here so a later Brands
   shelf can drop in without reinventing the palette. */

export type OldeBrandTheme = {
  bg: string
  bg2: string
  angle: number
  ink: string
  tally: string
  ratio: string
}

const OLDE_BRAND_RATIOS = ['1 / 1', '4 / 5', '3 / 4', '5 / 6', '6 / 5']

/**
 * Seeded brand colors from the same desert-mountain palette as the
 * generative avatars. A source's colorway never wanders between renders.
 */
export function oldeBrandTheme(seedText: string): OldeBrandTheme {
  const random = rng(seedFrom(seedText || 'source'))
  const anchor = EARTH_ANCHORS[Math.floor(random() * EARTH_ANCHORS.length)]
  const drift = 8 + random() * 12
  const angle = Math.round(random() * 360)
  const bg = hsl(anchor.h - drift / 2, anchor.s - 4, anchor.l + 6)
  const bg2 = hsl(anchor.h + drift, anchor.s + 6, anchor.l - 9)
  const dark = anchor.l >= 58
  const ink = dark ? 'hsl(24 22% 13%)' : 'hsl(42 45% 96%)'
  const lime = random() < 0.18 && !dark
  return {
    bg,
    bg2,
    angle,
    ink,
    tally: lime ? OLDE_LIME : `color-mix(in srgb, ${ink} 72%, transparent)`,
    ratio: OLDE_BRAND_RATIOS[Math.floor(random() * OLDE_BRAND_RATIOS.length)],
  }
}

export function oldeBrandStyle(seedText: string): CSSProperties {
  const theme = oldeBrandTheme(seedText)
  return {
    background: `linear-gradient(${theme.angle}deg, ${theme.bg}, ${theme.bg2})`,
    color: theme.ink,
    aspectRatio: theme.ratio,
    '--olde-brand-tally': theme.tally,
  } as CSSProperties
}

export function oldeAvatarSrc(profile: {
  avatarUrl?: string | null
  slug?: string | null
  username?: string | null
}) {
  const handle = oldePublicHandle(profile.slug || profile.username || 'anon')
  if (!profile.avatarUrl) return defaultAvatarDataUri(handle)
  // c_limit (not g_auto fill) so Settings pan/zoom frames the original.
  return getOptimizedImageUrl(profile.avatarUrl, { width: 400, height: 400 }) || profile.avatarUrl
}

/** Site-default column banner: Lascaux-style cave wall. Same file and
    framing brewmaster currently uses; not a member library entry. The
    front page is the only surface that still falls back to this painting. */
export const OLDE_DEFAULT_BANNER =
  'https://res.cloudinary.com/dtccopacz/image/upload/v1788803670/wvrld/headers/bd06f1be1c3a50978d477f0ab3013c5381aefc045b3953a8088cfe67528a4e2f.jpg'

export const OLDE_DEFAULT_BANNER_CROP: OldeBannerCrop = {
  focusX: 15.15821540880503,
  focusY: 64.05492424242424,
  zoom: 1.53,
}

/**
 * Stock banner for members and sources who have not chosen one: a
 * two-tone off-black checker, not the house cave. Sentinel (not a URL)
 * so the carousel can paint a CSS pattern that tiles at native size.
 */
export const OLDE_CHECKER_BANNER = 'olde:checker'

export type OldeBannerStock = 'checker' | 'house'

export function oldeStockBanner(stock: OldeBannerStock = 'checker') {
  return stock === 'house' ? OLDE_DEFAULT_BANNER : OLDE_CHECKER_BANNER
}

/** A profile's banner: their uploaded header, else the checker (or the
    house cave when `stock` is `'house'` — front page only). */
export function oldeBannerSrc(
  profile?: { headerUrl?: string | null } | null,
  stock: OldeBannerStock = 'checker',
) {
  return profile?.headerUrl || oldeStockBanner(stock)
}

/** Folder canvas slots — All plus one per type. Stock All is gray;
    the house Lucide mark is drawn in the UI, not stored here. */
export type OldeFolderId = 'all' | OldeKind

export const OLDE_FOLDER_SLOTS: {
  id: OldeFolderId
  label: string
  brand: string
  emoji?: string
  icon?: string
  outline?: boolean
  guest?: boolean
}[] = [
  { id: 'all', label: 'All', brand: '#4a4a4a', emoji: '🌐' },
  ...OLDE_CHANNELS.map(channel => ({
    id: channel.kind as OldeFolderId,
    label: channel.label,
    brand: channel.folder ?? channel.brand,
    emoji: channel.emoji,
    icon: channel.icon,
    outline: channel.folderOutline,
    guest: channel.guest,
  })),
]

export function isOldeFolderId(value: string): value is OldeFolderId {
  return OLDE_FOLDER_SLOTS.some(slot => slot.id === value)
}

/** Binary sim avatar slots — same folderWalls record as type pictures. */
export const OLDE_SIM_WALL_IDS = [
  'jung',
  'leguin',
  'hofstadter',
  'durant',
  'pg',
  'wintour',
  'nigo',
  'rams',
  'flw',
  'muir',
  'punk',
] as const
export type OldeSimWallId = (typeof OLDE_SIM_WALL_IDS)[number]
export type OldeSimWalls = Partial<Record<OldeSimWallId, string>>

export function isOldeSimWallId(value: string): value is OldeSimWallId {
  return (OLDE_SIM_WALL_IDS as readonly string[]).includes(value)
}

export type OldeWallSlotId = OldeFolderId | OldeAspectId | OldeSimWallId

export function isOldeWallSlotId(value: string): value is OldeWallSlotId {
  return isOldeFolderId(value) || isOldeAspectId(value) || isOldeSimWallId(value)
}

/** House folder drawings in /public/folders — complete pictograms, not
    clipped wallpapers. Custom uploads still clip to the silhouette. */
export const OLDE_DEFAULT_FOLDER_ART: Partial<Record<OldeFolderId, string>> = {
  all: '/folders/wvrld_folder_all.png',
  /* Chat borrows X's black folder; a white ChatGPT stamp sits on top. */
  chat: '/folders/wvrld_type_x.png',
  music: '/folders/wvrld_type_spotify.png',
  video: '/folders/wvrld_type_youtube.png',
  tweets: '/folders/wvrld_type_x.png',
  amazon: '/folders/wvrld_type_amazon.png',
  instagram: '/folders/wvrld_type_instagram.png',
  /* No dedicated drawing yet — grey stock + the CircleHelp mark, not
     the All PNG (that file is a transparency checkerboard). */
}

/** Custom folder wallpapers, stored as one imageHistory record
    `{type:'folderWalls', walls:{ all?: url, words?: url, … }, hidden?: id[]}`.
    Folders are on by default; `hidden` is the opt-out list. All cannot hide. */
export type OldeFolderWalls = Partial<Record<OldeFolderId, string>>

type FolderWallsRecord = {
  type: string
  walls?: Record<string, unknown>
  hidden?: unknown
}

function folderWallsRecord(
  profile?: { imageHistory?: unknown } | null,
): FolderWallsRecord | null {
  const raw = Array.isArray(profile?.imageHistory) ? profile.imageHistory : []
  const rec = raw.find(
    (entry): entry is FolderWallsRecord =>
      Boolean(entry)
      && typeof entry === 'object'
      && (entry as { type?: unknown }).type === 'folderWalls',
  )
  return rec ?? null
}

export function oldeFolderWalls(profile?: { imageHistory?: unknown } | null): OldeFolderWalls {
  const rec = folderWallsRecord(profile)
  const walls = rec?.walls
  if (!walls || typeof walls !== 'object') return {}
  const out: OldeFolderWalls = {}
  for (const [id, url] of Object.entries(walls)) {
    if (isOldeFolderId(id) && typeof url === 'string' && url) out[id] = url
  }
  return out
}

/**
 * Type folders the member has turned off on their page. Missing / empty
 * means every folder is shown (the signup default). `all` is never hidden.
 */
export function oldeFolderHidden(
  profile?: { imageHistory?: unknown } | null,
): OldeFolderId[] {
  const rec = folderWallsRecord(profile)
  if (!Array.isArray(rec?.hidden)) return []
  return rec.hidden.filter(
    (id): id is OldeFolderId => typeof id === 'string' && isOldeFolderId(id) && id !== 'all',
  )
}

export function oldeFolderIsHidden(id: OldeFolderId, hidden: readonly OldeFolderId[]): boolean {
  return id !== 'all' && hidden.includes(id)
}

type FolderWallRecord = {
  type?: unknown
  id?: unknown
  url?: unknown
  focusX?: unknown
  focusY?: unknown
  zoom?: unknown
}

function folderWallRecords(
  profile?: { imageHistory?: unknown } | null,
): FolderWallRecord[] {
  const raw = Array.isArray(profile?.imageHistory) ? profile.imageHistory : []
  return raw.filter(
    (entry): entry is FolderWallRecord =>
      Boolean(entry)
      && typeof entry === 'object'
      && (entry as { type?: unknown }).type === 'folderWall',
  )
}

/**
 * Wallpapers uploaded for one folder slot, current wall first. A wall
 * that only lives on the `walls` dict (pre-library) still appears.
 */
export function oldeFolderWallHistory(
  profile: { imageHistory?: unknown } | null | undefined,
  id: OldeWallSlotId,
): string[] {
  const current = isOldeAspectId(id)
    ? oldeAspectWalls(profile)[id]
    : isOldeSimWallId(id)
      ? oldeSimWalls(profile)[id]
      : oldeFolderWalls(profile)[id]
  const urls = folderWallRecords(profile)
    .filter(rec => rec.id === id && typeof rec.url === 'string' && rec.url)
    .map(rec => rec.url as string)
  return [...new Set(current ? [current, ...urls] : urls)]
}

/** Per-slot wallpaper libraries, omitting slots that have none. */
export function oldeFolderWallLibrary(
  profile?: { imageHistory?: unknown } | null,
): Partial<Record<OldeWallSlotId, string[]>> {
  const out: Partial<Record<OldeWallSlotId, string[]>> = {}
  for (const slot of OLDE_FOLDER_SLOTS) {
    const urls = oldeFolderWallHistory(profile, slot.id)
    if (urls.length) out[slot.id] = urls
  }
  for (const aspect of OLDE_ASPECTS) {
    const urls = oldeFolderWallHistory(profile, aspect.id)
    if (urls.length) out[aspect.id] = urls
  }
  for (const id of OLDE_SIM_WALL_IDS) {
    const urls = oldeFolderWallHistory(profile, id)
    if (urls.length) out[id] = urls
  }
  return out
}

/**
 * Folder-wallpaper framing, keyed by url. Crops ride `{type:'folderWall'}`
 * records the same way avatar/banner crops ride theirs.
 */
export function oldeFolderWallCrops(
  profile?: { imageHistory?: unknown } | null,
): Record<string, OldeBannerCrop> {
  const crops: Record<string, OldeBannerCrop> = {}
  for (const rec of folderWallRecords(profile)) {
    if (typeof rec.url !== 'string' || !rec.url) continue
    if (
      typeof rec.focusX !== 'number'
      && typeof rec.focusY !== 'number'
      && typeof rec.zoom !== 'number'
    ) continue
    crops[rec.url] = clampOldeBannerCrop(rec as Partial<OldeBannerCrop>)
  }
  return crops
}

/**
 * Place a wallpaper inside the 80×60 folder viewBox: cover-sized, then
 * zoomed, then panned by focus (0…100). Zoom 1 / focus 50,50 is a centered
 * slice — the same picture folders used before crops existed.
 */
export function oldeFolderWallBox(crop?: Partial<OldeBannerCrop> | null) {
  const framed = clampOldeBannerCrop(crop)
  const width = 80 * framed.zoom
  const height = 60 * framed.zoom
  return {
    x: 0 + (80 - width) * (framed.focusX / 100),
    y: 0 + (60 - height) * (framed.focusY / 100),
    width,
    height,
  }
}

function historyUrls(
  profile: { imageHistory?: unknown } | null | undefined,
  type: 'header' | 'avatar',
): string[] {
  const raw = Array.isArray(profile?.imageHistory) ? profile.imageHistory : []
  return raw
    .filter(
      (rec): rec is { type: string; url: string } =>
        Boolean(rec) && typeof rec === 'object'
        && (rec as { type?: unknown }).type === type
        && typeof (rec as { url?: unknown }).url === 'string'
        && Boolean((rec as { url?: string }).url),
    )
    .map(rec => rec.url)
}

/**
 * Every banner the member has uploaded, current one first. History lives in
 * UserProfile.imageHistory as {type:'header', url, usedAt} records (library
 * order, first is current); a headerUrl set before history existed still
 * shows up because the current banner is always prepended.
 */
export function oldeBannerHistory(profile?: {
  headerUrl?: string | null
  imageHistory?: unknown
} | null): string[] {
  const current = profile?.headerUrl || null
  const urls = historyUrls(profile, 'header')
  return [...new Set(current ? [current, ...urls] : urls)]
}

/**
 * Every avatar the member has uploaded, current one first. Same
 * imageHistory bag as banners, {type:'avatar'} records. An avatarUrl
 * set before history existed is still prepended so it stays in the
 * library.
 */
export function oldeAvatarHistory(profile?: {
  avatarUrl?: string | null
  imageHistory?: unknown
} | null): string[] {
  const current = profile?.avatarUrl || null
  const urls = historyUrls(profile, 'avatar')
  return [...new Set(current ? [current, ...urls] : urls)]
}

/** True when `urls` is the same set as `known`, same length, no dupes. */
export function isOldeHistoryPermutation(known: string[], urls: unknown): urls is string[] {
  if (!Array.isArray(urls) || urls.length !== known.length || urls.length === 0) return false
  const seen = new Set<string>()
  for (const url of urls) {
    if (typeof url !== 'string' || !url || !known.includes(url) || seen.has(url)) return false
    seen.add(url)
  }
  return true
}

/**
 * Rewrite `{type}` records to `urls` order (first is current). Other
 * imageHistory types pass through behind them. Existing records keep
 * their extra fields (banner crop, etc.).
 */
export function reorderOldeImageHistory(
  history: unknown,
  type: 'avatar' | 'header',
  urls: string[],
): Record<string, unknown>[] {
  const raw = Array.isArray(history) ? history : []
  const byUrl = new Map<string, Record<string, unknown>>()
  const rest: Record<string, unknown>[] = []
  for (const rec of raw) {
    if (!rec || typeof rec !== 'object') continue
    const record = rec as Record<string, unknown>
    if (record.type === type && typeof record.url === 'string' && record.url) {
      if (!byUrl.has(record.url)) byUrl.set(record.url, record)
    } else {
      rest.push(record)
    }
  }
  const now = new Date().toISOString()
  const ordered = urls.map((url, index) => {
    const prior = byUrl.get(url)
    if (prior) return index === 0 ? { ...prior, type, url, usedAt: now } : { ...prior, type, url }
    return { type, url, usedAt: now }
  })
  return [...ordered, ...rest]
}

/** Per-banner framing: focus (0…100 on each axis) and zoom. */
export type OldeBannerCrop = { focusX: number; focusY: number; zoom: number }

export const OLDE_BANNER_CROP_DEFAULT: OldeBannerCrop = { focusX: 50, focusY: 50, zoom: 1 }
export const OLDE_BANNER_ZOOM_MAX = 2.5

function clampFocus(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(100, Math.max(0, value))
    : fallback
}

export function clampOldeBannerCrop(crop?: Partial<OldeBannerCrop> | null): OldeBannerCrop {
  const zoom = typeof crop?.zoom === 'number' && Number.isFinite(crop.zoom)
    ? Math.min(OLDE_BANNER_ZOOM_MAX, Math.max(1, crop.zoom))
    : OLDE_BANNER_CROP_DEFAULT.zoom
  return {
    focusX: clampFocus(crop?.focusX, OLDE_BANNER_CROP_DEFAULT.focusX),
    focusY: clampFocus(crop?.focusY, OLDE_BANNER_CROP_DEFAULT.focusY),
    zoom,
  }
}

function oldeImageCrops(
  profile: { imageHistory?: unknown } | null | undefined,
  type: 'avatar' | 'header',
): Record<string, OldeBannerCrop> {
  const raw = Array.isArray(profile?.imageHistory) ? profile.imageHistory : []
  const crops: Record<string, OldeBannerCrop> = {}
  for (const rec of raw) {
    if (!rec || typeof rec !== 'object') continue
    const record = rec as {
      type?: unknown
      url?: unknown
      focusX?: unknown
      focusY?: unknown
      zoom?: unknown
    }
    if (record.type !== type || typeof record.url !== 'string' || !record.url) continue
    if (
      typeof record.focusX !== 'number'
      && typeof record.focusY !== 'number'
      && typeof record.zoom !== 'number'
    ) continue
    crops[record.url] = clampOldeBannerCrop(record as Partial<OldeBannerCrop>)
  }
  return crops
}

/**
 * Every saved banner framing, keyed by url. Crops ride the same
 * imageHistory {type:'header'} records the banner collection lives in.
 */
export function oldeBannerCrops(profile?: {
  imageHistory?: unknown
} | null): Record<string, OldeBannerCrop> {
  return oldeImageCrops(profile, 'header')
}

/**
 * What the page actually paints: the member's library, or a stock
 * fallback when they have not chosen a banner yet. Members and sources
 * get the off-black checker; the front page passes `'house'` to keep
 * the cave wall. The stock file is never prepended into imageHistory.
 */
export function oldeDisplayBanners(
  profile?: {
    headerUrl?: string | null
    imageHistory?: unknown
  } | null,
  stock: OldeBannerStock = 'checker',
): string[] {
  const history = oldeBannerHistory(profile)
  return history.length ? history : [oldeStockBanner(stock)]
}

export function oldeDisplayBannerCrops(
  profile?: {
    headerUrl?: string | null
    imageHistory?: unknown
  } | null,
  stock: OldeBannerStock = 'checker',
): Record<string, OldeBannerCrop> {
  const crops = oldeBannerCrops(profile)
  if (oldeBannerHistory(profile).length) return crops
  if (stock === 'house') {
    return { ...crops, [OLDE_DEFAULT_BANNER]: OLDE_DEFAULT_BANNER_CROP }
  }
  return crops
}

/**
 * Every saved avatar framing, keyed by url. Same fields as banners,
 * riding {type:'avatar'} records.
 */
export function oldeAvatarCrops(profile?: {
  imageHistory?: unknown
} | null): Record<string, OldeBannerCrop> {
  return oldeImageCrops(profile, 'avatar')
}

/** Inline vars the banner CSS reads: object-position and scale. */
export function oldeBannerCropVars(crop?: OldeBannerCrop | null) {
  const framed = clampOldeBannerCrop(crop)
  return {
    '--olde-banner-focus-x': `${framed.focusX}%`,
    '--olde-banner-focus-y': `${framed.focusY}%`,
    '--olde-banner-zoom': `${framed.zoom}`,
  } as CSSProperties
}

/** Inline vars the face CSS reads: object-position and scale. */
export function oldeAvatarCropVars(crop?: OldeBannerCrop | null) {
  const framed = clampOldeBannerCrop(crop)
  return {
    '--olde-face-focus-x': `${framed.focusX}%`,
    '--olde-face-focus-y': `${framed.focusY}%`,
    '--olde-face-zoom': `${framed.zoom}`,
  } as CSSProperties
}

/** Crop vars for a profile's current face, or a specific history url. */
export function oldeAvatarCropStyle(
  profile?: { imageHistory?: unknown; avatarUrl?: string | null } | null,
  url?: string | null,
) {
  const key = url ?? profile?.avatarUrl ?? null
  return oldeAvatarCropVars(key ? oldeAvatarCrops(profile)[key] : null)
}

export function oldeProfilePath(handle: string) {
  return `/${encodeURIComponent(handle)}`
}

export function oldeAuthorPath(authorSlug: string) {
  return `/source/${encodeURIComponent(authorSlug)}`
}

export function oldeWorkPath(authorSlug: string, workSlug: string) {
  return `/source/${encodeURIComponent(authorSlug)}/${encodeURIComponent(workSlug)}`
}

/** Every post has a URL: the permalink where its thread lives. */
export function oldeQuotePath(id: number) {
  return `/quote/${id}`
}

/** Queue publish targets — the house record plus the archive radios. */
export const OLDE_QUEUE_POST_AS = ['pieratt', 'followsophia', 'drstrangeloop', 'dienew'] as const
export type OldeQueuePostAs = (typeof OLDE_QUEUE_POST_AS)[number]

/** Archive radios — Aesthetics / Mind / Soul flowers, distinct from human members. */
export const OLDE_AI_HANDLES = ['followsophia', 'drstrangeloop', 'dienew'] as const
export type OldeAiHandle = (typeof OLDE_AI_HANDLES)[number]

/** Older slugs still resolve after the Soul / Art / Mind handle change. */
export const OLDE_AI_HANDLE_ALIASES: Record<string, OldeAiHandle> = {
  soul: 'followsophia',
  followsofia: 'followsophia',
  mind: 'drstrangeloop',
  brewmaker: 'drstrangeloop',
  beauty: 'dienew',
  art: 'dienew',
}

export const OLDE_AI_ASPECT_NAMES: Record<OldeAiHandle, string> = {
  followsophia: 'Soul',
  drstrangeloop: 'Mind',
  dienew: 'Aesthetics',
}

/** House-desk type marks: Aesthetics / Mind / Soul, each a radio's record. */
export const OLDE_ASPECTS = [
  { id: 'art', label: 'Aesthetics', handle: 'dienew' as const, color: '#ff5c7a', colorTo: '#ffd36a' },
  { id: 'mind', label: 'Mind', handle: 'drstrangeloop' as const, color: '#4aa3ff', colorTo: '#7a5cff' },
  { id: 'soul', label: 'Soul', handle: 'followsophia' as const, color: '#e0b429', colorTo: '#ff6a3c' },
] as const
export type OldeAspectId = (typeof OLDE_ASPECTS)[number]['id']
export type OldeAspect = (typeof OLDE_ASPECTS)[number]
export type OldeAspectWalls = Partial<Record<OldeAspectId, string>>
export type OldeAspectArt = {
  src: string
  crop: OldeBannerCrop | null
  own: boolean
}

export function isOldeAspectId(value: string): value is OldeAspectId {
  return OLDE_ASPECTS.some(aspect => aspect.id === value)
}

/** Custom Aesthetics / Mind / Soul pictures on this desk. Stored in
    the same `folderWalls` record as type-folder walls, keyed `art` /
    `mind` / `soul`. Missing keys fall through to the house desk. */
export function oldeAspectWalls(
  profile?: { imageHistory?: unknown } | null,
): OldeAspectWalls {
  const rec = folderWallsRecord(profile)
  const walls = rec?.walls
  if (!walls || typeof walls !== 'object') return {}
  const out: OldeAspectWalls = {}
  for (const [id, url] of Object.entries(walls)) {
    if (isOldeAspectId(id) && typeof url === 'string' && url) out[id] = url
  }
  return out
}

/** Folder + aspect walls together — the API must round-trip both
    when saving one slot or the other would be wiped. */
export function oldeSimWalls(
  profile?: { imageHistory?: unknown } | null,
): OldeSimWalls {
  const rec = folderWallsRecord(profile)
  const walls = rec?.walls
  if (!walls || typeof walls !== 'object') return {}
  const out: OldeSimWalls = {}
  for (const [id, url] of Object.entries(walls)) {
    if (isOldeSimWallId(id) && typeof url === 'string' && url) out[id] = url
  }
  return out
}

export function oldeSimArt(
  profile: { imageHistory?: unknown } | null | undefined,
  id: OldeSimWallId,
  house?: { imageHistory?: unknown } | null,
): OldeAspectArt | null {
  const ownUrl = oldeSimWalls(profile)[id]
  if (ownUrl) {
    return {
      src: ownUrl,
      crop: oldeFolderWallCrops(profile)[ownUrl] ?? null,
      own: true,
    }
  }
  const houseUrl = oldeSimWalls(house)[id]
  if (houseUrl) {
    return {
      src: houseUrl,
      crop: oldeFolderWallCrops(house)[houseUrl] ?? null,
      own: false,
    }
  }
  return null
}

/** Folder + aspect + sim walls together — the API must round-trip every
    slot or saving one kind would wipe the others. */
export function oldeStoredWalls(
  profile?: { imageHistory?: unknown } | null,
): OldeFolderWalls & OldeAspectWalls & OldeSimWalls {
  return {
    ...oldeFolderWalls(profile),
    ...oldeAspectWalls(profile),
    ...oldeSimWalls(profile),
  }
}

/**
 * Picture for one type mark: this desk's upload, else the Wvrld
 * house upload, else null (the two-color flower). House crops
 * ride the house record so a member who has not set their own still
 * gets the house framing.
 */
export function oldeAspectArt(
  profile: { imageHistory?: unknown } | null | undefined,
  id: OldeAspectId,
  house?: { imageHistory?: unknown } | null,
): OldeAspectArt | null {
  const ownUrl = oldeAspectWalls(profile)[id]
  if (ownUrl) {
    return {
      src: ownUrl,
      crop: oldeFolderWallCrops(profile)[ownUrl] ?? null,
      own: true,
    }
  }
  const houseUrl = oldeAspectWalls(house)[id]
  if (houseUrl) {
    return {
      src: houseUrl,
      crop: oldeFolderWallCrops(house)[houseUrl] ?? null,
      own: false,
    }
  }
  return null
}

/** House pictures for every type, keyed for the feed/context. */
export function oldeAspectDefaultMap(
  house?: { imageHistory?: unknown } | null,
): Partial<Record<OldeAspectId, { src: string; crop: OldeBannerCrop | null }>> {
  const out: Partial<Record<OldeAspectId, { src: string; crop: OldeBannerCrop | null }>> = {}
  for (const aspect of OLDE_ASPECTS) {
    const art = oldeAspectArt(house, aspect.id)
    if (art) out[aspect.id] = { src: art.src, crop: art.crop }
  }
  return out
}

export function canonicalOldeAiHandle(value: unknown): OldeAiHandle | null {
  if (typeof value !== 'string') return null
  if ((OLDE_AI_HANDLES as readonly string[]).includes(value)) return value as OldeAiHandle
  return OLDE_AI_HANDLE_ALIASES[value] ?? null
}

export function oldeAspectByHandle(handle: string): OldeAspect | null {
  const canonical = canonicalOldeAiHandle(handle)
  if (!canonical) return null
  return OLDE_ASPECTS.find(aspect => aspect.handle === canonical) ?? null
}

/** Canonical handle plus every older slug that still maps to it. */
export function oldeAiLookupSlugs(handle: string): string[] {
  const canonical = canonicalOldeAiHandle(handle)
  if (!canonical) return [handle]
  const aliases = Object.entries(OLDE_AI_HANDLE_ALIASES)
    .filter(([, to]) => to === canonical)
    .map(([from]) => from)
  return [...new Set([canonical, ...aliases])]
}

export function oldeProfileSlugWhere(handle: string) {
  return oldeAiLookupSlugs(handle).flatMap(slug => [{ slug }, { username: slug }])
}

export function isOldeAiHandle(value: unknown): boolean {
  return canonicalOldeAiHandle(value) !== null
}

/** Public URL / @handle: old radio slugs display as followsophia / drstrangeloop / dienew. */
export function oldePublicHandle(value: unknown): string {
  if (typeof value !== 'string' || !value) return ''
  return canonicalOldeAiHandle(value) ?? value
}

export function oldeProfileHandle(profile?: {
  slug?: string | null
  username?: string | null
} | null): string {
  return oldePublicHandle(profile?.slug || profile?.username || '')
}

export function oldeAiAspectName(handle: string) {
  const canonical = canonicalOldeAiHandle(handle)
  return canonical ? OLDE_AI_ASPECT_NAMES[canonical] : null
}

/** Public handle without decoration — followsophia, pieratt, etc. */
export function oldeMarkedHandle(value: unknown): string {
  return oldePublicHandle(value)
}

/** Display name for a profile row — same as stored, no suffix. */
export function oldeMarkedName(name: string, handle: string): string {
  const trimmed = name.trim()
  if (!trimmed) return oldeMarkedHandle(handle)
  return trimmed
}

/** @ for members, / for the three archive radios. */
export function oldeHandleSigil(value: unknown): '@' | '/' {
  return isOldeAiHandle(value) ? '/' : '@'
}

/** Prefixed public handle — @pieratt or /dienew. */
export function oldePrefixedHandle(value: unknown): string {
  const handle = oldeMarkedHandle(value)
  if (!handle) return ''
  return `${oldeHandleSigil(value)}${handle}`
}

/** Masonry / Squares column count — two items sit two-up, not three. */
export function oldeGalleryCols(count: number): number {
  if (count <= 1) return 1
  if (count === 2) return 2
  return 3
}

/** Face for a queue "post as" control — avatar instead of a @handle. */
export type OldeQueueFace = {
  handle: OldeQueuePostAs
  src: string
  style: CSSProperties
}

export function canonicalOldeQueuePostAs(value: unknown): OldeQueuePostAs | null {
  if (value === 'pieratt') return 'pieratt'
  return canonicalOldeAiHandle(value)
}

export function isOldeQueuePostAs(value: unknown): boolean {
  return canonicalOldeQueuePostAs(value) !== null
}

/** Pieratt (and the radios, while inhabited) can file onto any house account. */
export function oldeCanPostAsRadios(handle: string | null | undefined): boolean {
  if (!handle) return false
  return handle === 'pieratt' || handle === 'wvrld' || isOldeAiHandle(handle)
}

/** Handles the editor/composer can assign a post to. */
export function oldePosterHandles(viewerHandle: string | null | undefined): string[] {
  if (!oldeCanPostAsRadios(viewerHandle)) return []
  return [...new Set([viewerHandle!, 'pieratt', ...OLDE_AI_HANDLES])]
}

/* ─── Picture layouts ── how a post's photographs sit in the card.
   'masonry' (the stored null) is the natural-ratio three-column pile;
   the queue can pin any of the others per post, and the pick survives
   publish because approving flips the same Quote row public. */
export const OLDE_PICTURE_LAYOUTS = [
  'masonry',
  'square',
  'stack',
  'seamless',
] as const
export type OldePictureLayout = (typeof OLDE_PICTURE_LAYOUTS)[number]

/** One-word faces for the queue's layout picker. */
export const OLDE_PICTURE_LAYOUT_LABELS: Record<OldePictureLayout, string> = {
  masonry: 'Pile', // natural-ratio three-column masonry (default)
  square: 'Squares', // uniform square crop tiles
  stack: 'Tall', // no grid — full-measure natural ratio, stacked with gaps
  seamless: 'Seamless', // the tall stack with zero padding — one continuous sheet
}

/** CLIP expand grows a picture post toward this many companions.
    Manual drag in the queue is not bound by this — only the More button. */
export const OLDE_PICTURE_EXPAND_MAX = 12
/** Pictures added per More click. */
export const OLDE_PICTURE_EXPAND_STEP = 5

export function isOldePictureLayout(value: unknown): value is OldePictureLayout {
  return typeof value === 'string' && (OLDE_PICTURE_LAYOUTS as readonly string[]).includes(value)
}

/** Stored value → rendering layout: null/unknown fall back to the pile. */
export function resolveOldePictureLayout(value: unknown): OldePictureLayout {
  return isOldePictureLayout(value) ? value : 'masonry'
}

/** Newest public rows loaded before in-memory type filters.
 *  Mosaic desks classify after the query, so a tweet flood used to
 *  push Instagram / Amazon / etc. out of a 200-row window. */
export const OLDE_RECORD_TAKE = 2000

/* ─── In-page filters ── the header index lists narrow the record in place.
   Selections ride the URL as comma lists (?src=a,b&era=1980) so
   the pages stay server-rendered; clicking an option toggles it. Mosaic
   folders use the folder name as the path (/spotify). Within
   one list picks widen (any of); across lists they narrow (AND).
   The verb tabs ride a separate `tab=` so a Type pick never lights a tab. */

export const OLDE_TABS = [
  { id: 'read', kinds: ['words', 'tweets', 'chat', 'pdf', 'wikipedia', 'websites', 'amazon'] as OldeKind[], label: 'Read', emoji: '📖', brand: '#8a7a66' },
  { id: 'watch', kinds: ['video'] as OldeKind[], label: 'Watch', emoji: '📺', brand: '#f00' },
  { id: 'listen', kinds: ['music', 'radio'] as OldeKind[], label: 'Listen', emoji: '🎧', brand: '#1db954' },
  { id: 'look', kinds: ['images', 'instagram', 'gif'] as OldeKind[], label: 'Look', emoji: '🖼️', brand: '#36465d' },
] as const

export type OldeTabId = (typeof OLDE_TABS)[number]['id']

export const OLDE_FILTER_DIMS = ['kind', 'src', 'who', 'member', 'era'] as const
export type OldeFilterDim = (typeof OLDE_FILTER_DIMS)[number]

export type OldeFeedSort = 'recent' | 'random'
export const OLDE_PAGE_VIEWS = ['feed', 'grid', 'mosaic'] as const
export type OldePageView = (typeof OLDE_PAGE_VIEWS)[number]

function isOldePageView(value: string | undefined): value is OldePageView {
  return value === 'feed' || value === 'grid' || value === 'mosaic'
}

export type OldeFilterState = Partial<Record<OldeFilterDim, string[]>> & {
  tab?: OldeTabId
  sort?: OldeFeedSort
  view?: OldePageView
}

export function oldeParseSort(raw?: string): OldeFeedSort {
  return raw === 'random' ? 'random' : 'recent'
}

export const OLDE_VIEW_COOKIE = 'olde-view'

export function oldeParseView(raw?: string): OldePageView {
  return oldeResolveView(raw)
}

/** Query wins when it is explicit; otherwise mosaic. Leftover
 *  `feed` / `grid` cookies are old defaults, not a chosen layout. */
export function oldeResolveView(query?: string, cookie?: string): OldePageView {
  if (isOldePageView(query)) return query
  if (cookie === 'mosaic') return cookie
  return 'mosaic'
}

export function oldeWriteViewCookie(view: OldePageView) {
  if (typeof document === 'undefined') return
  document.cookie = `${OLDE_VIEW_COOKIE}=${view}; Path=/; Max-Age=31536000; SameSite=Lax`
}

export const OLDE_INDEX_COOKIE = 'olde-index'

/** Remembered META fold, else whatever the filters require. */
export function oldeResolveIndex(forced: boolean, cookie?: string): boolean {
  if (cookie === 'open') return true
  if (cookie === 'closed') return false
  return forced
}

export function oldeWriteIndexCookie(open: boolean) {
  if (typeof document === 'undefined') return
  document.cookie = `${OLDE_INDEX_COOKIE}=${open ? 'open' : 'closed'}; Path=/; Max-Age=31536000; SameSite=Lax`
}

export function oldeShuffle<T>(items: T[]): T[] {
  const next = items.slice()
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const swap = next[i]
    next[i] = next[j]
    next[j] = swap
  }
  return next
}

/** Spread queue drafts across a window so one radio does not clump at the top. */
export function oldeQueueTimestampMix(
  ids: number[],
  now = Date.now(),
  spanMs = 3 * 60 * 60 * 1000,
): { id: number; createdAt: Date }[] {
  if (ids.length <= 1) {
    return ids.map(id => ({ id, createdAt: new Date(now) }))
  }
  const ranks = oldeShuffle(ids.map((_, i) => i))
  const denom = ids.length - 1
  return ids.map((id, i) => ({
    id,
    createdAt: new Date(now - (ranks[i] / denom) * spanMs),
  }))
}

export function oldeParseTab(raw?: string): OldeTabId | undefined {
  return OLDE_TABS.some(tab => tab.id === raw) ? (raw as OldeTabId) : undefined
}

export function oldeTabKinds(tab?: OldeTabId): OldeKind[] {
  return OLDE_TABS.find(entry => entry.id === tab)?.kinds.slice() ?? []
}

/** Type picks if any, otherwise the current tab's kinds. */
export function oldeViewKinds(state: OldeFilterState): string[] {
  if (state.kind?.length) return state.kind
  return oldeTabKinds(state.tab)
}

export function oldeImagesOnly(state: OldeFilterState): boolean {
  const kinds = oldeViewKinds(state)
  return kinds.length > 0 && kinds.every(kind => kind === 'images')
}

/** One quote reduced to its filterable coordinates (null = not applicable). */
export type OldeFilterRow = Partial<Record<OldeFilterDim, string | null>>

export function oldeParseFilterList(raw?: string): string[] {
  if (!raw) return []
  return raw
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
}

export function oldeFilterQuery(state: OldeFilterState): string {
  const parts: string[] = []
  if (state.tab) parts.push(`tab=${state.tab}`)
  for (const dim of OLDE_FILTER_DIMS) {
    const values = state[dim]
    if (values?.length) parts.push(`${dim}=${values.map(encodeURIComponent).join(',')}`)
  }
  if (state.sort === 'random') parts.push('sort=random')
  return parts.length ? `?${parts.join('&')}` : ''
}

/** Query string with one value toggled in/out of its dimension. */
export function oldeToggleQuery(
  state: OldeFilterState,
  dimension: OldeFilterDim,
  value: string,
): string {
  const current = new Set(state[dimension] ?? [])
  if (current.has(value)) current.delete(value)
  else current.add(value)
  return oldeFilterQuery({ ...state, [dimension]: [...current] })
}

/** Filter coordinates for a posted row (a repost files under its original). */
export function oldeQuoteFilterRow(quote: {
  kind?: string | null
  imageUrl?: string | null
  links?: unknown
  author?: { slug: string } | null
  work?: { year?: number | null } | null
  userProfile: { slug?: string | null; username: string }
  repostOf?: {
    kind?: string | null
    imageUrl?: string | null
    links?: unknown
    author?: { slug: string } | null
    work?: { year?: number | null } | null
  } | null
}): OldeFilterRow {
  const display = quote.repostOf ?? quote
  return {
    kind: oldeKind(display),
    src: display.author?.slug ?? null,
    member: quote.userProfile.slug || quote.userProfile.username,
    era: oldeEra(display.work?.year),
  }
}

export function oldeNewPostsLabel(count: number) {
  if (count <= 0) return ''
  if (count === 1) return '1 new post'
  if (count >= 20) return '20+ new posts'
  return `${count} new posts`
}

/**
 * CSS columns fill top-to-bottom, then left-to-right. Feeding them
 * this order makes the newest items (source index 0, 1, 2…) sit
 * across the top of the columns instead of running down column 1.
 */
export function oldePackColumnMajor<T>(items: T[], cols: number): T[] {
  if (cols <= 1 || items.length <= 1) return items
  const packed: T[] = []
  for (let col = 0; col < cols; col++) {
    for (let i = col; i < items.length; i += cols) {
      packed.push(items[i])
    }
  }
  return packed
}

/** Highest id in a loaded record — not quotes[0], which is newest-by-time. */
export function oldeNewestQuoteId(quotes: { id: number }[]): number {
  let max = 0
  for (const quote of quotes) if (quote.id > max) max = quote.id
  return max
}

/**
 * Does a row survive the picks? AND across dimensions, OR within one —
 * `skip` leaves one dimension unjudged (for relevance checks below).
 */
export function oldeRowMatches(
  row: OldeFilterRow,
  state: OldeFilterState,
  skip?: OldeFilterDim,
): boolean {
  const tabKinds = oldeTabKinds(state.tab)
  if (tabKinds.length) {
    if (!row.kind || !tabKinds.includes(row.kind as OldeKind)) return false
  }
  for (const dim of OLDE_FILTER_DIMS) {
    if (dim === skip) continue
    const sel = state[dim]
    if (!sel?.length) continue
    const value = row[dim]
    if (!value || !sel.includes(value)) return false
  }
  return true
}

/**
 * Cross-dimension relevance: the values in `dim` still reachable given the
 * picks in every OTHER dimension. Options outside this set render dimmed
 * (but stay clickable — a pick can always widen the AND).
 */
export function oldeRelevantValues(
  rows: OldeFilterRow[],
  state: OldeFilterState,
  dim: OldeFilterDim,
): Set<string> {
  const out = new Set<string>()
  for (const row of rows) {
    const value = row[dim]
    if (!value || out.has(value)) continue
    if (oldeRowMatches(row, state, dim)) out.add(value)
  }
  return out
}

/** Any pick anywhere? (drives the is-lit brightening of compatible options) */
export function oldeAnyFilter(state: OldeFilterState): boolean {
  return Boolean(state.tab) || OLDE_FILTER_DIMS.some(dim => state[dim]?.length)
}

/**
 * A work year as stored on QuoteWork: negative means BC (‑380 → 380 BC).
 * Accepts "380 BC", "380 BCE", "-380", "44 AD", "1989".
 */
export function parseOldeYear(raw: unknown): number | null {
  const text = String(raw ?? '').trim()
  if (!text) return null
  const bc = /(?:\b(?:bc|bce)|b\.c\.?e?\.?)/i.test(text)
  const ad = /(?:\b(?:ad|ce)|a\.d\.?|c\.e\.?)/i.test(text)
  const digits = text.match(/-?\d{1,4}/)
  if (!digits) return null
  let year = Number.parseInt(digits[0], 10)
  if (!Number.isFinite(year) || year === 0) return null
  year = bc || (year < 0 && !ad) ? -Math.abs(year) : Math.abs(year)
  if (year < -4000 || year > 2100) return null
  return year
}

export function formatOldeYear(year: number): string {
  return year < 0 ? `${Math.abs(year)} BC` : String(year)
}

/**
 * Era bucket for a work year: decades from 1900 on, centuries from 1–1899,
 * everything BC in one Ancient bin.
 */
export function oldeEra(year?: number | null): string | null {
  if (year == null || !Number.isFinite(year)) return null
  if (year < 1) return OLDE_ERA_ANCIENT
  if (year >= 1900) return String(Math.floor(year / 10) * 10)
  if (year < 100) return '1'
  return String(Math.floor(year / 100) * 100)
}

export function oldeEraLabel(era: string): string {
  if (era === OLDE_ERA_ANCIENT) return 'Ancient'
  if (era === '1') return '1st century'
  return `${era}s`
}

/** Newest-first numeric key; Ancient sorts last. */
export function oldeEraSortValue(era: string): number {
  if (era === OLDE_ERA_ANCIENT) return Number.NEGATIVE_INFINITY
  const n = Number(era)
  return Number.isFinite(n) ? n : Number.NEGATIVE_INFINITY
}

/** "3 May 1926" — old-print date style, for profile stats and hovers. */
export function oldeDate(date: Date) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

/** Short, human relative time for post metas: "now", "3h", "1d", "2 weeks". */
export function oldeWhen(date: Date, now = new Date()) {
  const seconds = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000))
  if (seconds < 60) return 'now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d`
  const weeks = Math.floor(days / 7)
  if (days < 30) return weeks === 1 ? '1 week' : `${weeks} weeks`
  const months = Math.floor(days / 30)
  if (days < 365) return months === 1 ? '1 month' : `${months} months`
  const years = Math.floor(days / 365)
  return years === 1 ? '1 year' : `${years} years`
}

/**
 * Fold replies under their root when the root is in this list.
 * Groups keep the order the quotes arrived (newest activity first
 * when the list is desc); replies inside a group read oldest → newest.
 */
export function oldeThreadGroups<T extends { id: number; replyToId: number | null }>(
  quotes: T[],
): { root: T; replies: T[] }[] {
  const byId = new Map(quotes.map(quote => [quote.id, quote]))
  const rootOf = (quote: T) => {
    let current = quote
    const seen = new Set<number>([current.id])
    while (current.replyToId && byId.has(current.replyToId) && !seen.has(current.replyToId)) {
      seen.add(current.replyToId)
      current = byId.get(current.replyToId)!
    }
    return current
  }
  const groups: { root: T; replies: T[] }[] = []
  const groupByRoot = new Map<number, { root: T; replies: T[] }>()
  for (const quote of quotes) {
    const root = rootOf(quote)
    let group = groupByRoot.get(root.id)
    if (!group) {
      group = { root, replies: [] }
      groupByRoot.set(root.id, group)
      groups.push(group)
    }
    if (quote.id !== root.id) group.replies.push(quote)
  }
  for (const group of groups) group.replies.reverse()
  return groups
}
