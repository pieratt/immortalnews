/**
 * Canonical public URLs for the wvrld.com site (the former /oldetech app).
 *
 * App routes live under `src/app/wvrld/**`. Visible paths have no prefix:
 * `/`, `/pieratt`, `/quote/12`, `/source/emerson`, `/library`, `/wvrld`.
 * Middleware rewrites these to `/wvrld…` (home → `/wvrld/home` so `/wvrld`
 * can be the house profile) and 308s leftover `/oldetech…` links.
 */

/** First segments that are never member handles. */
export const WRLD_GLOBAL_RESERVED = new Set([
  'api',
  'apply',
  'forum',
  'invite',
  'login',
  'make',
  'oldetech',
  'sand',
  'selects',
  // Potluck: `/potluck`, `/potluck/{slug}`. Its own app folder, not a handle.
  'potluck',
  'taste',
  'wwwishyouwerehere',
  'wvrld',
  'home',
  '_next',
])

/** Fixed wvrld surfaces at the site root (not /[handle]). */
export const WRLD_TOP_LEVEL = new Set([
  'library',
  'quote',
  'source',
  'queue',
  'binary',
  'all',
  'latest',
  'users',
  'about',
  'privacy',
  'terms',
  'sms',
  // The Rows site: `/rows`, `/rows/spotify`, `/rows/pieratt`. See `@/lib/rowsRoutes`.
  'rows',
  // The Shelves site: `/shelves`, `/shelves/pieratt`.
  'shelves',
  // Immortal: a front page for beauty and wisdom. See `@/lib/immortalShared`.
  'immortal',
])

export function wvrldHomePath() {
  return '/'
}

export function wvrldProfilePath(handle: string) {
  return `/${encodeURIComponent(handle)}`
}

export function wvrldQuotePath(id: number | string) {
  return `/quote/${id}`
}

export function wvrldQueuePath() {
  return '/queue'
}

export function wvrldAllPath() {
  return '/latest'
}

export function wvrldUsersPath() {
  return '/users'
}

export function wvrldAboutPath() {
  return '/about'
}

export function wvrldPrivacyPath() {
  return '/privacy'
}

export function wvrldTermsPath() {
  return '/terms'
}

export function wvrldSmsPath() {
  return '/sms'
}

export function wvrldAuthorPath(authorSlug: string) {
  return `/source/${encodeURIComponent(authorSlug)}`
}

export function wvrldWorkPath(authorSlug: string, workSlug: string) {
  return `/source/${encodeURIComponent(authorSlug)}/${encodeURIComponent(workSlug)}`
}

/**
 * True when a browser pathname (no /wvrld) should rewrite to the wvrld app tree.
 * Reserved global products and the shelved wwwish project stay untouched.
 */
export function shouldRewriteToWvrldApp(pathname: string) {
  if (!pathname || pathname === '/') return true
  const parts = pathname.split('/').filter(Boolean)
  if (!parts.length) return true
  const head = parts[0].toLowerCase()
  if (WRLD_GLOBAL_RESERVED.has(head)) return false
  if (WRLD_TOP_LEVEL.has(head)) return true
  // /[handle] only — two-segment paths are leftover Sand artifacts.
  return parts.length === 1
}

/** Map a leftover `/oldetech…` or `/wvrld…` URL to the canonical public path.
    Exact `/wvrld` is the house profile — see `rewriteWvrldHouseProfile`. */
export function stripWvrldPrefix(pathname: string) {
  for (const prefix of ['/oldetech', '/wvrld']) {
    if (pathname === prefix || pathname === `${prefix}/`) return '/'
    if (pathname.startsWith(`${prefix}/`)) {
      const rest = pathname.slice(prefix.length)
      return rest || '/'
    }
  }
  return pathname
}

/** Public `/wvrld` is member id 1's profile, not the front page.
    Internally that is `/wvrld/wvrld` (`[handle]`). Nested leftover
    `/wvrld/…` URLs still 308 via `stripWvrldPrefix`. */
export function rewriteWvrldHouseProfile(pathname: string) {
  if (pathname === '/wvrld' || pathname === '/wvrld/') return '/wvrld/wvrld'
  return null
}
