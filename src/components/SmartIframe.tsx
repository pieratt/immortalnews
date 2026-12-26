'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'

interface SmartIframeProps {
  url: string
  domain?: string | null
  title?: string | null
  description?: string | null
  image1?: string | null  // OG/Twitter Card image to show when iframe is blocked
  height?: number
  onIframeBlocked?: (domain: string) => void
}

// Maximum height for portrait images (like Instagram stories)
const MAX_IMAGE_HEIGHT = 500

/**
 * Get Spotify embed URL from any Spotify URL
 * Works for tracks, albums, playlists, artists, episodes, shows
 */
function getSpotifyEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (!parsed.hostname.includes('spotify.com')) return null
    
    // Extract type and ID from path like /track/xxx, /album/xxx, etc.
    const pathMatch = parsed.pathname.match(/^\/(track|album|playlist|artist|episode|show)\/([a-zA-Z0-9]+)/)
    if (pathMatch) {
      const [, type, id] = pathMatch
      return `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`
    }
    return null
  } catch {
    return null
  }
}

/**
 * Check if URL is a Spotify URL
 */
function isSpotifyUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.hostname.includes('spotify.com')
  } catch {
    return false
  }
}

/**
 * Get Instagram embed URL from post/reel URL
 * Instagram embeds don't require API auth when using their embed endpoint
 */
function getInstagramEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (!parsed.hostname.includes('instagram.com')) return null
    
    // Match /p/{shortcode} or /reel/{shortcode}
    const postMatch = parsed.pathname.match(/^\/(p|reel)\/([a-zA-Z0-9_-]+)/)
    if (postMatch) {
      const [, type, shortcode] = postMatch
      return `https://www.instagram.com/${type}/${shortcode}/embed/`
    }
    return null
  } catch {
    return null
  }
}

/**
 * Check if URL is an Instagram post/reel URL
 */
function isInstagramPostUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.hostname.includes('instagram.com') && 
           (parsed.pathname.includes('/p/') || parsed.pathname.includes('/reel/'))
  } catch {
    return false
  }
}

// Trusted domains that we KNOW are safe to iframe
// These skip the server-side check and go straight to iframe rendering
// NOTE: Many news sites block iframes via X-Frame-Options or CSP
const TRUSTED_IFRAME_DOMAINS = new Set([
  // Reference / Wikimedia (confirmed working)
  'wikipedia.org',
  'wiktionary.org',
  'wikimedia.org',
  'archive.org',
  'gutenberg.org',
  // Dev / Tech docs (usually allow iframes)
  'developer.mozilla.org',
  'docs.python.org',
  'docs.rs',
])

// Domains known to block iframes - skip iframe attempt entirely
// This avoids the 4-second timeout and shows OG image immediately
const KNOWN_BLOCKED_DOMAINS = new Set([
  // E-commerce
  'amazon.com', 'ebay.com', 'etsy.com', 'shopify.com', 'uniqlo.com',
  // Social media (instagram.com removed - we use embed player)
  'facebook.com', 'twitter.com', 'x.com', 'linkedin.com', 'tiktok.com',
  // News
  'nytimes.com', 'wsj.com', 'washingtonpost.com', 'cnn.com', 'bbc.com', 'bbc.co.uk',
  'theguardian.com', 'reuters.com', 'apnews.com', 'npr.org', 'cbc.ca',
  'espn.com', 'foxnews.com', 'nbcnews.com', 'abcnews.go.com',
  // Tech
  'github.com', 'gitlab.com', 'stackoverflow.com', 'medium.com', 'substack.com',
  'reddit.com', 'discord.com', 'slack.com', 'notion.so',
  // Misc
  'allrecipes.com', 'yelp.com', 'tripadvisor.com', 'airbnb.com',
  'pinterest.com', 'soundcloud.com', 'vimeo.com',
  // Note: spotify.com removed - we use their embed player now
])

// Check if domain is known to block iframes
function isKnownBlockedDomain(domain: string): boolean {
  const normalized = domain.replace(/^www\./, '').toLowerCase()
  if (KNOWN_BLOCKED_DOMAINS.has(normalized)) return true
  for (const blocked of KNOWN_BLOCKED_DOMAINS) {
    if (normalized.endsWith(`.${blocked}`)) return true
  }
  return false
}

// Check if a domain is in our trusted list
function isTrustedDomain(domain: string): boolean {
  const normalized = domain.replace(/^www\./, '').toLowerCase()
  // Check exact match
  if (TRUSTED_IFRAME_DOMAINS.has(normalized)) return true
  // Check if it's a subdomain of a trusted domain
  for (const trusted of TRUSTED_IFRAME_DOMAINS) {
    if (normalized.endsWith(`.${trusted}`)) return true
  }
  return false
}

// In-memory cache to avoid repeated API calls during session
const iframeCache = new Map<string, boolean>()

