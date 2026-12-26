/**
 * Deterministic Postcard builder — same verified-link assets as Player / Scroll,
 * but one 3:2 card that packs every URL into a single click (new tabs).
 */

import { POSTCARD_DESCRIPTION_MAX } from '@/lib/artifacts'
import type { ZineLinkAsset } from '@/lib/embeds'
import { postcardSignatureHtml, resolvePostcardSignature } from '@/lib/postcardSignature'
import {
  normalizePostcardTheme,
  pcInk,
  PC_BUTTON,
  PC_BUTTON_HOVER,
  PC_BUTTON_INK,
  PC_CARD,
  PC_CARD_BACK,
  PC_INK,
  PC_TITLE,
  postcardThemeVarsCss,
  type PostcardTheme,
} from '@/lib/postcardTheme'
import { POSTCARD_TITLE_TREATMENT_CSS } from '@/lib/postcardTitleStyle'
import { SAND_CARD_TILT_BANDS } from '@/lib/sandCardTilt'

export type TldSummaryItem = {
  label: string
  count: number
  /** Host used for the favicon (empty on a misc bucket). */
  domain: string
  /** Extra hosts when this row is a misc rollup. */
  domains: string[]
}

const HOST_ALIASES: Record<string, string> = {
  'youtu.be': 'youtube.com',
  'youtube.com': 'youtube.com',
  'm.youtube.com': 'youtube.com',
  'music.youtube.com': 'youtube.com',
  'open.spotify.com': 'spotify',
  'spotify.com': 'spotify',
  'twitter.com': 'x.com',
  'x.com': 'x.com',
  'mobile.twitter.com': 'x.com',
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escapeAttr(value: string) {
  return escapeHtml(value).replace(/'/g, '&#39;')
}

function hostnameOf(url: string, fallback = ''): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return fallback.replace(/^www\./, '').toLowerCase()
  }
}

/** Collapse provider aliases so the cover listing stays scannable. */
export function displayHostLabel(hostOrUrl: string): string {
  const raw = hostOrUrl.includes('://') ? hostnameOf(hostOrUrl) : hostOrUrl.replace(/^www\./, '').toLowerCase()
  if (!raw) return 'misc'
  if (HOST_ALIASES[raw]) return HOST_ALIASES[raw]
  if (raw.endsWith('.youtube.com')) return 'youtube.com'
  if (raw.endsWith('.spotify.com')) return 'spotify'
  if (raw.endsWith('.bandcamp.com')) return 'bandcamp.com'
  return raw
}

/**
 * Count hosts and keep the cover listing short: notable names first,
 * leftover one-offs rolled into `misc` when the set gets long.
 */
function faviconDomainFor(hostOrUrl: string): string {
  const host = hostOrUrl.includes('://') ? hostnameOf(hostOrUrl) : hostOrUrl.replace(/^www\./, '').toLowerCase()
  const label = displayHostLabel(host)
  if (label === 'spotify') return 'spotify.com'
  if (label === 'youtube.com') return 'youtube.com'
  if (label === 'x.com') return 'x.com'
  if (label === 'bandcamp.com') return 'bandcamp.com'
  return host || label
}

export function faviconSrc(domain: string, size = 32): string {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=${size}`
}

/** Unique favicon hosts in collection order. */
export function postcardFaviconHosts(
  urls: Array<string | { url?: string | null; host?: string | null }>,
): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const entry of urls) {
    const url = typeof entry === 'string' ? entry : (entry.url || '')
    const host = typeof entry === 'string' ? '' : (entry.host || '')
    const domain = faviconDomainFor(url || host)
    if (!domain || seen.has(domain)) continue
    seen.add(domain)
    out.push(domain)
  }
  return out
}

export function summarizePostcardTlds(
  urls: Array<string | { url?: string | null; host?: string | null }>,
  maxNamed = 3,
): TldSummaryItem[] {
  const groups = new Map<string, { count: number; domain: string; domains: string[] }>()
  for (const entry of urls) {
    const url = typeof entry === 'string' ? entry : (entry.url || '')
    const host = typeof entry === 'string' ? '' : (entry.host || '')
    const label = displayHostLabel(url || host)
    if (!label) continue
    const domain = faviconDomainFor(url || host)
    const current = groups.get(label)
    if (current) {
      current.count += 1
      if (domain && !current.domains.includes(domain)) current.domains.push(domain)
    } else {
      groups.set(label, { count: 1, domain, domains: domain ? [domain] : [] })
    }
  }
  const ranked = [...groups.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
  if (!ranked.length) return []
  const toItem = (label: string, group: { count: number; domain: string; domains: string[] }): TldSummaryItem => ({
    label,
    count: group.count,
    domain: group.domain,
    domains: group.domains,
  })
  // A short set stays fully named — no need for a misc bucket.
  if (ranked.length <= maxNamed + 1) {
    return ranked.map(([label, group]) => toItem(label, group))
  }
  const frequent = ranked.filter(([, group]) => group.count >= 2).slice(0, maxNamed)
  if (!frequent.length) {
    const named = ranked.slice(0, maxNamed)
    const rest = ranked.slice(maxNamed)
    const miscCount = rest.reduce((sum, [, group]) => sum + group.count, 0)
    const miscDomains = rest.flatMap(([, group]) => group.domains)
    return [
      ...named.map(([label, group]) => toItem(label, group)),
      { label: 'misc', count: miscCount, domain: '', domains: miscDomains },
    ]
  }
  const namedSet = new Set(frequent.map(([label]) => label))
  const rest = ranked.filter(([label]) => !namedSet.has(label))
  const miscCount = rest.reduce((sum, [, group]) => sum + group.count, 0)
  const miscDomains = rest.flatMap(([, group]) => group.domains)
  return [
    ...frequent.map(([label, group]) => toItem(label, group)),
    { label: 'misc', count: miscCount, domain: '', domains: miscDomains },
  ]
}

export function formatTldSummary(items: TldSummaryItem[]): string {
  return items.map(item => `${item.label} (${item.count})`).join('  ')
}

export function postcardHostCounts(
  urls: Array<string | { url?: string | null; host?: string | null }>,
): Array<{ domain: string; count: number }> {
  const counts = new Map<string, number>()
  const order: string[] = []
  for (const entry of urls) {
    const url = typeof entry === 'string' ? entry : (entry.url || '')
    const host = typeof entry === 'string' ? '' : (entry.host || '')
    const domain = faviconDomainFor(url || host)
    if (!domain) continue
    if (!counts.has(domain)) order.push(domain)
    counts.set(domain, (counts.get(domain) || 0) + 1)
  }
  return order.map(domain => ({ domain, count: counts.get(domain) || 1 }))
}

/** Favicon hosts for the Open button — most frequent first, up to four. */
export function postcardOpenFaviconDomains(
  urls: Array<string | { url?: string | null; host?: string | null }>,
  max = 4,
): string[] {
  return [...postcardHostCounts(urls)]
    .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain))
    .slice(0, max)
    .map(item => item.domain)
}

export function postcardOpenFaviconHtml(
  urls: Array<string | { url?: string | null; host?: string | null }>,
): string {
  const domains = postcardOpenFaviconDomains(urls)
  if (!domains.length) return ''
  return `<span class="postcard-open-favicons" aria-hidden="true">${domains.map(domain =>
    `<img class="postcard-open-favicon" src="${escapeAttr(faviconSrc(domain, 32))}" alt="" />`
  ).join('')}</span>`
}

export function postcardOpenButtonInner(
  urls: Array<string | { url?: string | null; host?: string | null }>,
  opens = '0',
): string {
  return `${postcardOpenFaviconHtml(urls)}<span class="postcard-open-label">${openPostcardLinksLabel(urls.length)}</span><span class="postcard-open-count" data-sand-state="opens">${opens}</span>`
}

export function postcardSendIcon() {
  return `<svg class="postcard-react-send" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" d="M21 3.4 3.6 10.6l7 2.9 2.9 7z"/></svg>`
}

/** Back-of-card right column: Links | Send tab pair, styled like the old heading. */
export function postcardShareTabsHtml() {
  return `<nav class="postcard-tabs" aria-label="Postcard panels"><button type="button" class="postcard-tab is-active" data-postcard-tab="links"># Links:</button><button type="button" class="postcard-tab" data-postcard-tab="send"># Send:</button></nav>`
}

