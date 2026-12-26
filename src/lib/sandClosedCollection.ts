/**
 * Closed-collection helpers for Player / Scroll / legacy Surf builds.
 *
 * YouTube (and similar) OG descriptions often list Bandcamp / Instagram /
 * artist-site URLs. Models promote those into extra index rows. These helpers
 * strip link bait from metadata and prune generated HTML down to the maker's
 * verified URL set — unless the maker explicitly asks for research expansion.
 */

import * as cheerio from 'cheerio'

const URL_IN_TEXT = /https?:\/\/[^\s<>"'\)\]]+/gi
const WWW_IN_TEXT = /\bwww\.[^\s<>"'\)\]]+/gi
/** Bare social/host paths that show up in YouTube bios without a scheme. */
const BARE_HOST_IN_TEXT = /\b(?:(?:instagram|bandcamp|tiktok|twitter|facebook|soundcloud|spotify|twitch|patreon)\.[\w./?&=%-]+|(?:linktr\.ee|linktree\.com|discord\.gg|apple\.co|x\.com|music\.apple\.com|open\.spotify\.com)\/[\w./?&=%-]*)/gi

const RESEARCH_OPT_IN = /\b(?:research|look\s*up|find\s+more|discover\s+related|related\s+links?|pull\s+from\s+(?:the\s+)?(?:bio|description|about)|links?\s+from\s+(?:the\s+)?(?:bio|description|about)|expand\s+(?:the\s+)?(?:playlist|collection|list)|scrape|crawl|also\s+include\s+links?\s+from)\b/i

/**
 * True when the maker explicitly asked to research / expand beyond pasted URLs.
 * Default for Player + Scroll is closed collection (no bio / OG / related links).
 */
export function wantsCollectionResearch(text: string): boolean {
  return RESEARCH_OPT_IN.test(text || '')
}

/** Unique http(s) URLs in text, capped (same rule as Surf unfurl). */
export function extractHttpUrls(text: string, limit = 32): string[] {
  return [...new Set(text.match(URL_IN_TEXT) || [])].slice(0, limit)
}

/** Remove http(s) / www / bare-host bait from title/description before the model sees them. */
export function stripUrlsFromMetadata(text: string): string {
  return text
    .replace(URL_IN_TEXT, ' ')
    .replace(WWW_IN_TEXT, ' ')
    .replace(BARE_HOST_IN_TEXT, ' ')
    .replace(/\s*[|·•]\s*/g, ' · ')
    .replace(/(?:\s*·\s*){2,}/g, ' · ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^\s*·\s*|\s*·\s*$/g, '')
    .trim()
}

export function normalizeCollectionUrl(url: string): string {
  try {
    const parsed = new URL(url.trim())
    parsed.hash = ''
    // Trailing slash equivalence for path-less hosts; keep path otherwise.
    let href = parsed.href
    if (parsed.pathname !== '/' && href.endsWith('/')) href = href.slice(0, -1)
    if (parsed.pathname === '/' && href.endsWith('/')) href = href.slice(0, -1)
    return href
  } catch {
    return url.replace(/\/$/, '').trim()
  }
}

/**
 * Stable key for "same media resource" across watch / embed / short / youtu.be
 * and Spotify open vs embed URLs. Used so prune does not abort when the model
 * only wrote youtube-nocookie embed srcs.
 */
export function collectionResourceKey(url: string): string | null {
  try {
    const parsed = new URL(url.trim())
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()

    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0]
      return id ? `yt:${id}` : null
    }
    if (
      host === 'youtube.com'
      || host === 'm.youtube.com'
      || host === 'music.youtube.com'
      || host === 'youtube-nocookie.com'
    ) {
      const watchId = parsed.searchParams.get('v')
      const pathId = parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{6,})/)?.[1]
      const id = watchId || pathId
      return id ? `yt:${id}` : null
    }

    if (host === 'open.spotify.com' || host === 'spotify.com') {
      const match = parsed.pathname.match(
        /^\/(?:intl-[a-z-]+\/)?(?:embed\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/i,
      )
      if (match) return `spotify:${match[1].toLowerCase()}:${match[2]}`
    }

    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const id = parsed.pathname.match(/\/(?:video\/)?(\d+)/)?.[1]
      return id ? `vimeo:${id}` : null
    }

    if (host === 'soundcloud.com' || host === 'w.soundcloud.com') {
      return `soundcloud:${normalizeCollectionUrl(url)}`
    }

    return null
  } catch {
    return null
  }
}