export function SmartIframe({ 
  url, 
  domain, 
  title, 
  description,
  image1,
  height = 200,
  onIframeBlocked 
}: SmartIframeProps) {
  const normalizedDomain = domain?.replace(/^www\./, '') || 
    (() => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' } })()
  
  // Determine initial status: if we have an OG image and domain is known to block, skip iframe
  const shouldSkipIframe = image1 && isKnownBlockedDomain(normalizedDomain)
  
  const [status, setStatus] = useState<'loading' | 'success' | 'blocked'>(
    shouldSkipIframe ? 'blocked' : 'loading'
  )
  const [checkedServer, setCheckedServer] = useState(shouldSkipIframe)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)
  
  // Check server-side cache first, but skip for trusted or known-blocked domains
  useEffect(() => {
    // If we already decided to skip iframe, don't check
    if (shouldSkipIframe) return
    
    // Trusted domains go straight to iframe rendering
    if (isTrustedDomain(normalizedDomain)) {
      iframeCache.set(normalizedDomain, true)
      setCheckedServer(true)
      return
    }
    
    // Known blocked domains without OG images - mark as blocked immediately
    if (isKnownBlockedDomain(normalizedDomain)) {
      iframeCache.set(normalizedDomain, false)
      setStatus('blocked')
      setCheckedServer(true)
      return
    }
    
    // Check in-memory cache - but only trust positive (allows) results
    // Negative results might be stale, so always re-verify with server
    if (iframeCache.has(normalizedDomain) && iframeCache.get(normalizedDomain) === true) {
      setCheckedServer(true)
      return
    }
    
    // Check server API
    const checkServer = async () => {
      try {
        const response = await fetch(`/api/iframe-check?url=${encodeURIComponent(url)}`)
        if (response.ok) {
          const data = await response.json()
          iframeCache.set(normalizedDomain, data.allowsIframe)
          if (!data.allowsIframe) {
            setStatus('blocked')
            onIframeBlocked?.(normalizedDomain)
          }
        }
      } catch {
        // If API fails, continue with iframe attempt
      }
      setCheckedServer(true)
    }
    
    checkServer()
  }, [url, normalizedDomain, onIframeBlocked, shouldSkipIframe])
  
  // Set up iframe load detection
  useEffect(() => {
    if (!checkedServer || status === 'blocked') return
    
    const iframe = iframeRef.current
    if (!iframe) return
    
    // Set a timeout - if nothing loads in 4 seconds, assume blocked
    timeoutRef.current = setTimeout(() => {
      // If still loading after timeout, check if iframe has content
      // This is a heuristic - we can't directly access cross-origin iframe content
      if (status === 'loading') {
        // Try to detect if the iframe loaded something
        try {
          // This will throw if cross-origin (expected for most cases)
          const doc = iframe.contentDocument
          if (doc && doc.body && doc.body.innerHTML === '') {
            // Empty body often means blocked
            handleBlocked()
          } else if (doc) {
            setStatus('success')
          }
        } catch {
          // Cross-origin - we assume it loaded something
          // If X-Frame-Options blocked it, the iframe would be blank
          // We'll use a visual check approach
          setStatus('success')
        }
      }
    }, 4000)
    
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [checkedServer, status])
  
  const handleBlocked = useCallback(() => {
    setStatus('blocked')
    iframeCache.set(normalizedDomain, false)
    
    // Report to server so it learns
    fetch('/api/iframe-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain: normalizedDomain, allowsIframe: false })
    }).catch(() => {})
    
    onIframeBlocked?.(normalizedDomain)
  }, [normalizedDomain, onIframeBlocked])
  
  const handleLoad = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    
    // iframe loaded - could still be blocked (shows blank page)
    // We'll mark as success but the user might see a blank iframe
    // Future improvement: use a service worker to intercept and check
    if (status === 'loading') {
      setStatus('success')
      iframeCache.set(normalizedDomain, true)
    }
  }, [status, normalizedDomain])
  
  const handleError = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    handleBlocked()
  }, [handleBlocked])
  
  // Special handling for Spotify - show playable embed
  const spotifyEmbedUrl = isSpotifyUrl(url) ? getSpotifyEmbedUrl(url) : null
  if (spotifyEmbedUrl) {
    // Determine embed height based on content type
    // Tracks/episodes are compact (152px), albums/playlists/artists are taller (352px)
    const isCompact = url.includes('/track/') || url.includes('/episode/')
    const embedHeight = isCompact ? 152 : 352
    
    return (
      <div style={{
        width: '100%',
        backgroundColor: '#000',
        borderRadius: '12px',
        overflow: 'hidden'
      }}>
        <iframe
          src={spotifyEmbedUrl}
          width="100%"
          height={embedHeight}
          frameBorder="0"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          style={{ border: 'none' }}
        />
      </div>
    )
  }
  
  // Special handling for Instagram posts/reels - show clean preview without chrome
  // Display as a centered, proportional image/video preview (like Twitter does)
  if (isInstagramPostUrl(url) && image1) {
    const isReel = url.includes('/reel/')
    
    return (
      <div style={{
        width: '100%',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'color-mix(in srgb, var(--c2) 3%, var(--c1))',
        padding: '12px'
      }}>
        <div style={{
          position: 'relative',
          maxWidth: '280px',  // Constrain width for portrait content
          width: '100%',
          borderRadius: '12px',
          overflow: 'hidden',
          backgroundColor: '#000',
          boxShadow: '0 4px 12px rgba(0,0,0,0.2)'
        }}>
          <img
            src={image1}
            alt={title || 'Instagram post'}
            style={{
              width: '100%',
              height: 'auto',
              display: 'block',
              maxHeight: '380px',
              objectFit: 'contain'
            }}
            loading="lazy"
          />
          {/* Play button overlay for reels/videos */}
          {isReel && (
            <div style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              backgroundColor: 'rgba(0,0,0,0.6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none'
            }}>
              <svg 
                width="20" 
                height="20" 
                viewBox="0 0 24 24" 
                fill="white"
                style={{ marginLeft: '2px' }}
              >
                <path d="M8 5v14l11-7z"/>
              </svg>
            </div>
          )}
        </div>
      </div>
    )
  }
  
  // Render blocked state - show OG image if available, otherwise text card
  // Note: Title bar is rendered by FlatURLFeed's renderCardFooter
  if (status === 'blocked') {
    // If we have an OG/Twitter Card image, show that as the hero
    if (image1) {
      return (
        <div style={{
          width: '100%',
          backgroundColor: 'color-mix(in srgb, var(--c2) 5%, transparent)',
          maxHeight: `${MAX_IMAGE_HEIGHT}px`,
          overflow: 'hidden'
        }}>
          <img
            src={image1}
            alt={title || 'Preview'}
            style={{
              width: '100%',
              height: 'auto',
              display: 'block',
              maxHeight: `${MAX_IMAGE_HEIGHT}px`,
              objectFit: 'cover',
              objectPosition: 'top center'
            }}
            loading="lazy"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none'
            }}
          />
        </div>
      )
    }
    
    // No OG image - show rich text card with title/description
    return (
      <div style={{
        position: 'relative',
        width: '100%',
        minHeight: '120px',
        backgroundColor: 'color-mix(in srgb, var(--c2) 4%, var(--c1))',
        overflow: 'hidden',
        background: `linear-gradient(135deg, 
          color-mix(in srgb, var(--c2) 3%, var(--c1)) 0%, 
          color-mix(in srgb, var(--c2) 8%, var(--c1)) 100%)`,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '24px',
        textAlign: 'center'
      }}>
          {/* Favicon */}
          <img 
            src={`https://www.google.com/s2/favicons?domain=${normalizedDomain}&sz=128`}
            alt=""
            style={{ 
              width: '40px', 
              height: '40px', 
              borderRadius: '8px',
              marginBottom: '12px',
              opacity: 0.9
            }}
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
          />
          
          {/* Title - larger when there's no description */}
          <div style={{
            fontFamily: "'Inter', sans-serif",
            fontSize: description ? '15px' : '18px',
            fontWeight: 600,
            color: 'var(--c2)',
            lineHeight: 1.3,
            maxWidth: '90%',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            marginBottom: description ? '8px' : '0'
          }}>
            {title || normalizedDomain}
          </div>
          
          {/* Description - show prominently */}
          {description && (
            <div style={{
              fontFamily: "'PP Neue Montreal', sans-serif",
              fontSize: '13px',
              color: 'var(--c2)',
              opacity: 0.7,
              lineHeight: 1.45,
              maxWidth: '85%',
              display: '-webkit-box',
              WebkitLineClamp: 3,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden'
            }}>
              {description}
            </div>
          )}
      </div>
    )
  }
  
  // Render loading or success state - show iframe
  // Note: Title bar is rendered by FlatURLFeed's renderCardFooter
  return (
    <>
      {/* Iframe container - fixed height for consistent cards */}
      <div style={{ 
        position: 'relative',
        width: '100%',
        height: '200px',
        overflow: 'hidden',
        backgroundColor: status === 'loading' ? 'color-mix(in srgb, var(--c2) 3%, transparent)' : '#fff'
      }}>
        {status === 'loading' && (
          <div style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
            color: 'var(--c2)',
            opacity: 0.3
          }}>
            <svg 
              width="24" 
              height="24" 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2"
              style={{ animation: 'spin 1s linear infinite' }}
            >
              <circle cx="12" cy="12" r="10" strokeDasharray="32" strokeDashoffset="10" />
            </svg>
            <span style={{ fontSize: '11px', fontFamily: "'Inter', sans-serif" }}>
              Loading preview...
            </span>
          </div>
        )}
        
        <iframe
          ref={iframeRef}
          src={url}
          title={title || 'Page preview'}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '166.67%',  // Scale up then down for better rendering
            height: '333px',   // ~1.67x the 200px container
            border: 'none',
            pointerEvents: 'none',
            transform: 'scale(0.6)',
            transformOrigin: 'top left',
            opacity: status === 'loading' ? 0.3 : 1,
            transition: 'opacity 0.3s ease'
          }}
          sandbox="allow-scripts allow-same-origin"
          loading="lazy"
          onLoad={handleLoad}
          onError={handleError}
        />
        
        {/* Overlay to prevent interaction */}
        <div 
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            cursor: 'pointer'
          }}
        />
      </div>
      
      <style jsx global>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </>
  )
}

export default SmartIframe

