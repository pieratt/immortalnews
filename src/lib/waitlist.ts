const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const X_FROM_URL = /(?:https?:\/\/)?(?:www\.)?(?:x\.com|twitter\.com)\/@?([A-Za-z0-9_]{1,15})/i

export const WAITLIST_NAME_MAX = 80
export const WAITLIST_EMAIL_MAX = 254
export const WAITLIST_SITE_MAX = 240

export function cleanWaitlistText(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

export function normalizeWaitlistEmail(value: unknown) {
  const email = cleanWaitlistText(value).toLowerCase()
  if (!email || email.length > WAITLIST_EMAIL_MAX || !EMAIL_RE.test(email)) return null
  return email
}

export function normalizeWaitlistName(value: unknown) {
  const name = cleanWaitlistText(value)
  if (!name || name.length > WAITLIST_NAME_MAX) return null
  return name
}

/** Bare handle, no @. Accepts @name or an x.com / twitter.com URL. */
export function normalizeWaitlistXHandle(value: unknown) {
  const raw = cleanWaitlistText(value)
  if (!raw) return null
  const fromUrl = raw.match(X_FROM_URL)
  const handle = (fromUrl?.[1] || raw.replace(/^@/, '')).replace(/[^A-Za-z0-9_]/g, '')
  if (!handle || handle.length > 15) return null
  return handle
}

export function normalizeWaitlistWebsite(value: unknown) {
  const raw = cleanWaitlistText(value)
  if (!raw) return null
  if (raw.length > WAITLIST_SITE_MAX) return null
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  try {
    const url = new URL(withProto)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (!url.hostname.includes('.')) return null
    return url.toString()
  } catch {
    return null
  }
}