/** Share panel: address-line inputs, no modal — it lives on the postcard back. */
export function postcardSendPanelHtml() {
  return `<div class="postcard-panel postcard-panel-send" hidden>
      <label class="postcard-send-label" for="postcard-send-to">To:</label>
      <input id="postcard-send-to" class="postcard-send-input" type="text" placeholder="friend@email.com, @handle" autocomplete="off" autocapitalize="off" spellcheck="false" />
      <label class="postcard-send-label" for="postcard-send-note">Note:</label>
      <textarea id="postcard-send-note" class="postcard-send-note" rows="3" placeholder="wish you were here"></textarea>
      <button type="button" class="postcard-send-go">Send postcard</button>
      <p class="postcard-send-hint">Emails open your mail app. @handles open an X post.</p>
    </div>`
}

function firstCoverImage(assets: ZineLinkAsset[], promptImage?: string | null): string {
  const fromPrompt = (promptImage || '').trim()
  if (fromPrompt) return fromPrompt
  return assets.find(asset => asset.image)?.image || ''
}

/** Current object-page cover — so a later link-only rebuild keeps a custom image. */
export function extractPostcardUrlsFromHtml(source: string): string[] {
  const match = (source || '').match(/<script[^>]+id=["']postcard-urls["'][^>]*>([\s\S]*?)<\/script>/i)
  if (!match?.[1]) return []
  try {
    const packed = JSON.parse(match[1])
    if (!Array.isArray(packed)) return []
    return packed.filter((url): url is string => (
      typeof url === 'string' && /^https?:\/\//i.test(url.trim())
    )).map(url => url.trim())
  } catch {
    return []
  }
}

export function extractPostcardCoverFromHtml(source: string): string {
  const match = (source || '').match(/<img[^>]*class="postcard-bg"[^>]*src="([^"]+)"/i)
    || (source || '').match(/<img[^>]*src="([^"]+)"[^>]*class="postcard-bg"/i)
  if (!match?.[1]) return ''
  return match[1].replace(/&amp;/g, '&')
}

/** Swap the flush cover on object HTML (`.postcard-bg`) or a card face (`.face` / `.cover`). */
export function replaceCoverImageInHtml(source: string, coverUrl: string): string {
  const next = (coverUrl || '').trim()
  if (!source || !next) return source || ''
  const safe = escapeAttr(next)
  const targeted = source
    .replace(
      /(<img\b[^>]*\bclass="[^"]*\b(?:postcard-bg|face|cover|card-img)\b[^"]*"[^>]*\bsrc=")([^"]*)(")/gi,
      `$1${safe}$3`,
    )
    .replace(
      /(<img\b[^>]*\bsrc=")([^"]*)("[^>]*\bclass="[^"]*\b(?:postcard-bg|face|cover|card-img)\b[^"]*")/gi,
      `$1${safe}$3`,
    )
  if (targeted !== source) return targeted
  return source.replace(
    /(<img\b(?![^>]*\b(?:postcard-avatar|postcard-favicon|favicon)\b)[^>]*\bsrc=")([^"]*)(")/i,
    `$1${safe}$3`,
  )
}

