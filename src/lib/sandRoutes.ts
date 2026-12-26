/**
 * Public URLs for the shelved wwwishyouwerehere (Sand) project.
 *
 * App routes still live under `src/app/sand/**`. The visible path is
 * `/wwwishyouwerehere`, `/wwwishyouwerehere/pieratt`, …
 * Middleware rewrites those to `/sand…` and 308s leftover `/sand…` links.
 */

export const WWWISH_PREFIX = '/wwwishyouwerehere'

/** First segments that are never maker handles (also reserved on the root site). */
export const SAND_GLOBAL_RESERVED = new Set([
  'api',
  'apply',
  'forum',
  'invite',
  'login',
  'make',
  'oldetech',
  'privacy',
  'sand',
  'selects',
  'potluck',
  'taste',
  'wwwishyouwerehere',
  'wvrld',
  '_next',
])

/** Fixed Sand surfaces (under /wwwishyouwerehere, not /[handle]). */
export const SAND_TOP_LEVEL = new Set([
  'activity',
  'apps',
  'articles',
  'bookmarks',
  'collections',
  'scrolls',
  'galleries',
  'library',
  'members',
  'new',
  'postcards',
])

/** Sand-only first segments that used to live at the site root.
 *  `library` stays on the root site (the wvrld library). */
export const SAND_LEGACY_ROOT_SEGMENTS = new Set([
  'activity',
  'apps',
  'articles',
  'bookmarks',
  'collections',
  'scrolls',
  'galleries',
  'members',
  'new',
  'postcards',
  'stack',
])

/** Root-site surfaces that must not be treated as leftover Sand artifacts. */
const ROOT_SITE_SEGMENTS = new Set(['library', 'quote', 'source', 'queue', 'binary', 'all', 'users', 'about', 'rows', 'shelves', 'immortal'])

export function sandHomePath() {
  return WWWISH_PREFIX
}

export function sandProfilePath(handle: string) {
  return `${WWWISH_PREFIX}/${encodeURIComponent(handle)}`
}

export function sandThingPath(handle: string, slug: string) {
  return `${WWWISH_PREFIX}/${encodeURIComponent(handle)}/${encodeURIComponent(slug)}`
}

export function sandProfileActivityPath(handle: string) {
  return `${WWWISH_PREFIX}/${encodeURIComponent(handle)}/activity`
}

/** Type-index / chrome paths: `/wwwishyouwerehere/collections`, … */
export function sandSectionPath(section: string) {
  const clean = section.replace(/^\/+/, '')
  return clean ? `${WWWISH_PREFIX}/${clean}` : WWWISH_PREFIX
}

/**
 * True when a browser pathname should rewrite to the Sand app tree.
 * Only the shelved `/wwwishyouwerehere` prefix qualifies.
 */
export function shouldRewriteToSandApp(pathname: string) {
  if (!pathname) return false
  return pathname === WWWISH_PREFIX || pathname.startsWith(`${WWWISH_PREFIX}/`)
}

/** Map a legacy `/sand…` URL to the public wwwish path. */
export function stripSandPrefix(pathname: string) {
  if (pathname === '/sand' || pathname === '/sand/') return WWWISH_PREFIX
  if (pathname.startsWith('/sand/')) {
    const rest = pathname.slice('/sand'.length)
    return rest ? `${WWWISH_PREFIX}${rest}` : WWWISH_PREFIX
  }
  return pathname
}

/** Map `/wwwishyouwerehere…` to the in-app `/sand…` path. */
export function wwwishToSandPath(pathname: string) {
  if (pathname === WWWISH_PREFIX || pathname === `${WWWISH_PREFIX}/`) return '/sand'
  if (pathname.startsWith(`${WWWISH_PREFIX}/`)) {
    return `/sand${pathname.slice(WWWISH_PREFIX.length)}`
  }
  return pathname
}

/**
 * Old root Sand URLs (`/new`, `/pieratt/chat-xxx`) that now live under
 * `/wwwishyouwerehere`. One-segment handles stay on the root site.
 */
export function legacySandRedirectPath(pathname: string): string | null {
  if (!pathname || pathname === '/') return null
  const parts = pathname.split('/').filter(Boolean)
  if (!parts.length) return null
  const head = parts[0].toLowerCase()
  if (SAND_GLOBAL_RESERVED.has(head)) return null
  if (ROOT_SITE_SEGMENTS.has(head)) return null
  if (SAND_LEGACY_ROOT_SEGMENTS.has(head)) {
    return `${WWWISH_PREFIX}/${parts.join('/')}`
  }
  // /[handle]/[slug] and /[handle]/activity — not /quote or /source
  if (parts.length >= 2) return `${WWWISH_PREFIX}/${parts.join('/')}`
  return null
}

/**
 * Map a path on wwwishyouwerehere.com onto the public Sand folder.
 * Auth, APIs, and other products stay unprefixed so login and /forum
 * still work when someone arrives on the old host.
 */
export function wwwishHostRedirectPath(pathname: string) {
  if (!pathname || pathname === '/') return WWWISH_PREFIX
  if (pathname === WWWISH_PREFIX || pathname.startsWith(`${WWWISH_PREFIX}/`)) return pathname
  if (/\.[a-z0-9]+$/i.test(pathname)) return pathname
  const head = pathname.split('/').filter(Boolean)[0]?.toLowerCase()
  if (head && SAND_GLOBAL_RESERVED.has(head) && head !== 'wwwishyouwerehere') return pathname
  return `${WWWISH_PREFIX}${pathname.startsWith('/') ? pathname : `/${pathname}`}`
}
