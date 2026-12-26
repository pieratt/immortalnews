/**
 * Clean domain for display:
 * - For subdomains: show subdomain.domain (e.g., "en.wikipedia.org" → "en.wikipedia")
 * - For regular domains: show just domain (e.g., "example.com" → "example")
 * - Always strips TLD (.com, .org, etc.)
 */
export function cleanDomain(domain: string | null): string | null {
  if (!domain) return null
  
  // Remove www. prefix first
  const cleaned = domain.replace(/^www\./, '')
  
  // Handle known two-part TLDs
  const twoPartTlds = ['co.uk', 'com.au', 'co.nz', 'co.za', 'com.br', 'com.mx', 'co.jp', 'com.cn']
  for (const tld of twoPartTlds) {
    if (cleaned.endsWith(`.${tld}`)) {
      const parts = cleaned.split('.')
      if (parts.length >= 4) {
        // Has subdomain + domain.co.uk -> return subdomain.domain
        return parts.slice(-4, -2).join('.')
      } else if (parts.length === 3) {
        // Just domain.co.uk -> return domain
        return parts[0]
      }
    }
  }
  
  // For standard domains
  const parts = cleaned.split('.')
  if (parts.length >= 3) {
    // Has subdomain (e.g., en.wikipedia.org) -> return subdomain.domain
    return parts.slice(-3, -1).join('.')
  } else if (parts.length === 2) {
    // Just domain.tld (e.g., example.com) -> return domain
    return parts[0]
  }
  
  return cleaned
}

/**
 * Extract base domain by stripping subdomains
 * Examples:
 * - www.example.com -> example.com
 * - subdomain.example.com -> example.com
 * - example.co.uk -> example.co.uk (preserves two-part TLDs)
 */
export function getBaseDomain(domain: string | null): string | null {
  if (!domain) return null
  
  // Remove www. prefix first
  const cleaned = domain.replace(/^www\./, '')
  
  // Handle known two-part TLDs
  const twoPartTlds = ['co.uk', 'com.au', 'co.nz', 'co.za', 'com.br', 'com.mx', 'co.jp', 'com.cn']
  for (const tld of twoPartTlds) {
    if (cleaned.endsWith(`.${tld}`)) {
      const parts = cleaned.split('.')
      if (parts.length >= 3) {
        // Return last 3 parts (domain.co.uk)
        return parts.slice(-3).join('.')
      }
    }
  }
  
  // For standard domains, return last 2 parts
  const parts = cleaned.split('.')
  if (parts.length >= 2) {
    return parts.slice(-2).join('.')
  }
  
  return cleaned
}

/**
 * Get a clean, readable title for a URL
 * Prioritizes actual title, falls back to cleaned domain, then full URL
 * Note: Title length is not truncated here - let CSS handle wrapping at 280ch
 */
