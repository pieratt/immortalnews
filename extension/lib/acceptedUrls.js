// Keep in sync with src/lib/wvrldAcceptedUrls.ts (and oldeLinks.ts).
// Mosaic desks only: X, Instagram, YouTube, Spotify, Amazon.

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return ''
  }
}

function hostMatches(hostname, host) {
  return hostname === host || hostname.endsWith(`.${host}`)
}

export function wvrldDeskKindFromUrl(url) {
  const trimmed = typeof url === 'string' ? url.trim() : ''
  if (!trimmed) return null
  const host = hostOf(trimmed)
  if (!host) return null
  if (host === 'music.youtube.com') return null
  if (host === 'youtu.be' || hostMatches(host, 'youtube.com')) return 'video'
  if (hostMatches(host, 'x.com') || hostMatches(host, 'twitter.com')) return 'tweets'
  if (hostMatches(host, 'instagram.com') || hostMatches(host, 'instagr.am')) return 'instagram'
  if (hostMatches(host, 'spotify.com')) return 'music'
  if (host === 'a.co' || host === 'amzn.to' || hostMatches(host, 'amazon.com') || /^amazon\.[a-z.]+$/.test(host)) {
    return 'amazon'
  }
  return null
}

export function isWvrldDeskUrl(url) {
  return wvrldDeskKindFromUrl(url) != null
}

export const DESK_LABEL = {
  video: '.youtube',
  tweets: '.x',
  instagram: '.instagram',
  music: '.spotify',
  amazon: '.amazon',
}
