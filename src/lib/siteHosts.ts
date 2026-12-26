/** Public product name — matches the live domain, not the repo folder. */
export const PRODUCT_NAME = 'wvrld'

export const CANONICAL_SITE_HOST = 'wvrld.com'
export const CANONICAL_SITE_ORIGIN = `https://${CANONICAL_SITE_HOST}`

/** Resend `from` for magic links. Domain must be verified in Resend. */
export const SAND_AUTH_EMAIL_FROM_DEFAULT =
  `${PRODUCT_NAME} <login@${CANONICAL_SITE_HOST}>`

/** Apex + www for every host that still serves the main site (auth cookies). */
export const SAND_HOSTS = [
  'wvrld.com',
  'www.wvrld.com',
  'wwwishyouwerehere.com',
  'www.wwwishyouwerehere.com',
  'sandsandsand.com',
  'www.sandsandsand.com',
] as const

/** Where the forum lives. */
export const FORUM_NAME = 'Exploders Club'
export const FORUM_SITE_HOST = 'exploders.club'
export const FORUM_SITE_ORIGIN = `https://${FORUM_SITE_HOST}`

/** Hosts that serve the forum at `/`. */
export const FORUM_HOSTS = [
  FORUM_SITE_HOST,
  'aenternet.com',
  'www.aenternet.com',
] as const

/** Old forum addresses — middleware 308s these to exploders.club, same path. */
export const LEGACY_FORUM_HOSTS = new Set<string>([
  `www.${FORUM_SITE_HOST}`,
  'fffforum.com',
  'www.fffforum.com',
])

/** wwwishyouwerehere.com still serves the Sand project (→ /wwwishyouwerehere). */
export const WWWISH_PROJECT_HOSTS = new Set<string>([
  'wwwishyouwerehere.com',
  'www.wwwishyouwerehere.com',
])

/** Other alias hosts — middleware 308s these to the canonical host, same path. */
export const LEGACY_SAND_HOSTS = new Set<string>([
  'sandsandsand.com',
  'www.sandsandsand.com',
])

export function normalizeHost(host: string) {
  return host.trim().toLowerCase().replace(/^www\./, '')
}

export function isSandHost(host: string) {
  const key = normalizeHost(host)
  return (
    key === CANONICAL_SITE_HOST ||
    key === 'wwwishyouwerehere.com' ||
    key === 'sandsandsand.com'
  )
}
