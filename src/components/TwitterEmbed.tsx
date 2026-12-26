'use client'

import React, { useEffect, useRef, useState, useCallback } from 'react'

// Track if Twitter widgets script is loaded globally
let twitterScriptLoaded = false
let twitterScriptLoading = false
const scriptLoadCallbacks: (() => void)[] = []

// Declare twttr on window
declare global {
  interface Window {
    twttr?: {
      widgets: {
        load: (element?: HTMLElement) => Promise<void>
        createTweet: (
          tweetId: string,
          targetEl: HTMLElement,
          options?: {
            theme?: 'light' | 'dark'
            align?: 'left' | 'center' | 'right'
            conversation?: 'none' | 'all'
            cards?: 'hidden' | 'visible'
            width?: number
            dnt?: boolean
          }
        ) => Promise<HTMLElement | undefined>
      }
      ready: (callback: (twttr: Window['twttr']) => void) => void
    }
  }
}

function loadTwitterScript(): Promise<void> {
  return new Promise((resolve) => {
    if (twitterScriptLoaded && window.twttr) {
      resolve()
      return
    }

    if (twitterScriptLoading) {
      scriptLoadCallbacks.push(resolve)
      return
    }

    twitterScriptLoading = true
    const script = document.createElement('script')
    script.src = 'https://platform.twitter.com/widgets.js'
    script.async = true
    script.charset = 'utf-8'
    
    script.onload = () => {
      twitterScriptLoaded = true
      twitterScriptLoading = false
      // Wait for twttr to be ready
      if (window.twttr) {
        window.twttr.ready(() => {
          resolve()
          scriptLoadCallbacks.forEach(cb => cb())
          scriptLoadCallbacks.length = 0
        })
      } else {
        resolve()
        scriptLoadCallbacks.forEach(cb => cb())
        scriptLoadCallbacks.length = 0
      }
    }
    
    script.onerror = () => {
      twitterScriptLoading = false
      resolve() // Resolve anyway, fallback will show
      scriptLoadCallbacks.forEach(cb => cb())
      scriptLoadCallbacks.length = 0
    }
    
    document.head.appendChild(script)
  })
}

// Extract tweet ID from URL
function extractTweetId(url: string): string | null {
  const match = url.match(/\/status\/(\d+)/)
  return match ? match[1] : null
}

interface TwitterEmbedProps {
  url: string
  fallbackText?: string
  username?: string
  onClick?: () => void
}

export default function TwitterEmbed({ url, fallbackText, username, onClick }: TwitterEmbedProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'success' | 'fallback'>('loading')
  const [mounted, setMounted] = useState(false)
  const tweetId = extractTweetId(url)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!mounted || !tweetId || !containerRef.current) return

    let cancelled = false
    const timeoutId = setTimeout(() => {
      if (!cancelled && status === 'loading') {
        setStatus('fallback')
      }
    }, 5000) // 5 second timeout

    const loadTweet = async () => {
      try {
        await loadTwitterScript()
        
        if (cancelled || !containerRef.current || !window.twttr) {
          if (!cancelled) setStatus('fallback')
          return
        }

        // Clear container first
        containerRef.current.innerHTML = ''
        
        const el = await window.twttr.widgets.createTweet(tweetId, containerRef.current, {
          theme: 'light',
          align: 'center',
          conversation: 'none',
          dnt: true
        })

        if (cancelled) return

        if (el) {
          setStatus('success')
        } else {
          setStatus('fallback')
        }
      } catch {
        if (!cancelled) setStatus('fallback')
      }
    }

    loadTweet()

    return () => {
      cancelled = true
      clearTimeout(timeoutId)
    }
  }, [mounted, tweetId, status])

  // Fallback styled quote - with 16:9 aspect ratio hero area
  if (status === 'fallback' || !tweetId) {
    return (
      <>
        {/* Hero area with 16:9 aspect ratio */}
        <div 
          style={{ 
            position: 'relative',
            width: '100%',
            paddingTop: '56.25%', // 16:9 aspect ratio
            background: 'linear-gradient(135deg, #15202b 0%, #1a1a2e 50%, #0f0f23 100%)',
            overflow: 'hidden',
            cursor: 'pointer'
          }}
          onClick={onClick}
        >
          {/* Quote content centered */}
          <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            padding: '24px 28px'
          }}>
            <div style={{ 
              borderLeft: '3px solid rgba(255,255,255,0.3)',
              paddingLeft: '16px'
            }}>
              <div style={{
                fontFamily: "'Inter', sans-serif",
                fontSize: '14px',
                lineHeight: 1.5,
                color: '#fff',
                fontStyle: 'italic',
                display: '-webkit-box',
                WebkitLineClamp: 4,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden'
              }}>
                {fallbackText || 'link processing... view on x →'}
              </div>
              {username && (
                <div style={{
                  marginTop: '12px',
                  fontFamily: "'Inter', sans-serif",
                  fontSize: '11px',
                  color: '#fff',
                  opacity: 0.6
                }}>
                  — @{username}
                </div>
              )}
            </div>
          </div>
          
          {/* X logo watermark */}
          <div style={{
            position: 'absolute',
            bottom: '12px',
            right: '12px',
            opacity: 0.15
          }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
            </svg>
          </div>
        </div>
        
        {/* Title bar at bottom */}
        <div style={{
          padding: '10px 12px',
          borderTop: '1px solid color-mix(in srgb, var(--c2) 6%, transparent)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <div style={{
            width: '20px',
            height: '20px',
            backgroundColor: '#000',
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="#fff">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
            </svg>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <span style={{ 
              fontFamily: "'PP Neue Montreal', sans-serif", 
              fontSize: '13px', 
              fontWeight: 600, 
              color: 'var(--c2)', 
              lineHeight: 1.35,
              display: 'block',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}>
              {username ? `@${username}` : 'Tweet'}
            </span>
            <span style={{
              fontFamily: "'PP Neue Montreal', sans-serif",
              fontSize: '11px',
              color: 'var(--c2)',
              opacity: 0.6,
              display: 'block'
            }}>
              x.com
            </span>
          </div>
        </div>
      </>
    )
  }

  return (
    <div 
      style={{ 
        minHeight: status === 'loading' ? '200px' : 'auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: onClick ? 'pointer' : 'default'
      }}
      onClick={onClick}
    >
      {status === 'loading' && (
        <div style={{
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
          <span style={{ fontSize: '11px', fontFamily: "'PP Neue Montreal', sans-serif" }}>
            Loading tweet...
          </span>
        </div>
      )}
      <div 
        ref={containerRef} 
        style={{ 
          width: '100%',
          display: status === 'loading' ? 'none' : 'block'
        }} 
      />
      <style jsx global>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  )
}