type CheerioRoot = ReturnType<typeof cheerio.load>

function rowUrls($: CheerioRoot, row: cheerio.Element): string[] {
  const urls: string[] = []
  const $row = $(row)
  for (const attr of ['data-sand-like', 'data-sand-save', 'data-sand-click', 'data-sand-track', 'href']) {
    $row.find(`[${attr}]`).addBack(`[${attr}]`).each((_, node) => {
      const value = $(node).attr(attr)
      if (value && /^https?:\/\//i.test(value)) urls.push(value)
    })
  }
  return urls
}

function zoneUrls($: CheerioRoot, zone: cheerio.Element): string[] {
  const urls: string[] = []
  const $zone = $(zone)
  $zone.find('[data-embed], [href], [src], [data-sand-click], [data-sand-track]').each((_, node) => {
    for (const attr of ['data-embed', 'href', 'src', 'data-sand-click', 'data-sand-track']) {
      const value = $(node).attr(attr)
      if (value && /^https?:\/\//i.test(value)) urls.push(value)
    }
  })
  return urls
}

function urlAllowed(url: string, allowed: Set<string>, allowedKeys: Set<string>): boolean {
  const normalized = normalizeCollectionUrl(url)
  if (allowed.has(normalized)) return true
  const key = collectionResourceKey(url)
  if (key && allowedKeys.has(key)) return true
  // Allow embed/player variants that share origin+significant path with a verified URL.
  try {
    const candidate = new URL(normalized)
    for (const allowedUrl of allowed) {
      try {
        const base = new URL(allowedUrl)
        if (candidate.origin === base.origin && (
          candidate.pathname === base.pathname
          || candidate.href.startsWith(base.href)
          || base.href.startsWith(candidate.href)
        )) return true
      } catch { /* skip */ }
    }
  } catch { /* skip */ }
  return false
}

/**
 * Pull the current Player / Scroll playlist URLs out of published HTML.
 * Used for presentation-only rebuilds that don't re-paste links.
 */
export function extractCollectionUrlsFromHtml(source: string, limit = 32): string[] {
  if (!source?.trim()) return []
  const $ = cheerio.load(source, { decodeEntities: false })
  const found: string[] = []
  const push = (value: string | undefined) => {
    if (value && /^https?:\/\//i.test(value)) found.push(value)
  }

  const postcardJson = $('#postcard-urls').text().trim()
  if (postcardJson) {
    try {
      const packed = JSON.parse(postcardJson)
      if (Array.isArray(packed)) packed.forEach(item => push(String(item || '')))
    } catch { /* skip */ }
  }
  $('[data-postcard-urls]').each((_, node) => {
    try {
      const packed = JSON.parse($(node).attr('data-postcard-urls') || '[]')
      if (Array.isArray(packed)) packed.forEach(item => push(String(item || '')))
    } catch { /* skip */ }
  })

  $('.player-index-row').each((_, row) => {
    rowUrls($, row).forEach(push)
  })
  $('.player-mediazone').each((_, zone) => {
    zoneUrls($, zone).forEach(push)
  })
  // Scroll chapters — prefer data-embed / open links over every chrome href.
  $('.scroll-page:not(.is-clone) [data-embed], .scroll-page:not(.is-clone) [data-sand-click]').each((_, node) => {
    push($(node).attr('data-embed'))
    push($(node).attr('data-sand-click'))
  })
  if (!found.length) {
    $('.scroll-page:not(.is-clone) a[href^="http"]').each((_, node) => {
      push($(node).attr('href'))
    })
  }

  // Prefer canonical watch/open URLs over embed hosts when both appear.
  const ordered: string[] = []
  const seen = new Set<string>()
  for (const url of found) {
    const key = collectionResourceKey(url) || normalizeCollectionUrl(url)
    if (seen.has(key)) continue
    seen.add(key)
    ordered.push(url)
    if (ordered.length >= limit) break
  }
  return ordered
}

/**
 * Drop Player index rows / media zones whose primary URL is not in the verified
 * set. Renumbers remaining units and refreshes `N/M` pager text when present.
 */
export function pruneSurfToVerifiedUrls(source: string, verifiedUrls: string[]): string {
  if (!source || !verifiedUrls.length) return source
  const allowed = new Set(verifiedUrls.map(normalizeCollectionUrl))
  const allowedKeys = new Set(
    verifiedUrls.map(collectionResourceKey).filter((key): key is string => Boolean(key)),
  )
  const allowedUrl = (url: string) => urlAllowed(url, allowed, allowedKeys)
  const $ = cheerio.load(source, { decodeEntities: false })

  const rows = $('.player-index-row').toArray()
  const zones = $('.player-mediazone').toArray()

  if (!rows.length && !zones.length) {
    // Still strip stray non-verified outbound links in the player card.
    $('a[href^="http"]').each((_, node) => {
      const href = $(node).attr('href') || ''
      if (!allowedUrl(href)) {
        // Keep share/chrome links that aren't collection entries — only drop
        // when nested in the player index / media area. Outside those, leave alone.
        if ($(node).closest('.player-index-root, .player-mediazone, .player-card').length) {
          $(node).remove()
        }
      }
    })
    return $.root().html() || source
  }

  const keepRow = new Set<number>()
  rows.forEach((row, index) => {
    const urls = rowUrls($, row)
    if (urls.some(allowedUrl)) keepRow.add(index)
  })

  // Prefer zone matching when rows used embed-only markup the allowlist
  // couldn't see — never abort and ship the full invented playlist.
  const keepZone = new Set<number>()
  zones.forEach((zone, index) => {
    const pageAttr = $(zone).attr('data-page')
    const page = pageAttr != null && pageAttr !== '' ? Number(pageAttr) : index
    if (keepRow.has(page)) {
      keepZone.add(index)
      return
    }
    const urls = zoneUrls($, zone)
    if (urls.some(allowedUrl)) {
      keepZone.add(index)
      if (Number.isFinite(page)) keepRow.add(page)
    }
  })

  if (rows.length && keepRow.size === 0 && keepZone.size === 0) {
    // Nothing matched verified URLs — strip collection chrome links rather
    // than returning the unpruned document (bio-link leak path).
    rows.forEach(row => $(row).remove())
    zones.forEach(zone => $(zone).remove())
    const pagerText = $('#pager-text')
    if (pagerText.length) pagerText.text('0/0')
    return $.root().html() || source
  }

  rows.forEach((row, index) => {
    if (!keepRow.has(index)) $(row).remove()
  })

  zones.forEach((zone, index) => {
    if (!keepZone.has(index)) $(zone).remove()
  })

  // Renumber survivors so pager / selection stay coherent.
  const leftRows = $('.player-index-row').toArray()
  leftRows.forEach((row, index) => {
    $(row).attr('data-row', String(index))
    if (index === 0) {
      $(row).addClass('selected').attr('aria-current', 'true')
    } else {
      $(row).removeClass('selected').removeAttr('aria-current')
    }
  })
  const leftZones = $('.player-mediazone').toArray()
  leftZones.forEach((zone, index) => {
    $(zone).attr('data-page', String(index))
    if (index === 0) {
      $(zone).removeAttr('hidden')
      if ($(zone).attr('style')?.includes('display: none')) {
        $(zone).attr('style', ($(zone).attr('style') || '').replace(/display\s*:\s*none;?/gi, ''))
      }
    } else {
      $(zone).attr('hidden', '')
    }
  })

  const count = Math.max(leftRows.length, leftZones.length)
  const pagerText = $('#pager-text')
  if (pagerText.length && count > 0) {
    pagerText.text(`1/${count}`)
  }

  return $.root().html() || source
}
