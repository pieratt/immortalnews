export interface ParsedPrompt {
  urls: string[]
  mentions: string[]
  hashtags: string[]
  comment: string | null
  urlFirst: boolean  // true if URL appears before any text in the input
}

/**
 * Parses user input to extract URLs, @username mentions, #hashtags, and comment text
 * 
 * Format:
 * - All valid URLs are extracted in order
 * - @username mentions are extracted from anywhere in the text
 * - #hashtags are extracted from anywhere in the text
 * - Remaining text (after removing URLs and hashtags) becomes the comment
 * 
 * @param rawText - The raw user input
 * @returns Object with URLs, mentions, hashtags, and comment text
 */
export function parsePrompt(rawText: string): ParsedPrompt {
  if (!rawText || typeof rawText !== 'string') {
    return { urls: [], mentions: [], hashtags: [], comment: null, urlFirst: false }
  }

  const urls: string[] = []
  const mentions: string[] = []
  const hashtags: string[] = []

  // Extract @username mentions from the entire text
  const mentionRegex = /@([a-z0-9_-]+)/gi
  const allMatches = rawText.matchAll(mentionRegex)
  for (const match of allMatches) {
    const username = match[1].toLowerCase()
    if (!mentions.includes(username)) {
      mentions.push(username)
    }
  }

  // Extract hashtags (e.g., #god, #text, #small)
  const tagRegex = /#([a-z0-9_-]+)/gi
  for (const match of rawText.matchAll(tagRegex)) {
    const tag = match[1].toLowerCase()
    if (!hashtags.includes(tag)) hashtags.push(tag)
  }

  // Image markdown stays in the comment. Its URL is the picture, not a link embed,
  // and pulling the URL out used to leave a bare `![image]()` behind.
  const imageMarkdown: string[] = []
  const shielded = rawText.replace(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g, full => {
    const token = `\u0000IMG${imageMarkdown.length}\u0000`
    imageMarkdown.push(full)
    return token
  })

  // Extract URLs anywhere in the text, even if hashtags or words are on the same line
  // Match http/https followed by non-whitespace. We'll trim common trailing punctuation.
  const urlRegex = /\b((?:https?:\/\/)?(?:www\.)?[a-z0-9.-]+\.[a-z]{2,}(?:\/[\w\-._~:/?#[\]@!$&'()*+,;=%]*)?)\b/gi
  const rawUrlMatches: { text: string; index: number }[] = []
  for (const match of shielded.matchAll(urlRegex)) {
    const raw = trimTrailingPunctuation(match[0])
    rawUrlMatches.push({ text: match[0], index: match.index! }) // Keep original for removal
    if (isValidURL(raw)) {
      urls.push(canonicalizeURL(raw))
    }
  }

  // Determine if URL comes first: check if any non-whitespace text appears before the first URL
  let urlFirst = false
  if (rawUrlMatches.length > 0) {
    const firstUrlIndex = rawUrlMatches[0].index
    const textBeforeUrl = shielded.substring(0, firstUrlIndex).trim()
    // URL is first if there's no meaningful text before it (excluding mentions/hashtags)
    const textWithoutMentionsHashtags = textBeforeUrl
      .replace(/@[a-z0-9_-]+/gi, '')
      .replace(/#[a-z0-9_-]+/gi, '')
      .trim()
    urlFirst = textWithoutMentionsHashtags.length === 0
  }

  // Extract comment by removing URLs and hashtags from text
  let commentText = shielded

  // Remove URLs (use raw matches to catch the original text)
  for (const { text: rawUrl } of rawUrlMatches) {
    commentText = commentText.replace(rawUrl, '')
  }

  commentText = commentText.replace(/\u0000IMG(\d+)\u0000/g, (_, index) => imageMarkdown[Number(index)] || '')
  commentText = commentText.replace(/!\[[^\]]*\]\(\s*\)/g, '')

  // Remove hashtags
  commentText = commentText.replace(/#[a-z0-9_-]+/gi, '')

  // Remove any orphaned slashes that may have been left from URL parsing
  // This handles cases where a trailing "/" was separated from the URL
  commentText = commentText.replace(/^\s*\/\s*$/g, '') // Just a slash
  commentText = commentText.replace(/^\s*\/\s+/g, '') // Slash at start
  commentText = commentText.replace(/\s+\/\s*$/g, '') // Slash at end
  commentText = commentText.replace(/\s+\/\s+/g, ' ') // Slash surrounded by spaces

  // Keep paragraph breaks; only collapse runs of spaces/tabs on a line.
  commentText = commentText
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  const comment = commentText || null

  return { urls, mentions, hashtags, comment, urlFirst }
}

/**
 * Validates if a string is a valid URL
 */
function isValidURL(str: string): boolean {
  // Accept http(s) URLs and bare domains like example.com or www.example.com/foo
  try {
    // Prepend https:// if missing a scheme but looks like a domain
    const hasScheme = /^([a-z][a-z0-9+.-]*:)?\/\//i.test(str)
    const candidate = hasScheme ? str : `https://${str}`
    const url = new URL(candidate)
    const validProtocols = ['http:', 'https:']
    // Basic domain check
    const domainLike = /\./.test(url.hostname)
    return validProtocols.includes(url.protocol) && domainLike
  } catch {
    return false
  }
}

/**
 * Canonicalizes a URL by:
 * - Converting to lowercase hostname
 * - Removing common tracking parameters
 * - Ensuring https protocol for common domains
 * - Removing trailing slashes from pathname (except for root)
 */
function canonicalizeURL(url: string): string {
  try {
    const hasScheme = /^([a-z][a-z0-9+.-]*:)?\/\//i.test(url)
    const parsed = new URL(hasScheme ? url : `https://${url}`)
    
    // Convert hostname to lowercase
    parsed.hostname = parsed.hostname.toLowerCase()
    
    // Remove common tracking parameters
    const trackingParams = [
      'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
      'fbclid', 'gclid', 'ref', 'source'
    ]
    
    trackingParams.forEach(param => {
      parsed.searchParams.delete(param)
    })
    
    // Ensure https for common domains, and prefer https by default
    if (parsed.protocol === 'http:' && isCommonSecureDomain(parsed.hostname)) parsed.protocol = 'https:'
    
    let result = parsed.toString()
    
    // Remove trailing slash if it's just the root path (URL constructor adds it automatically)
    if (result.endsWith('/') && parsed.pathname === '/' && !parsed.search && !parsed.hash) {
      result = result.slice(0, -1)
    }
    
    return result
  } catch {
    // If canonicalization fails, return original
    try {
      // Last resort: if it looks like a bare domain, return with https
      if (/^[a-z0-9.-]+(\.[a-z]{2,})+(?:\/[^\s]*)?$/i.test(url)) return `https://${url}`
    } catch {}
    return url
  }
}

/**
 * Check if domain commonly supports HTTPS
 */
function isCommonSecureDomain(hostname: string): boolean {
  const secureDomains = [
    'github.com', 'youtube.com', 'twitter.com', 'facebook.com',
    'instagram.com', 'linkedin.com', 'reddit.com', 'stackoverflow.com',
    'medium.com', 'dev.to', 'vercel.com', 'netlify.com'
  ]
  
  return secureDomains.some(domain => 
    hostname === domain || hostname.endsWith(`.${domain}`)
  )
} 

// Remove trailing punctuation that is commonly typed around URLs in free text
function trimTrailingPunctuation(str: string): string {
  return str.replace(/[),.;]+$/g, '')
}
