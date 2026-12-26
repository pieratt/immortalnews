/**
 * Primer citation hygiene: keep X/Twitter scrapers out of search results
 * and strip them from generated HTML when the model cites them anyway.
 */

/** Domains passed to Anthropic web_search `blocked_domains` (bare hostnames). */
export const RESEARCH_WEB_SEARCH_BLOCKED_DOMAINS = [
  'twstalker.com',
  'www.twstalker.com',
  'instalker.org',
  'www.instalker.org',
  'instalker.com',
  'nitter.net',
  'nitter.it',
  'nitter.privacydev.net',
  'xcancel.com',
  'www.xcancel.com',
  'sotwe.com',
  'www.sotwe.com',
  'tweeterid.com',
  'twittervideodownloader.com',
  'ssstwitter.com',
  'twidown.com',
  'twittersaver.com',
] as const

const SCRAPER_HOST_RE =
  /(?:^|\.)(?:twstalker\.com|instalker\.(?:org|com)|nitter\.[a-z0-9.-]+|xcancel\.com|sotwe\.com|tweeterid\.com|ssstwitter\.com|twittervideodownloader\.com|twidown\.com|twittersaver\.com|fxtwitter\.com|vxtwitter\.com|fixupx\.com)$/i

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
}

export function isResearchScraperUrl(url: string): boolean {
  const host = hostOf(url)
  if (!host) return false
  return SCRAPER_HOST_RE.test(host)
}

/** Prefer a durable x.com status URL when the scraper path still carries handle + id. */
export function rewriteScraperTweetUrl(url: string): string | null {
  if (!isResearchScraperUrl(url)) return null
  try {
    const parsed = new URL(url)
    const match = parsed.pathname.match(/\/([A-Za-z0-9_]{1,15})\/status\/(\d+)/i)
    if (!match) return null
    return `https://x.com/${match[1]}/status/${match[2]}`
  } catch {
    return null
  }
}

/**
 * Rewrite scraper tweet links to x.com when possible; unwrap remaining
 * scraper hrefs to plain text so TwStalker never ships in the Audit table.
 */
export function scrubResearchScraperLinks(html: string): string {
  if (!html) return html
  return html.replace(
    /<a\b([^>]*?)\bhref=(["'])(https?:\/\/[^"']+)\2([^>]*)>([\s\S]*?)<\/a>/gi,
    (full, pre, quote, href, post, inner) => {
      if (!isResearchScraperUrl(href)) return full
      const rewritten = rewriteScraperTweetUrl(href)
      if (rewritten) {
        return `<a${pre}href=${quote}${rewritten}${quote}${post}>${inner}</a>`
      }
      // Drop the link; keep visible label (often already the quote/title).
      return inner
    },
  )
}