export function extractPostcardDescriptionFromHtml(source: string): string {
  const match = (source || '').match(/<p class="postcard-description">([\s\S]*?)<\/p>/i)
  if (!match?.[1]) return ''
  return match[1]
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

/** Enforce structured metadata after an AI revision without replacing its design work. */
export function replacePostcardVisibleTitle(source: string, title: string): string {
  const safe = escapeHtml(title.trim())
  if (!source || !safe) return source
  return source.replace(
    /(<h1\b[^>]*\bclass="[^"]*\bpostcard-title\b[^"]*"[^>]*>)[\s\S]*?(<\/h1>)/i,
    `$1${safe}$2`,
  )
}

export function clearLeakedPostcardInstructionDescription(source: string): string {
  const match = source.match(
    /(<p\b[^>]*\bclass="[^"]*\bpostcard-description\b[^"]*"[^>]*>)([\s\S]*?)(<\/p>)/i,
  )
  if (!match || !/\binstruction\s*:|\bken\s*burns\b|\bopen\s+all\s+\w*\s*links\b/i.test(match[2])) {
    return source
  }
  return source.replace(match[0], `${match[1]}${match[3]}`)
}

function linkTitleFor(url: string, assets: ZineLinkAsset[]): string {
  const match = assets.find(asset => asset.url === url)
  const title = (match?.title || '').replace(/\s+/g, ' ').trim()
  if (title) return title
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function displayPostcardUrl(url: string) {
  return url.replace(/^https?:\/\//i, '').replace(/^www\./i, '')
}

export function openPostcardLinksLabel(count: number) {
  return count === 1 ? 'Open 1 link' : `Open ${count} links`
}

/** Cover meta under the headline — "1 note, 5 links" when the back carries a note. */
export function postcardDetailLabel(linkCount: number, hasNote: boolean) {
  const links = linkCount === 1 ? '1 link' : `${linkCount} links`
  return hasNote ? `1 note, ${links}` : links
}

/**
 * Seeded scatter + die for one link sticker. Eight anchors sweep the whole
 * field above the Open pill (kept clear of it — top caps at 56%) so the pile
 * spreads across the column instead of clumping; jitter is gentle so
 * neighbors kiss rather than bury each other. Tilt, a size band, and a
 * die-cut shape make each sticker read hand-placed: sizes come from three
 * distinct bands (small/medium/large) so a pile never collapses into a
 * uniform grid, and tilt has a guaranteed minimum magnitude so nothing sits
 * awkwardly almost-straight. Deterministic per url+index so a card's pile
 * doesn't wander between renders, while three spotify links still land in
 * three different spots wearing three different cuts.
 */
function stickerPlacement(url: string, index: number) {
  const seed = `${url}#${index}`
  let hash = 2166136261
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  let state = hash >>> 0 || 0x9e3779b9
  const rand = () => {
    state ^= state << 13; state >>>= 0
    state ^= state >>> 17
    state ^= state << 5; state >>>= 0
    return state / 4294967296
  }
  const anchors: Array<[number, number]> = [
    [2, 2], [52, 4], [27, 19], [3, 36], [54, 34], [28, 52], [2, 56], [55, 54],
  ]
  const [baseLeft, baseTop] = anchors[index % anchors.length]
  const left = Math.min(60, Math.max(0, baseLeft + (rand() - 0.5) * 14))
  const top = Math.min(56, Math.max(0, baseTop + (rand() - 0.5) * 12))
  const size = [72, 82, 92][Math.floor(rand() * 3)] + Math.round((rand() - 0.5) * 6)
  const magnitude = 2 + rand() * 8.5
  const tilt = Math.round((rand() < 0.5 ? -magnitude : magnitude) * 10) / 10
  const roll = rand()
  const cut = roll < 0.4 ? 'is-perf' : roll < 0.75 ? 'is-round' : 'is-square'
  return {
    style: `left:${left.toFixed(1)}%;top:${top.toFixed(1)}%;--sticker-size:${size}px;transform:rotate(${tilt}deg);z-index:${index + 1}`,
    cut,
  }
}

/**
 * One packed link as a die-cut sticker — one per URL even when hosts repeat,
 * scattered/shaped by stickerPlacement. `is-cut` marks the current sticker
 * generation so the directory injector knows to rebuild anything older
 * (picture-tile grids, legacy text lists, first-gen dashed stickers).
 * The hidden peek span rides the li (never the anchor — the perforated
 * stamp's mask would bite chunks out of it) and slides out on hover as a
 * card-like extension: verified preview image when we have one, title, and
 * the raw url with protocol/www stripped.
 */
export function postcardLinkTileHtml(url: string, title: string, index = 0, image = '') {
  const domain = faviconDomainFor(url)
  const label = displayHostLabel(url)
  const { style, cut } = stickerPlacement(url, index)
  const art = domain
    ? `<img class="postcard-sticker-icon" src="${escapeAttr(faviconSrc(domain, 128))}" alt="" loading="lazy" />`
    : `<span class="postcard-sticker-icon is-blank">${escapeHtml((label || '?').slice(0, 1).toUpperCase())}</span>`
  const rawUrl = displayPostcardUrl(url)
  const cleanTitle = (title || '').replace(/\s+/g, ' ').trim()
  const peekTitle = cleanTitle && cleanTitle !== rawUrl && cleanTitle !== label
    ? `<strong class="postcard-sticker-peek-title">${escapeHtml(cleanTitle)}</strong>`
    : ''
  const peekImage = image
    ? `<img class="postcard-sticker-peek-img" src="${escapeAttr(image)}" alt="" loading="lazy" />`
    : ''
  const peek = `<span class="postcard-sticker-peek" aria-hidden="true">${peekImage}${peekTitle}<span class="postcard-sticker-peek-url">${escapeHtml(rawUrl)}</span></span>`
  return `<li style="${style}"><a class="postcard-link-stamp is-sticker is-cut ${cut}" href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer" title="${escapeAttr(title || label)}">${art}</a>${peek}</li>`
}

function linkListHtml(urls: string[], assets: ZineLinkAsset[]): string {
  if (!urls.length) return '<ul class="postcard-links postcard-links-stamps"></ul>'
  return `<ul class="postcard-links postcard-links-stamps">${urls.map((url, index) =>
    postcardLinkTileHtml(
      url,
      linkTitleFor(url, assets),
      index,
      assets.find(asset => asset.url === url)?.image || '',
    )).join('')}</ul>`
}

export function postcardStarIcon() {
  return `<svg class="postcard-react-star" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" d="M12 3.2l2.35 5.55 6.05.55-4.6 3.95 1.4 5.85L12 16.2l-5.2 2.9 1.4-5.85-4.6-3.95 6.05-.55z"/></svg>`
}

/** Heart with a lightning-bolt cutout — the site mark, same glyph as the grid Like. */
const HEART_BOLT_PATH = 'M12.52,0c-.88,0-1.69,.27-2.38,.72l-.76,2.33h1.86l-3.39,5.59,1.02-4.41h-1.69l.68-2.49c-.8-1.05-2.05-1.74-3.47-1.74C1.96,0,0,1.96,0,4.39c0,5.42,8.45,9.68,8.45,9.68,0,0,8.45-4.52,8.45-9.68,0-2.42-1.96-4.39-4.39-4.39Z'

export function postcardHeartIcon() {
  return `<svg class="postcard-react-heart" viewBox="0 0 16.91 14.07" width="24" height="20" aria-hidden="true"><path fill="currentColor" d="${HEART_BOLT_PATH}"/></svg>`
}

/**
 * Seeded postmark placement — each card wears its stamp somewhere different,
 * but only in the quiet zones: the corners/edges of the right (link-stamp)
 * column and the top-center seam. Never the card's middle, never over the
 * note text, the signature, or the Open button. Deterministic per seed so a
 * card's stamp doesn't wander between renders. Every slot sets all four
 * offsets (auto where unused) to fully override the stylesheet default.
 */
function postmarkPlacement(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  h = h >>> 0 || 1
  const rand = () => {
    h ^= h << 13; h >>>= 0
    h ^= h >>> 17
    h ^= h << 5; h >>>= 0
    return h / 4294967296
  }
  const px = (min: number, spread: number) => `${min + Math.round(rand() * spread)}px`
  const pct = (min: number, spread: number) => `${min + Math.round(rand() * spread)}%`
  const slots: Array<() => string> = [
    // Classic corner, over the link stamps' top-right.
    () => `top:${px(6, 12)};right:${px(8, 14)};bottom:auto;left:auto`,
    // Right edge, upper third — cancelling the stamp grid.
    () => `top:${pct(22, 12)};right:${px(6, 10)};bottom:auto;left:auto`,
    // Inside the stamp grid, right column (card middle stays clear).
    () => `top:${pct(18, 10)};right:${pct(22, 10)};bottom:auto;left:auto`,
    // Right edge, above the Open pill.
    () => `bottom:${pct(24, 10)};right:${px(6, 12)};top:auto;left:auto`,
    // Top-center seam between note and links.
    () => `top:${px(4, 10)};left:${pct(40, 8)};bottom:auto;right:auto`,
  ]
  const place = slots[Math.floor(rand() * slots.length)]()
  const angle = Math.round(-16 + rand() * 28)
  return `${place};transform:rotate(${angle}deg)`
}

/**
 * Circular-marquee postmark — just the maker's location and the card's date
 * as one slowly turning ring of type. No bounding circles, no interior mark,
 * no repeats: a single line of text spinning in place. Injected at render
 * (like the signature) so location edits reach every baked card. With a
 * `seed` (the artifact id) the stamp lands in a per-card spot; without one
 * it keeps the stylesheet's top-right default.
 */
export function postcardPostmarkHtml(location: string, dateLabel: string, seed = '') {
  const place = (location || '').trim() || 'The Internet'
  const line = escapeHtml(`${place} • ${dateLabel}`.toUpperCase())
  const style = seed ? ` style="${postmarkPlacement(seed)}"` : ''
  return `<div class="postcard-postmark"${style} aria-hidden="true"><svg viewBox="0 0 100 100"><defs><path id="postcard-postmark-arc" d="M50 50m-36 0a36 36 0 1 1 72 0a36 36 0 1 1-72 0"/></defs><g class="postcard-postmark-ring"><text><textPath href="#postcard-postmark-arc">${line}</textPath></text></g></svg></div>`
}

/** Upsert the postmark on stored postcard HTML — seeded spot on the back. */
export function applyPostcardPostmark(source: string, location: string, dateLabel: string, seed = '') {
  if (!source || !/\bpostcard-back\b/.test(source)) return source
  const html = postcardPostmarkHtml(location, dateLabel, seed)
  // Match the markup, not the class name — injected CSS mentions .postcard-postmark.
  if (/<div class="postcard-postmark"/i.test(source)) {
    return source.replace(/<div class="postcard-postmark"[\s\S]*?<\/svg><\/div>/i, () => html)
  }
  return source.replace(
    /(<article\b[^>]*\bclass="[^"]*\bpostcard-back\b[^"]*"[^>]*>)/i,
    match => `${match}${html}`,
  )
}

function initialFromHandle(handle?: string | null) {
  const ch = (handle || '').replace(/^@/, '').trim().charAt(0)
  return (ch || '?').toUpperCase()
}

/** CARD.md / chat asks for a slow pan-and-zoom on the cover photo. */
export function wantsPostcardKenBurns(text: string) {
  return /\bken\s*burns\b|\bpan(?:ning)?\s+and\s+zoom|\bslow\s+(?:pan|zoom|drift)\b|\banimat(?:e|ion|ed)\b/i.test(text || '')
}

/** Resolve plain-language CARD.md timing into one animation leg. */
export function postcardKenBurnsSeconds(text: string, fallback = 14) {
  const value = text || ''
  const explicit = value.match(/\b(\d+(?:\.\d+)?)\s*-?\s*(?:seconds?|secs?|s)\b/i)
  if (explicit) return Math.max(3, Math.min(60, Number(explicit[1])))
  if (/\b(?:twice|2x)\s+as\s+fast\b|\bdouble\s+(?:the\s+)?speed\b/i.test(value)) return 7
  if (/\b(?:half\s+speed|twice\s+as\s+slow)\b/i.test(value)) return 28
  if (/\bvery\s+fast\b|\brapid(?:ly)?\b/i.test(value)) return 3
  if (/\bfast\b|\bfaster\b|\bquick(?:ly|er)?\b/i.test(value)) return 5
  if (/\bslower\b/i.test(value)) return 24
  return Math.max(3, Math.min(60, fallback))
}

const KEN_BURNS_CSS = `
  @keyframes postcard-ken-burns {
    0% { transform: scale(1.05) translate(0, 0); }
    100% { transform: scale(1.22) translate(-5%, -3.5%); }
  }
`

export const POSTCARD_OUTLINE_HEX = '#f6f1e8'
export const POSTCARD_OUTLINE_OPACITY = 0.42

export function postcardOutlineBorder() {
  return '1px solid color-mix(in srgb, var(--postcard-outline-hex) calc(var(--postcard-outline-opacity) * 100%), transparent)'
}

function postcardShapeVars() {
  return `--postcard-outline-hex: ${POSTCARD_OUTLINE_HEX}; --postcard-outline-opacity: ${POSTCARD_OUTLINE_OPACITY};`
}

/** True 3D flip: the rig half-turns per click, accumulating in one direction. */
export const POSTCARD_STACK_CSS = `
  .postcard-stack {
    position: relative;
    width: 100%;
    max-width: 600px;
    aspect-ratio: 3 / 2;
    perspective: 1200px;
    perspective-origin: 50% 48%;
    --postcard-tilt: -2.2deg;
    transform: rotate(var(--postcard-tilt)) translateY(0) scale(1);
    transform-origin: 50% 50%;
    transform-style: preserve-3d;
    transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  /* Hover is sensed on the stationary .postcard-page slot, NOT the moving
     stack: hit-testing follows transforms, so a stack-based :hover whose
     transform lifts/straightens the card can slide the card out from under
     a stationary cursor at edge pixels, un-hover, drop back, re-hover —
     an infinite vibration loop. The page's bounds never move. */
  .postcard-page:hover .postcard-stack:not(.is-turning) {
    transform: rotate(0deg) translateY(-10px) scale(1);
  }
  .postcard-page:active .postcard-stack:not(.is-turning) {
    transform: rotate(0deg) translateY(-4px) scale(0.985);
  }
  .postcard-stack.is-turning {
    transform: rotate(0deg) translateY(-12px) scale(1.02);
    transition: transform 340ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .postcard-rig {
    position: relative;
    width: 100%;
    height: 100%;
    transform-style: preserve-3d;
    transform: rotateY(0deg);
    transition: transform 760ms cubic-bezier(0.6, 0.04, 0.14, 1);
  }
  .postcard-stack.is-flipped .postcard-rig {
    transform: rotateY(180deg);
  }
  .postcard-rig > .postcard-stage,
  .postcard-rig > .postcard-back {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    /* Squircle silhouette: fat continuous-curvature corners (scales with
       the render size). corner-shape ships in Chromium — box-shadow and
       clipping follow it; other engines keep the fat round corners. */
    border-radius: min(36px, 6vw);
    corner-shape: squircle;
    transform-origin: 50% 50%;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    box-shadow:
      0 2px 4px rgba(0, 0, 0, 0.28),
      0 14px 28px rgba(0, 0, 0, 0.32),
      0 36px 72px rgba(0, 0, 0, 0.26);
  }
  .postcard-rig > .postcard-stage {
    transform: rotateY(0deg);
    z-index: 2;
  }
  .postcard-rig > .postcard-back {
    transform: rotateY(180deg);
    z-index: 1;
    background: ${PC_CARD_BACK};
    overflow: visible;
  }
  .postcard-stack .postcard {
    box-shadow: none;
  }
  .postcard-stack:not(.is-flipped) .postcard-stage {
    pointer-events: auto;
  }
  .postcard-stack:not(.is-flipped) .postcard-back,
  .postcard-stack:not(.is-flipped) .postcard-back * {
    pointer-events: none !important;
  }
  .postcard-stack.is-flipped .postcard-back {
    pointer-events: auto;
  }
  .postcard-stack.is-flipped .postcard-stage,
  .postcard-stack.is-flipped .postcard-stage * {
    pointer-events: none !important;
  }
  .postcard-stack {
    cursor: pointer;
  }
  .postcard-stack .postcard {
    height: 100%;
    aspect-ratio: auto;
  }
  .postcard-flip {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  @media (prefers-reduced-motion: reduce) {
    .postcard-stack,
    .postcard-rig {
      transition: none;
    }
    .postcard-page:hover .postcard-stack:not(.is-turning),
    .postcard-page:active .postcard-stack:not(.is-turning) {
      transform: rotate(var(--postcard-tilt)) translateY(0) scale(1);
    }
  }
`

/** Tabs + send form on the back's right column. Shared by fresh renders and
    the directory injector so legacy cards pick it up at render. */
export const POSTCARD_SHARE_CSS = `
  .postcard-tabs {
    display: flex;
    align-items: baseline;
    gap: 16px;
    flex: none;
    margin: 0 0 12px;
  }
  .postcard-tab {
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    font-family: inherit;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.01em;
    line-height: 1.2;
    color: ${pcInk(50)};
    cursor: pointer;
  }
  .postcard-tab:hover {
    color: ${pcInk(78)};
  }
  .postcard-tab.is-active {
    color: ${pcInk(92)};
  }
  .postcard-tab:focus-visible {
    outline: 2px solid ${pcInk(72)};
    outline-offset: 3px;
  }
  .postcard-panel {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
  }
  .postcard-panel[hidden] {
    display: none;
  }
  .postcard-send-label {
    flex: none;
    margin: 0 0 4px;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: ${pcInk(60)};
  }
  .postcard-send-label + .postcard-send-label,
  .postcard-send-note + .postcard-send-label {
    margin-top: 14px;
  }
  .postcard-send-input,
  .postcard-send-note {
    flex: none;
    width: 100%;
    box-sizing: border-box;
    margin: 0;
    padding: 6px 2px;
    border: 0;
    border-bottom: 1px dashed ${pcInk(40)};
    border-radius: 0;
    background: transparent;
    color: ${pcInk(92)};
    font-family: inherit;
    font-size: 14px;
    font-weight: 500;
    letter-spacing: -0.01em;
    line-height: 1.35;
  }
  .postcard-send-note {
    resize: none;
  }
  .postcard-send-input::placeholder,
  .postcard-send-note::placeholder {
    color: ${pcInk(40)};
  }
  .postcard-send-input:focus,
  .postcard-send-note:focus {
    outline: none;
    border-bottom-color: ${pcInk(85)};
  }
  .postcard-send-note + .postcard-send-go {
    margin-top: auto;
  }
  .postcard-send-go {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    flex: none;
    margin-top: 16px;
    min-height: 44px;
    padding: 8px 14px;
    border: 0;
    border-radius: 999px;
    background: ${PC_BUTTON};
    color: ${PC_BUTTON_INK};
    font: 700 20px/1 "PP Neue Montreal", "Helvetica Neue", Helvetica, Arial, sans-serif;
    letter-spacing: -0.03em;
    cursor: pointer;
  }
  .postcard-send-go:hover {
    background: ${PC_BUTTON_HOVER};
  }
  .postcard-send-go:focus-visible {
    outline: 2px solid ${pcInk(72)};
    outline-offset: 3px;
  }
  .postcard-send-hint {
    flex: none;
    margin: 10px 0 0;
    font-size: 12px;
    font-weight: 500;
    letter-spacing: -0.01em;
    line-height: 1.3;
    color: ${pcInk(50)};
  }
  .postcard-react-send {
    display: block;
    width: 24px;
    height: 24px;
  }
  .postcard-react-heart {
    display: block;
    width: 24px;
    height: 20px;
  }
  /* Sticker field: one die-cut sticker per packed link, scattered by inline
     left/top/size/rotate/z-index per li. Stickers are solid black vinyl
     (faintly tinted toward the card color) in three seeded cuts — circle,
     rounded square, perforated postage stamp — so the pile reads as real
     stickers slapped on the card. The silhouette shadow rides drop-shadow
     on the li so masked shapes (the perforated stamp) cast true outlines.
     Every property here restates what older baked stylesheets set (those
     rules share these selectors and sit earlier in the cascade), and the
     anchor rule is prefixed with the list class because text-list-era cards
     bake ".postcard-links a" — one specificity step above a lone class —
     whose display:block would otherwise beat the grid centering. Same story
     for overflow: the old list rule scrolls, the sticker field must not. */
  .postcard-links-stamps {
    position: relative;
    display: block;
    flex: 1 1 auto;
    min-height: 96px;
    margin: 10px 0 0;
    padding: 0;
    list-style: none;
    overflow: visible;
  }
  .postcard-links-stamps li {
    position: absolute;
    margin: 0;
    width: var(--sticker-size, 86px);
    filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.32)) drop-shadow(0 6px 10px rgba(0, 0, 0, 0.22));
    transition: filter 180ms ease;
  }
  .postcard-links-stamps li + li {
    margin-top: 0;
  }
  /* Beats the inline seeded z-index so the hovered sticker surfaces. */
  .postcard-links-stamps li:hover {
    z-index: 40 !important;
    filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.32)) drop-shadow(0 12px 20px rgba(0, 0, 0, 0.28));
  }
  .postcard-links-stamps .postcard-link-stamp {
    position: relative;
    display: grid;
    place-items: center;
    box-sizing: border-box;
    width: var(--sticker-size, 86px);
    height: var(--sticker-size, 86px);
    padding: 0;
    border: 0;
    border-radius: 10px;
    /* Matte: one flat coat of black vinyl, no sheen, no highlight. */
    background: color-mix(in srgb, #0f0d0b 86%, ${PC_CARD});
    box-shadow: none;
    color: rgba(246, 241, 232, 0.82);
    text-decoration: none;
    transition: transform 160ms ease;
  }
  /* Printed hairline just inside the die-cut edge — the tint script flips
     the ring dark via --sticker-ring when a sampled stock runs light. */
  .postcard-link-stamp::after {
    content: "";
    position: absolute;
    inset: 5px;
    border: 1px solid var(--sticker-ring, rgba(246, 241, 232, 0.26));
    border-radius: inherit;
    pointer-events: none;
  }
  .postcard-link-stamp.is-round {
    border-radius: 50%;
  }
  .postcard-link-stamp.is-square {
    border-radius: 18%;
  }
  /* Postage stamp: semicircular perforations bitten out of every edge via a
     hole-grid mask unioned with a solid center, scaled to the sticker size. */
  .postcard-link-stamp.is-perf {
    --perf: calc(var(--sticker-size, 86px) / 20);
    border-radius: 0;
    -webkit-mask:
      radial-gradient(var(--perf), transparent 98%, #000)
        calc(var(--perf) * -1.5) calc(var(--perf) * -1.5) / calc(var(--perf) * 3) calc(var(--perf) * 3) round,
      linear-gradient(#000 0 0) 50% 50% / calc(100% - var(--perf) * 3) calc(100% - var(--perf) * 3) no-repeat;
    mask:
      radial-gradient(var(--perf), transparent 98%, #000)
        calc(var(--perf) * -1.5) calc(var(--perf) * -1.5) / calc(var(--perf) * 3) calc(var(--perf) * 3) round,
      linear-gradient(#000 0 0) 50% 50% / calc(100% - var(--perf) * 3) calc(100% - var(--perf) * 3) no-repeat;
  }
  .postcard-link-stamp.is-perf::after {
    inset: calc(var(--perf) * 2.1);
    border-radius: 0;
  }
  /* Old baked cards rotate the anchor by list parity — the tilt now rides the
     li, so the same selectors (later in the cascade) keep the anchor square. */
  .postcard-links-stamps li:nth-child(odd) .postcard-link-stamp,
  .postcard-links-stamps li:nth-child(even) .postcard-link-stamp {
    transform: none;
  }
  .postcard-links-stamps li:hover .postcard-link-stamp {
    transform: translateY(-4px) scale(1.04);
  }
  .postcard-sticker-icon {
    display: block;
    width: calc(var(--sticker-size, 86px) * 0.52);
    height: calc(var(--sticker-size, 86px) * 0.52);
    border-radius: 8px;
    object-fit: contain;
    filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.5));
  }
  .postcard-sticker-icon.is-blank {
    display: grid;
    place-items: center;
    background: transparent;
    border-radius: 0;
    color: rgba(246, 241, 232, 0.72);
    font: 700 calc(var(--sticker-size, 86px) * 0.3)/1 Inconsolata, "Geist Mono", ui-monospace, monospace;
    filter: none;
  }
  /* Hover peek: a card-like extension sliding out from under the sticker —
     preview image (when the link verified with one), title, raw url. Rides
     the li so the stamp mask can't clip it; the li's drop-shadow filter
     gives it the same silhouette shadow as the sticker itself. */
  .postcard-sticker-peek {
    position: absolute;
    top: calc(100% - 6px);
    left: 50%;
    z-index: 5;
    display: block;
    box-sizing: border-box;
    width: 176px;
    padding: 9px 10px 8px;
    border: 1px solid rgba(246, 241, 232, 0.22);
    border-radius: 10px;
    background: color-mix(in srgb, #0f0d0b 86%, ${PC_CARD});
    transform: translate(-50%, -4px);
    opacity: 0;
    pointer-events: none;
    transition: opacity 150ms ease, transform 150ms ease;
  }
  .postcard-links-stamps li:hover .postcard-sticker-peek {
    opacity: 1;
    transform: translate(-50%, 0);
  }
  .postcard-sticker-peek-img {
    display: block;
    width: 100%;
    height: 96px;
    margin: 0 0 8px;
    border-radius: 6px;
    object-fit: cover;
  }
  .postcard-sticker-peek-title {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
    font-size: 12px;
    font-weight: 650;
    letter-spacing: -0.01em;
    line-height: 1.3;
    color: rgba(246, 241, 232, 0.92);
  }
  .postcard-sticker-peek-title + .postcard-sticker-peek-url {
    margin-top: 3px;
  }
  .postcard-sticker-peek-url {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
    font-family: Inconsolata, "Geist Mono", ui-monospace, monospace;
    font-size: 10.5px;
    font-weight: 500;
    line-height: 1.35;
    color: rgba(246, 241, 232, 0.55);
    word-break: break-all;
  }
  .postcard-postmark {
    position: absolute;
    top: 10px;
    right: 12px;
    z-index: 3;
    width: 94px;
    height: 94px;
    color: ${pcInk(55)};
    transform: rotate(-8deg);
    pointer-events: none;
  }
  .postcard-postmark svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .postcard-postmark text {
    font-family: Inconsolata, "Geist Mono", ui-monospace, monospace;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.08em;
    fill: currentColor;
  }
  .postcard-postmark-ring {
    transform-box: view-box;
    transform-origin: center;
    animation: postcard-postmark-turn 40s linear infinite;
  }
  @keyframes postcard-postmark-turn {
    to { transform: rotate(360deg); }
  }
  @media (prefers-reduced-motion: reduce) {
    .postcard-postmark-ring {
      animation: none;
    }
  }
`

/** Flip-only — safe on older postcard HTML that already opens links / tilts. */
export const POSTCARD_STACK_SCRIPT = `<script id="postcard-stack-script">
(function () {
  // Tint each sticker with its favicon's primary color. Sampling goes
  // through the same-origin /api/favicon proxy (google's CDN sends no CORS
  // headers, so a direct crossOrigin load fails in this sandboxed doc);
  // any failure or colorless icon just leaves the sticker matte black.
  document.querySelectorAll('.postcard-links-stamps li').forEach(function (li) {
    var icon = li.querySelector('img.postcard-sticker-icon');
    if (!icon) return;
    var seen = (icon.getAttribute('src') || '').match(/[?&]domain=([^&]+)/);
    if (!seen) return;
    var probe = new Image();
    probe.crossOrigin = 'anonymous';
    probe.onload = function () {
      try {
        var size = 12;
        var canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(probe, 0, 0, size, size);
        var data = ctx.getImageData(0, 0, size, size).data;
        var buckets = {};
        for (var i = 0; i < data.length; i += 4) {
          var r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
          if (a < 140) continue;
          var hi = Math.max(r, g, b), lo = Math.min(r, g, b);
          // Near-white pixels are icon backing, not brand.
          if (lo > 236) continue;
          var key = (r >> 5) + ',' + (g >> 5) + ',' + (b >> 5);
          var bucket = buckets[key] || (buckets[key] = { n: 0, r: 0, g: 0, b: 0, score: 0 });
          bucket.n += 1;
          bucket.r += r; bucket.g += g; bucket.b += b;
          // Saturated pixels outrank grays so the brand color wins.
          bucket.score += 1 + ((hi - lo) / 255) * 2.2;
        }
        var best = null;
        for (var k in buckets) if (!best || buckets[k].score > best.score) best = buckets[k];
        if (!best || best.n < 8) return;
        var R = Math.round(best.r / best.n), G = Math.round(best.g / best.n), B = Math.round(best.b / best.n);
        li.querySelector('.postcard-link-stamp').style.background = 'rgb(' + R + ',' + G + ',' + B + ')';
        var lum = 0.2126 * R + 0.7152 * G + 0.0722 * B;
        li.style.setProperty('--sticker-ring', lum > 150 ? 'rgba(12,10,8,0.34)' : 'rgba(246,241,232,0.3)');
      } catch (err) {}
    };
    probe.src = '/api/favicon?domain=' + seen[1] + '&sz=128';
  });
  var stack = document.querySelector('.postcard-stack');
  var card = document.querySelector('.postcard');
  var stage = document.querySelector('.postcard-stage');
  var back = document.querySelector('.postcard-back');
  var rig = document.querySelector('.postcard-rig');
  var flipBtn = document.querySelector('.postcard-flip');
  if (!stack || !card || !back) return;
  if (!stage) stage = card.parentElement;
  if (!rig && stage) rig = stage.parentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var tiltBands = ${JSON.stringify(SAND_CARD_TILT_BANDS)};
  var tiltBand = tiltBands[Math.floor(Math.random() * tiltBands.length)] || 4.2;
  var tilt = (tiltBand + (Math.random() - 0.5) * 0.7) * (Math.random() < 0.5 ? -1 : 1);
  // Hosts can calm the scatter via the render URL (?tilt=soft) — the
  // vertical stack feed wants a gentler pose than the full band.
  if (/[?&]tilt=soft(?:&|$)/.test(window.location.search)) tilt *= 0.35;
  stack.style.setProperty('--postcard-tilt', tilt.toFixed(2) + 'deg');
  var spin = 0;
  var settleTimer = 0;
  function showingBack() {
    return stack.classList.contains('is-flipped');
  }
  function setFace(flipped) {
    stack.classList.toggle('is-flipped', flipped);
    if (flipped) back.removeAttribute('aria-hidden');
    else back.setAttribute('aria-hidden', 'true');
    if (flipBtn) {
      flipBtn.setAttribute('aria-pressed', flipped ? 'true' : 'false');
      flipBtn.setAttribute('aria-label', flipped ? 'Show postcard front' : 'Show postcard back');
    }
  }
  function restCard() {
    card.classList.remove('is-lit');
    card.style.removeProperty('--lx');
    card.style.removeProperty('--ly');
    card.style.transform = '';
  }
  function flip() {
    var next = !showingBack();
    restCard();
    if (reduce) {
      setFace(next);
      return;
    }
    // Toy spin: every click adds a half turn in the same direction, even
    // mid-flight — the transition retargets so rapid clicks chain into one
    // continuous spin that settles when the clicking stops.
    spin += 180;
    if (rig) rig.style.transform = 'rotateY(' + spin + 'deg)';
    stack.classList.add('is-turning');
    setFace(next);
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(function () {
      stack.classList.remove('is-turning');
    }, 800);
  }
  if (flipBtn) {
    flipBtn.addEventListener('click', function (event) {
      event.preventDefault();
      flip();
    });
  }
  // Listen on the stack — the stationary 3:2 slot — not the rotating faces,
  // so the hit area stays the full card slot even while the card is edge-on
  // mid-spin.
  function onStackClick(event) {
    if (event.target.closest && event.target.closest('a, .postcard-open, .postcard-flip, .postcard-react, .postcard-tabs, .postcard-panel-send')) return;
    event.preventDefault();
    flip();
  }
  stack.addEventListener('click', onStackClick);
  // Host pages can turn the card remotely (the vertical stack relays
  // left/right arrow keys pressed on the parent page as this message).
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (data && data.type === 'sand:postcard-flip') flip();
  });
  // Arrow keys landing INSIDE this sandboxed document (the iframe holds
  // focus after any click on the card): left/right flip natively here,
  // up/down are forwarded so a hosting stack can cycle its cards.
  document.addEventListener('keydown', function (event) {
    var key = event.key;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      event.preventDefault();
      flip();
      return;
    }
    if (key !== 'ArrowUp' && key !== 'ArrowDown') return;
    if (window.parent && window.parent !== window) {
      event.preventDefault();
      window.parent.postMessage({ type: 'sand:postcard-key', key: key }, '*');
    }
  });
  // Forward horizontal touch swipes to the host page — the front-page
  // carousel listens and shifts. Taps keep flipping natively, and a real
  // swipe never also flips: movement past the threshold suppresses the
  // browser's synthetic click. Harmless anywhere else (no listener).
  var touchX = 0, touchY = 0, touchLive = false;
  document.addEventListener('touchstart', function (event) {
    touchLive = event.touches.length === 1;
    if (!touchLive) return;
    touchX = event.touches[0].clientX;
    touchY = event.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', function (event) {
    if (!touchLive) return;
    touchLive = false;
    var dx = event.changedTouches[0].clientX - touchX;
    var dy = event.changedTouches[0].clientY - touchY;
    var ax = Math.abs(dx), ay = Math.abs(dy);
    // Dominant axis wins; each host carousel only heeds its own pair
    // (home: left/right, /stack: up/down), so the other pair is inert.
    var direction = '';
    if (ax >= 44 && ax >= ay * 1.5) direction = dx < 0 ? 'left' : 'right';
    else if (ay >= 44 && ay >= ax * 1.5) direction = dy < 0 ? 'up' : 'down';
    if (!direction) return;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'sand:postcard-swipe', direction: direction }, '*');
    }
  }, { passive: true });
  // Wheel too: the card document scrolls nothing, so hovering it would eat
  // scrollwheel gestures — forward them for the vertical stack to consume
  // (it replays leftovers as page scroll). Harmless elsewhere (no listener).
  document.addEventListener('wheel', function (event) {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'sand:postcard-wheel', delta: event.deltaY }, '*');
    }
  }, { passive: true });
  // One-time tease: a gentle sway on load reveals the card's thickness and
  // the back peeking past the edge, so flippability is obvious without words.
  if (!reduce && rig) {
    window.setTimeout(function () {
      if (spin !== 0 || showingBack()) return;
      rig.style.transform = 'rotateY(14deg)';
      window.setTimeout(function () {
        if (spin === 0) rig.style.transform = 'rotateY(0deg)';
      }, 620);
    }, 900);
  }
  card.addEventListener('keydown', function (event) {
    if (event.target !== card) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    flip();
  });
  card.addEventListener('pointermove', function (event) {
    if (showingBack() || stack.classList.contains('is-turning')) event.stopImmediatePropagation();
  }, true);
  card.addEventListener('pointerdown', function (event) {
    if (showingBack() || stack.classList.contains('is-turning')) event.stopImmediatePropagation();
  }, true);
})();
</script>`

/** Links | Send tab switching plus the send action (mailto / X intent — no backend). */
export const POSTCARD_SHARE_SCRIPT = `<script id="postcard-share-script">
(function () {
  var tabs = document.querySelectorAll('.postcard-tab');
  var linksPanel = document.querySelector('.postcard-panel-links');
  var sendPanel = document.querySelector('.postcard-panel-send');
  if (!tabs.length || !linksPanel || !sendPanel) return;
  function show(name) {
    Array.prototype.forEach.call(tabs, function (tab) {
      tab.classList.toggle('is-active', tab.getAttribute('data-postcard-tab') === name);
    });
    linksPanel.hidden = name !== 'links';
    sendPanel.hidden = name !== 'send';
  }
  Array.prototype.forEach.call(tabs, function (tab) {
    tab.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      show(tab.getAttribute('data-postcard-tab'));
    });
  });
  var stack = document.querySelector('.postcard-stack');
  var input = document.querySelector('.postcard-send-input');
  var note = document.querySelector('.postcard-send-note');
  Array.prototype.forEach.call(document.querySelectorAll('[data-postcard-send]'), function (btn) {
    btn.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      show('send');
      // Trigger placed on the front? Turn the card over first.
      if (stack && !stack.classList.contains('is-flipped')) {
        var flip = document.querySelector('.postcard-flip');
        if (flip) flip.click();
      }
      if (input) input.focus();
    });
  });
  function sendNow() {
    var raw = (input && input.value || '').split(/[,\\s]+/).filter(Boolean);
    if (!raw.length) {
      if (input) input.focus();
      return;
    }
    var handles = [];
    var emails = [];
    raw.forEach(function (part) {
      if (part.charAt(0) === '@') handles.push(part);
      else if (part.indexOf('@') > 0) emails.push(part);
    });
    // The document renders inside an iframe on the object page, so the
    // shareable URL is the parent page, exposed to us as the referrer.
    var url = document.referrer || location.href;
    var message = (note && note.value ? note.value + '\\n\\n' : '') + url;
    if (handles.length) {
      window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(handles.join(' ') + ' ' + message), '_blank', 'noopener,noreferrer');
    }
    if (emails.length) {
      window.open('mailto:' + emails.join(',') + '?subject=' + encodeURIComponent(document.title || 'A postcard') + '&body=' + encodeURIComponent(message));
    }
    // Anonymous send tally — same shared counter the Open button uses for
    // "opens". No cookies, no identity; the host rate-limits by IP.
    if ((handles.length || emails.length) && window.sand && window.sand.state && typeof window.sand.state.increment === 'function') {
      try { window.sand.state.increment('sends'); } catch (e) {}
    }
  }
  var go = document.querySelector('.postcard-send-go');
  if (go) {
    go.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      sendNow();
    });
  }
  if (input) {
    input.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      sendNow();
    });
  }
})();
</script>`

/**
 * Live color preview — the editor pushes the theme's CSS custom properties
 * through the sand-link-bridge postMessage channel while the maker drags a
 * picker, so static values restyle in place without a Test rebuild.
 */
export const POSTCARD_THEME_SCRIPT = `<script id="postcard-theme-script">
(function () {
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sand-link-bridge' || data.type !== 'sand:postcard-theme') return;
    var vars = data.vars && typeof data.vars === 'object' ? data.vars : {};
    for (var name in vars) {
      if (!/^--pc-[a-z-]+$/.test(name)) continue;
      var value = String(vars[name] || '');
      // Hex colors and color-mix()/var() derivations only — no url() etc.
      if (value && !/^[#a-z0-9(),.%\\-\\s]*$/i.test(value)) continue;
      if (value) document.documentElement.style.setProperty(name, value);
      else document.documentElement.style.removeProperty(name);
    }
  });
})();
</script>`

function postcardBackgroundCss(kenBurns: boolean, kenBurnsSeconds?: number) {
  return `
  .postcard-bg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transform-origin: 50% 50%;
  }
  ${kenBurns ? `.postcard-bg.is-ken-burns {
    width: 124%;
    height: 124%;
    inset: -12%;
    animation: postcard-ken-burns ${postcardKenBurnsSeconds('', kenBurnsSeconds)}s ease-in-out infinite alternate;
    will-change: transform;
  }` : ''}
  .postcard-sheen {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(
        140% 90% at var(--lx, 28%) var(--ly, 16%),
        rgba(255, 255, 255, 0.42) 0%,
        rgba(255, 255, 255, 0.1) 26%,
        rgba(255, 255, 255, 0) 54%
      ),
      linear-gradient(
        125deg,
        rgba(255, 255, 255, 0.16) 0%,
        rgba(255, 255, 255, 0) 36%,
        rgba(0, 0, 0, 0.12) 100%
      );
    mix-blend-mode: soft-light;
    pointer-events: none;
  }`
}

export function buildPostcardHtml(input: {
  title: string
  urls: string[]
  assets?: ZineLinkAsset[]
  coverImageUrl?: string | null
  avatarUrl?: string | null
  handle?: string | null
  backgroundColor?: string | null
  description?: string | null
  signature?: string | null
  signatureLocked?: boolean
  profileName?: string | null
  kenBurns?: boolean
  kenBurnsSeconds?: number
  theme?: Partial<PostcardTheme> | null
}): string {
  const title = (input.title || 'Untitled').trim() || 'Untitled'
  const urls = [...new Set(input.urls.map(url => url.trim()).filter(url => /^https?:\/\//i.test(url)))]
  const assets = input.assets || []
  const cover = firstCoverImage(assets, input.coverImageUrl)
  const bg = (input.backgroundColor || '').trim() || '#1a1612'
  const theme = normalizePostcardTheme(input.theme)
  const avatar = (input.avatarUrl || '').trim()
  const initial = escapeHtml(initialFromHandle(input.handle))
  const safeTitle = escapeHtml(title)
  const description = (input.description || '').trim().slice(0, POSTCARD_DESCRIPTION_MAX)
  const signature = resolvePostcardSignature(input.signature, input.profileName || input.handle || '')
  const signatureLocked = Boolean(input.signatureLocked)
  const urlJson = JSON.stringify(urls)
  const kenBurns = Boolean(input.kenBurns)
  const coverHtml = cover
    ? `<img class="postcard-bg${kenBurns ? ' is-ken-burns' : ''}" src="${escapeAttr(cover)}" alt="" />`
    : ''
  const avatarHtml = avatar
    ? `<img class="postcard-avatar" src="${escapeAttr(avatar)}" alt="" />`
    : `<span class="postcard-avatar is-fallback" aria-hidden="true">${initial}</span>`

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${safeTitle}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inconsolata:wght@400;500&display=swap" />
<style>
  @font-face {
    font-family: "PP Neue Montreal";
    src: url("/PPNeueMontreal-Medium.otf") format("opentype");
    font-weight: 500;
    font-style: normal;
    font-display: swap;
  }
  :root {
    ${postcardThemeVarsCss(theme, escapeAttr(bg))}
  }
  html, body {
    margin: 0;
    width: 100%;
    height: 100%;
    min-height: 100%;
    overflow: hidden;
    background: transparent;
  }
  body {
    display: flex;
    justify-content: center;
    align-items: center;
    font-family: "PP Neue Montreal", "Helvetica Neue", Helvetica, Arial, sans-serif;
  }
  .postcard-page {
    ${postcardShapeVars()}
    width: min(600px, calc(100% - 48px));
    max-width: 600px;
    margin-top: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
  }
  ${POSTCARD_STACK_CSS}
  ${POSTCARD_SHARE_CSS}
  .postcard {
    --lx: 28%;
    --ly: 16%;
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 3 / 2;
    margin: 0;
    padding: 0;
    border-radius: min(36px, 6vw);
    corner-shape: squircle;
    background: ${PC_CARD};
    color: ${PC_INK};
    cursor: pointer;
    overflow: hidden;
    box-sizing: border-box;
    border: 0;
    text-align: left;
    transform: none;
    transform-style: preserve-3d;
    transition: box-shadow 220ms ease;
    box-shadow:
      0 2px 4px rgba(0, 0, 0, 0.28),
      0 14px 28px rgba(0, 0, 0, 0.32),
      0 36px 72px rgba(0, 0, 0, 0.26);
    -webkit-tap-highlight-color: transparent;
  }
  .postcard.is-lit {
    transition: box-shadow 160ms ease;
  }
  .postcard:focus-visible {
    outline: 2px solid ${pcInk(72)};
    outline-offset: 6px;
  }
  ${kenBurns ? KEN_BURNS_CSS : ''}
  ${postcardBackgroundCss(kenBurns, input.kenBurnsSeconds)}
  ${POSTCARD_TITLE_TREATMENT_CSS}
  .postcard-avatar {
    display: block;
    width: 44px;
    height: 44px;
    flex: none;
    border-radius: 50%;
    object-fit: cover;
    box-shadow: 0 0 0 1.5px ${pcInk(88)};
  }
  .postcard-avatar.is-fallback {
    display: grid;
    place-items: center;
    background: ${pcInk(16)};
    color: ${PC_INK};
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .postcard-copy {
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
  .postcard-title {
    margin: 0;
    font-size: clamp(32px, 9.6vw, 58px);
    font-weight: 700;
    letter-spacing: -0.045em;
    line-height: 0.94;
    color: ${PC_TITLE};
  }
  /* Under the headline: maker avatar beside the meta pill. */
  .postcard-cover-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .postcard-cover-row .postcard-avatar {
    width: 40px;
    height: 40px;
  }
  /* Cover meta rides in a filled pill (button fill + auto-contrast ink) —
     the cover carries no gradient wash, so the pill keeps it legible. */
  .postcard-detail {
    margin: 0;
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    padding: 7px 14px;
    border-radius: 999px;
    background: ${PC_BUTTON};
    color: ${PC_BUTTON_INK};
    font-size: clamp(12px, 2.2vw, 15px);
    font-weight: 600;
    letter-spacing: -0.01em;
    line-height: 1;
  }
  .postcard-back {
    display: grid;
    grid-template-columns: 1fr 1fr;
    background: transparent;
    border-radius: min(36px, 6vw);
    corner-shape: squircle;
    color: ${PC_INK};
    overflow: visible;
    border: 0;
    box-sizing: border-box;
  }
  .postcard-back-note,
  .postcard-back-index {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }
  .postcard-back-note {
    padding: 22px 26px 18px 22px;
    border-radius: min(36px, 6vw) 0 0 min(36px, 6vw);
    corner-shape: squircle;
    overflow: hidden;
  }
  .postcard-back-index {
    padding: 22px 20px 18px 26px;
    border-radius: 0 min(36px, 6vw) min(36px, 6vw) 0;
    corner-shape: squircle;
    overflow: visible;
  }
  .postcard-signature {
    margin: 0;
    flex: none;
    font-style: italic;
    font-size: clamp(13px, 2.4vw, 16px);
    font-weight: 500;
    letter-spacing: -0.01em;
    line-height: 1.35;
    color: ${pcInk(80)};
    white-space: pre-wrap;
  }
  /* Freeform note (up to 1024 chars) in a solid black box. The box hugs its
     text (flex 0 1 auto) so the signature block below trails the end of the
     note no matter its length; overly long text still shrinks + scrolls. */
  .postcard-description {
    margin: 0;
    flex: 0 1 auto;
    display: block;
    min-height: 0;
    box-sizing: border-box;
    padding: 10px 12px;
    border-radius: 10px;
    background: #000000;
    overflow-x: hidden;
    overflow-y: auto;
    font-size: clamp(16px, 3.4vw, 20px);
    font-weight: 500;
    letter-spacing: -0.018em;
    line-height: 1.2;
    white-space: pre-wrap;
    color: ${pcInk(86)};
    scrollbar-width: thin;
    scrollbar-color: ${pcInk(30)} transparent;
  }
  .postcard-description:empty {
    padding: 0;
    background: transparent;
  }
  .postcard-description::-webkit-scrollbar {
    width: 6px;
  }
  .postcard-description::-webkit-scrollbar-track {
    background: transparent;
  }
  .postcard-description::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: ${pcInk(28)};
  }
  .postcard-description::-webkit-scrollbar-thumb:hover {
    background: ${pcInk(45)};
  }
  .postcard-description::-webkit-scrollbar {
    width: 5px;
  }
  .postcard-description::-webkit-scrollbar-track {
    background: transparent;
  }
  .postcard-description::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: ${pcInk(18)};
  }
  .postcard-back-close {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 18px;
    /* Appended to the end of the note text, not pinned to the column. */
    margin-top: 14px;
    flex: none;
    overflow: visible;
  }
  /* No note → nothing to trail; keep the signature settled at the bottom. */
  .postcard-description:empty + .postcard-back-close {
    margin-top: auto;
  }
  .postcard-back-sign {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    flex: none;
    overflow: visible;
  }
  .postcard-back-social {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex: none;
    overflow: visible;
  }
  .postcard-react {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0;
    width: 44px;
    height: 44px;
    margin: 0;
    padding: 0;
    overflow: visible;
    border: 1.5px solid ${pcInk(50)};
    border-radius: 50%;
    background: transparent;
    color: ${pcInk(72)};
    cursor: pointer;
    font-family: "PP Neue Montreal", "Helvetica Neue", Helvetica, Arial, sans-serif;
    font-size: 24px;
    font-weight: 700;
    line-height: 1;
  }
  .postcard-react > span {
    position: relative;
    z-index: 1;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    font-size: 24px;
    line-height: 1;
    pointer-events: none;
  }
  .postcard-react-star {
    display: block;
    width: 24px;
    height: 24px;
  }
  .postcard-react b {
    position: relative;
    z-index: 0;
    min-height: 10px;
    font-family: Inconsolata, "Geist Mono", ui-monospace, monospace;
    font-size: 10px;
    font-variant-numeric: tabular-nums;
  }
  .postcard-react:hover {
    color: ${pcInk(95)};
    border-color: ${pcInk(85)};
  }
  .postcard-react[data-sand-liked="1"] > span,
  .postcard-react.liked > span,
  .postcard-react[data-sand-saved="1"] > span,
  .postcard-react.saved > span {
    position: absolute;
    top: -6px;
    left: -5px;
  }
  .postcard-react[data-sand-liked="1"],
  .postcard-react.liked {
    color: #e0245e;
    border-color: #e0245e;
  }
  .postcard-react[data-sand-saved="1"],
  .postcard-react.saved {
    color: #d9a521;
    border-color: #d9a521;
  }
  .postcard-react b.is-empty {
    display: none;
  }
  .postcard-links-heading {
    margin: 0 0 12px;
    flex: none;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.01em;
    line-height: 1.2;
    color: ${pcInk(72)};
  }
  .postcard-links {
    list-style: none;
    margin: 0;
    padding: 0;
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
  }
  .postcard-open {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    width: 100%;
    flex: none;
    min-width: 0;
    margin-top: 16px;
    min-height: 44px;
    padding: 8px 12px 8px 14px;
    border: 0;
    border-radius: 999px;
    background: ${PC_BUTTON};
    color: ${PC_BUTTON_INK};
    font: 700 20px/1 "PP Neue Montreal", "Helvetica Neue", Helvetica, Arial, sans-serif;
    letter-spacing: -0.03em;
    cursor: pointer;
  }
  .postcard-open-favicons {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .postcard-open-favicon {
    display: block;
    width: 22px;
    height: 22px;
    border-radius: 3px;
    object-fit: cover;
  }
  .postcard-open-label {
    display: block;
    min-width: 0;
    text-align: center;
  }
  .postcard-open-count {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: ${PC_BUTTON_INK};
    color: ${PC_BUTTON};
    font: 700 12px/1 Inconsolata, "Geist Mono", ui-monospace, monospace;
    font-variant-numeric: tabular-nums;
  }
  .postcard-open:hover {
    background: ${PC_BUTTON_HOVER};
  }
  .postcard-open:focus-visible {
    outline: 2px solid ${pcInk(72)};
    outline-offset: 3px;
  }
</style>
</head>
<body>
<div class="postcard-page">
  <div class="postcard-stack" id="postcard-stack">
    <div class="postcard-rig">
    <div class="postcard-stage">
      <div class="postcard" role="button" tabindex="0" aria-label="Read ${safeTitle}">
        ${coverHtml}
        <span class="postcard-sheen" aria-hidden="true"></span>
        <span class="postcard-lockup">
          <span class="postcard-copy">
            <h1 class="postcard-title">${safeTitle}</h1>
            <span class="postcard-cover-row">
              ${avatarHtml}
              <p class="postcard-detail">${postcardDetailLabel(urls.length, Boolean(description))}</p>
            </span>
          </span>
        </span>
      </div>
    </div>
    <article class="postcard-back" aria-label="Postcard back" aria-hidden="true">
    <div class="postcard-back-note">
      <p class="postcard-description">${description ? escapeHtml(description) : ''}</p>
      <div class="postcard-back-close">
        ${postcardSignatureHtml(signature, signatureLocked)}
        <div class="postcard-back-sign">
          ${avatarHtml}
          <div class="postcard-back-social">
            <button type="button" class="postcard-react" data-sand-artifact-like aria-label="Like">
              <span aria-hidden="true">${postcardHeartIcon()}</span>
              <b class="sand-like-count is-empty"></b>
            </button>
            <button type="button" class="postcard-react" data-sand-artifact-save aria-label="Bookmark">
              <span aria-hidden="true">${postcardStarIcon()}</span>
              <b class="sand-save-count is-empty"></b>
            </button>
            <button type="button" class="postcard-react" data-postcard-send aria-label="Send to a friend">
              <span aria-hidden="true">${postcardSendIcon()}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
    <div class="postcard-back-index">
      ${postcardShareTabsHtml()}
      <div class="postcard-panel postcard-panel-links">
        ${linkListHtml(urls, assets)}
        <button type="button" class="postcard-open" data-sand-increment="opens">
          ${postcardOpenButtonInner(urls)}
        </button>
      </div>
      ${postcardSendPanelHtml()}
    </div>
    </article>
    </div>
  </div>
  <button type="button" class="postcard-flip" aria-pressed="false" aria-controls="postcard-stack" aria-label="Show postcard back"></button>
</div>
<script type="application/json" id="postcard-urls">${urlJson}</script>
<script>
(function () {
  var card = document.querySelector('.postcard');
  var openBtns = document.querySelectorAll('.postcard-open');
  var node = document.getElementById('postcard-urls');
  var urls = [];
  try { urls = JSON.parse(node && node.textContent || '[]'); } catch (e) { urls = []; }
  if (!card) return;
  function rest() {
    card.classList.remove('is-lit');
    card.style.removeProperty('--lx');
    card.style.removeProperty('--ly');
    card.style.transform = '';
  }
  function light(event) {
    var box = card.getBoundingClientRect();
    if (!box.width || !box.height) return;
    var x = (event.clientX - box.left) / box.width;
    var y = (event.clientY - box.top) / box.height;
    card.classList.add('is-lit');
    card.style.setProperty('--lx', (x * 100) + '%');
    card.style.setProperty('--ly', (y * 100) + '%');
  }
  function press() {
    card.classList.add('is-lit');
  }
  card.addEventListener('pointermove', light);
  card.addEventListener('pointerdown', press);
  card.addEventListener('pointerup', light);
  card.addEventListener('pointerleave', rest);
  function openAll() {
    for (var i = urls.length - 1; i >= 0; i -= 1) {
      window.open(urls[i], '_blank', 'noopener,noreferrer');
    }
  }
  Array.prototype.forEach.call(openBtns, function (openBtn) {
    openBtn.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (!urls.length) return;
      openAll();
    });
  });
})();
</script>
${POSTCARD_STACK_SCRIPT}
${POSTCARD_SHARE_SCRIPT}
${POSTCARD_THEME_SCRIPT}
</body>
</html>`
}

/**
 * Feed / prompt thumb — the same postcard face as the object, shrunk, no title.
 */
export function buildPostcardCardHtml(input: {
  title?: string
  coverImageUrl?: string | null
  assets?: ZineLinkAsset[]
  urls?: string[]
  backgroundColor?: string | null
  kenBurns?: boolean
  kenBurnsSeconds?: number
  theme?: Partial<PostcardTheme> | null
}): string {
  const title = escapeHtml((input.title || 'Postcard').trim() || 'Postcard')
  const cover = firstCoverImage(input.assets || [], input.coverImageUrl)
  const bg = normalizePostcardTheme(input.theme).cardColor
    || (input.backgroundColor || '').trim()
    || '#1a1612'
  const kenBurns = Boolean(input.kenBurns)
  const coverHtml = cover
    ? `<img class="postcard-bg${kenBurns ? ' is-ken-burns' : ''}" src="${escapeAttr(cover)}" alt="" />`
    : ''
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<style>
  html, body {
    margin: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: transparent;
  }
  body { position: relative; }
  .postcard-thumb {
    position: absolute;
    inset: 0;
    border-radius: min(36px, 6vw);
    corner-shape: squircle;
    box-shadow:
      0 1px 2px rgba(0, 0, 0, 0.24),
      0 8px 18px rgba(0, 0, 0, 0.28);
  }
  .postcard {
    ${postcardShapeVars()}
    --lx: 28%;
    --ly: 16%;
    position: absolute;
    inset: 0;
    display: block;
    margin: 0;
    padding: 0;
    border-radius: min(36px, 6vw);
    corner-shape: squircle;
    background: ${escapeAttr(bg)};
    overflow: hidden;
    box-sizing: border-box;
    border: 0;
  }
  ${kenBurns ? KEN_BURNS_CSS : ''}
  ${postcardBackgroundCss(kenBurns, input.kenBurnsSeconds)}
</style>
</head>
<body>
  <div class="postcard-thumb">
  <div class="postcard" aria-hidden="true">
    ${coverHtml}
    <span class="postcard-sheen"></span>
  </div>
  </div>
</body>
</html>`
}