export function getDisplayTitle(title: string | null, url: string, domain: string | null): string {
  if (title) return title
  if (domain) return cleanDomain(domain) || domain
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

// ==========================================
// URL TYPE DETECTION UTILITIES
// ==========================================

// File extension patterns
const IMAGE_EXTENSIONS = /\.(jpg|jpeg|png|gif|webp|avif|svg)(\?.*)?$/i
const PDF_EXTENSION = /\.pdf(\?.*)?$/i

/**
 * Check if URL points to an image file
 */
export function isImageUrl(url: string): boolean {
  try {
    const pathname = new URL(url).pathname
    return IMAGE_EXTENSIONS.test(pathname)
  } catch {
    return IMAGE_EXTENSIONS.test(url)
  }
}

/** Last path segment for direct image URLs, e.g. `23sldufbalb.jpg`. */
export function imageFilenameFromUrl(url: string): string {
  try {
    const pathname = new URL(url).pathname
    const segment = pathname.split('/').filter(Boolean).pop() || pathname
    return decodeURIComponent(segment.split('?')[0] || segment)
  } catch {
    const segment = url.split('/').filter(Boolean).pop() || url
    return decodeURIComponent(segment.split('?')[0] || segment)
  }
}

/**
 * Check if URL points to a PDF file
 */
export function isPdfUrl(url: string): boolean {
  try {
    const pathname = new URL(url).pathname
    return PDF_EXTENSION.test(pathname)
  } catch {
    return PDF_EXTENSION.test(url)
  }
}

/**
 * Check if URL is a Wikipedia article
 * Matches: en.wikipedia.org/wiki/*, *.wikipedia.org/wiki/*
 */
export function isWikipediaUrl(url: string): boolean {
  return /^https?:\/\/([a-z]{2,3}\.)?wikipedia\.org\/wiki\/.+/i.test(url)
}

/**
 * Extract Wikipedia article title from URL
 * Returns null if not a Wikipedia URL
 */
export function getWikipediaTitle(url: string): string | null {
  const match = url.match(/wikipedia\.org\/wiki\/([^#?]+)/)
  if (match) {
    return decodeURIComponent(match[1].replace(/_/g, ' '))
  }
  return null
}

/**
 * Extract Wikipedia language code from URL
 * Returns 'en' as default
 */
export function getWikipediaLang(url: string): string {
  const match = url.match(/^https?:\/\/([a-z]{2,3})\.wikipedia\.org/)
  return match ? match[1] : 'en'
}

/**
 * Check if URL is a YouTube video
 */
export function isYouTubeUrl(url: string): boolean {
  return /^https?:\/\/(www\.)?(youtube\.com\/(watch|shorts|embed)|youtu\.be\/)/.test(url)
}

/**
 * Extract YouTube video ID from URL
 */
export function getYouTubeVideoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/
  ]
  for (const pattern of patterns) {
    const match = url.match(pattern)
    if (match) return match[1]
  }
  return null
}

/**
 * Check if URL is a Spotify link (track, album, playlist, episode, show)
 */
export function isSpotifyUrl(url: string): boolean {
  return /^https?:\/\/(open\.)?spotify\.com\/(track|album|playlist|episode|show|artist)\//.test(url)
}

/**
 * Get Spotify embed URL from a Spotify link
 * Converts open.spotify.com/track/ID → open.spotify.com/embed/track/ID
 */
export function getSpotifyEmbedUrl(url: string): string | null {
  const match = url.match(/spotify\.com\/(track|album|playlist|episode|show|artist)\/([a-zA-Z0-9]+)/)
  if (!match) return null
  const [, type, id] = match
  return `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`
}

/**
 * Get Spotify content type from URL
 */
export function getSpotifyType(url: string): string | null {
  const match = url.match(/spotify\.com\/(track|album|playlist|episode|show|artist)\//)
  return match ? match[1] : null
}

/**
 * Check if URL is a Twitter/X tweet (specific post)
 */
export function isTwitterTweetUrl(url: string): boolean {
  return /^https?:\/\/(twitter\.com|x\.com)\/[^/]+\/status\/\d+/.test(url)
}

/**
 * Check if URL is a Twitter/X profile (not a tweet)
 */
export function isTwitterProfileUrl(url: string): boolean {
  // Match twitter.com/username or x.com/username but NOT /status/, /search, /explore, /settings, etc.
  const match = url.match(/^https?:\/\/(twitter\.com|x\.com)\/([^/?#]+)/)
  if (!match) return false
  const username = match[2]
  // Exclude known non-profile paths
  const excludedPaths = ['search', 'explore', 'settings', 'home', 'notifications', 'messages', 'i', 'intent', 'hashtag', 'compose']
  return !excludedPaths.includes(username.toLowerCase()) && !url.includes('/status/')
}

/**
 * Check if URL is any Twitter/X URL (tweet or profile)
 */
export function isTwitterUrl(url: string): boolean {
  return isTwitterTweetUrl(url) || isTwitterProfileUrl(url)
}

/**
 * Extract Twitter username from any Twitter URL
 */
export function getTwitterUsername(url: string): string | null {
  const match = url.match(/(?:twitter\.com|x\.com)\/([^/?#]+)/)
  if (!match) return null
  const username = match[1]
  const excludedPaths = ['search', 'explore', 'settings', 'home', 'notifications', 'messages', 'i', 'intent', 'hashtag', 'compose']
  return excludedPaths.includes(username.toLowerCase()) ? null : username
}

/**
 * Check if URL is a Substack page
 */
export function isSubstackUrl(url: string): boolean {
  return /^https?:\/\/([a-zA-Z0-9-]+\.)?substack\.com/.test(url)
}

// ==========================================
// TUMBLR DOMAIN HANDLING
// ==========================================

/**
 * Check if a domain is a Tumblr subdomain (*.tumblr.com)
 * @param domain - The domain to check (e.g., "coolblog.tumblr.com")
 * @returns true if it's a tumblr subdomain
 */
export function isTumblrDomain(domain: string | null): boolean {
  if (!domain) return false
  const lower = domain.toLowerCase()
  return lower.endsWith('.tumblr.com') || lower === 'tumblr.com'
}

/**
 * Get the normalized domain for filtering/aggregation
 * For tumblr subdomains, returns "tumblr.com" 
 * For other domains, returns the domain as-is (lowercase, no www)
 * @param domain - The domain to normalize
 * @returns Normalized domain for filtering
 */
export function getNormalizedDomain(domain: string | null): string | null {
  if (!domain) return null
  const lower = domain.toLowerCase().replace(/^www\./, '')
  
  // Aggregate all tumblr subdomains under "tumblr.com"
  if (isTumblrDomain(lower)) {
    return 'tumblr.com'
  }
  
  return lower
}

/**
 * Get display name for a domain in the meta row
 * For tumblr subdomains, returns "tumblr"
 * For other domains, returns the clean domain name
 * @param domain - The domain to display
 * @returns Display name for the domain
 */
export function getDomainDisplayName(domain: string | null): string | null {
  if (!domain) return null
  
  // For tumblr subdomains, just show "tumblr"
  if (isTumblrDomain(domain)) {
    return 'tumblr'
  }
  
  // For other domains, use the existing cleanDomain function
  return cleanDomain(domain)
}

/**
 * Extract Substack publication name from URL
 */
export function getSubstackPublication(url: string): string | null {
  // Match subdomain.substack.com or substack.com/profile/name
  const subdomainMatch = url.match(/^https?:\/\/([a-zA-Z0-9-]+)\.substack\.com/)
  if (subdomainMatch && subdomainMatch[1] !== 'www') {
    return subdomainMatch[1]
  }
  // Could also be substack.com/@username or substack.com/profile/...
  const profileMatch = url.match(/substack\.com\/@([^/?#]+)/)
  if (profileMatch) return profileMatch[1]
  return null
}

// ============================================
// MEDIA TYPE CLASSIFICATION
// ============================================

// Domains and file extensions for each media type
const WATCH_DOMAINS = [
  'youtube.com', 'youtu.be', 'vimeo.com', 'tiktok.com', 'twitch.tv',
  'dailymotion.com', 'netflix.com', 'hulu.com', 'disneyplus.com',
  'hbomax.com', 'primevideo.com', 'peacocktv.com', 'crunchyroll.com'
]
const WATCH_EXTENSIONS = ['.mp4', '.webm', '.mov', '.avi', '.mkv', '.m4v', '.wmv', '.flv']

const LISTEN_DOMAINS = [
  'spotify.com', 'open.spotify.com', 'soundcloud.com', 'music.apple.com',
  'bandcamp.com', 'mixcloud.com', 'audiomack.com', 'deezer.com',
  'tidal.com', 'pandora.com', 'audible.com', 'podcasts.apple.com'
]
const LISTEN_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.flac', '.aac', '.ogg', '.wma', '.aiff']

const LOOK_DOMAINS = [
  'pinterest.com', 'tumblr.com', 'flickr.com', 'instagram.com',
  'unsplash.com', 'pexels.com', 'dribbble.com', 'behance.net',
  'deviantart.com', '500px.com', 'artstation.com', 'imgur.com'
]
const LOOK_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp', '.ico', '.tiff', '.heic']

const READ_DOMAINS = [
  'substack.com', 'medium.com', 'wikipedia.org', 'nytimes.com',
  'washingtonpost.com', 'theguardian.com', 'bbc.com', 'cnn.com',
  'reuters.com', 'apnews.com', 'newyorker.com', 'theatlantic.com',
  'wired.com', 'arstechnica.com', 'theverge.com', 'vice.com',
  'vox.com', 'slate.com', 'salon.com', 'businessinsider.com',
  'forbes.com', 'bloomberg.com', 'ft.com', 'economist.com',
  'news.ycombinator.com', 'reddit.com', 'quora.com'
]
const READ_EXTENSIONS = ['.pdf', '.doc', '.docx', '.txt', '.rtf', '.epub', '.mobi']

/**
 * Get the media type for a URL
 * Returns: 'watch' | 'listen' | 'look' | 'read' | null
 */
export function getMediaType(url: string | null, domain: string | null): string | null {
  if (!url && !domain) return null
  
  const lowerUrl = (url || '').toLowerCase()
  const lowerDomain = (domain || '').toLowerCase()
  
  // Check by file extension first (most specific)
  for (const ext of WATCH_EXTENSIONS) {
    if (lowerUrl.endsWith(ext) || lowerUrl.includes(ext + '?')) return 'watch'
  }
  for (const ext of LISTEN_EXTENSIONS) {
    if (lowerUrl.endsWith(ext) || lowerUrl.includes(ext + '?')) return 'listen'
  }
  for (const ext of LOOK_EXTENSIONS) {
    if (lowerUrl.endsWith(ext) || lowerUrl.includes(ext + '?')) return 'look'
  }
  for (const ext of READ_EXTENSIONS) {
    if (lowerUrl.endsWith(ext) || lowerUrl.includes(ext + '?')) return 'read'
  }
  
  // Check by domain
  for (const d of WATCH_DOMAINS) {
    if (lowerDomain.includes(d) || lowerUrl.includes(d)) return 'watch'
  }
  for (const d of LISTEN_DOMAINS) {
    if (lowerDomain.includes(d) || lowerUrl.includes(d)) return 'listen'
  }
  for (const d of LOOK_DOMAINS) {
    if (lowerDomain.includes(d) || lowerUrl.includes(d)) return 'look'
  }
  for (const d of READ_DOMAINS) {
    if (lowerDomain.includes(d) || lowerUrl.includes(d)) return 'read'
  }
  
  return null
}

/**
 * Check if URL matches a specific media type
 */
export function matchesMediaType(url: string | null, domain: string | null, mediaType: string): boolean {
  return getMediaType(url, domain) === mediaType
}
