import { FORUM_HOSTS, LEGACY_FORUM_HOSTS, SAND_HOSTS } from './siteHosts'

export const AUTH_CALLBACK_HOSTS = new Set<string>([
  ...FORUM_HOSTS,
  ...LEGACY_FORUM_HOSTS,
  ...SAND_HOSTS,
])

export function allowedAuthRedirect(url: string, baseUrl: string) {
  try {
    const destination = new URL(url, baseUrl)
    if (AUTH_CALLBACK_HOSTS.has(destination.hostname.toLowerCase())) {
      return destination.toString()
    }
  } catch { /* fall through */ }
  return baseUrl
}

export function magicLinkDeliveryUrl(url: string) {
  const verificationUrl = new URL(url)
  const callback = verificationUrl.searchParams.get('callbackUrl')
  if (callback) {
    const callbackUrl = new URL(callback, verificationUrl.origin)
    if (AUTH_CALLBACK_HOSTS.has(callbackUrl.hostname.toLowerCase())) {
      verificationUrl.protocol = callbackUrl.protocol
      verificationUrl.host = callbackUrl.host
    }
  }
  return verificationUrl
}
