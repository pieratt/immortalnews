'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useState, useEffect, useCallback } from 'react'
import { useSavedURLsContext } from '@/contexts/SavedURLsContext'
import AddTabsModal from './AddTabsModal'
import ColorPicker from './ColorPicker'
import SignInModal from './SignInModal'
// ColorToggle removed

interface TopNavProps {
  bucket?: string
  currentUser?: { id: number; username: string; title: string | null; color1: string; color2: string; description?: string | null; website?: string | null; location?: string | null; avatarUrl?: string | null; headerUrl?: string | null }
  onAdded?: () => void
  onEdited?: () => void
  invertColors?: boolean
  /** Page title to show in center of nav (defaults to "WVRLD") */
  pageTitle?: string
  /** Home link target (forum uses `/forum`) */
  homeHref?: string
  /** Forum chrome: align nav to content column, hide WVRLD-only links */
  forumMode?: boolean
  /** Profile link base (forum uses `/forum/u`) */
  profileBase?: string
}

export function TopNav({
  bucket,
  currentUser,
  onAdded,
  onEdited,
  invertColors = false,
  pageTitle = 'WVRLD',
  homeHref = '/',
  forumMode = false,
  profileBase = '/u',
}: TopNavProps) {
  const pathname = usePathname()
  const { totalSaved } = useSavedURLsContext()
  const { data: session, status: sessionStatus } = useSession()
  const [urlInput, setUrlInput] = useState('')
  const [isPosting, setIsPosting] = useState(false)
  
  // Track which nav item is being hovered
  const [hoveredNav, setHoveredNav] = useState<string | null>(null)
  
  // Determine active route - check if pathname matches or starts with the route
  const isActive = (route: string) => {
    if (route === '/' || route === homeHref) {
      return pathname === route || (homeHref !== '/' && pathname.startsWith(homeHref))
    }
    return pathname === route || pathname.startsWith(route + '/')
  }
  
  // Fetch user/playlist data for edit functionality
  const [mutateUser, setMutateUser] = useState<(() => void) | null>(null)
  const [mutatePlaylist, setMutatePlaylist] = useState<(() => void) | null>(null)
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [pastedText, setPastedText] = useState<string | undefined>(undefined)

  // Global ⌘v paste listener - opens add modal with pasted content
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      // Don't intercept paste events in input/textarea elements
      const target = e.target as HTMLElement
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return

      const text = e.clipboardData?.getData('text/plain')?.trim()
      if (text) {
        e.preventDefault()
        setPastedText(text)
        setIsAddOpen(true)
      }
    }
    document.addEventListener('paste', handlePaste)
    return () => document.removeEventListener('paste', handlePaste)
  }, [])
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isSignInOpen, setIsSignInOpen] = useState(false)
  const [user, setUser] = useState<any>(null)
  const [playlistData, setPlaylistData] = useState<any>(null)
  const [loggedInUserProfile, setLoggedInUserProfile] = useState<any>(null)
  
  // Resolve logged-in profile for nav chrome (replaces deleted /api/admin/users)
  useEffect(() => {
    if (sessionStatus !== 'authenticated' || !session?.user) {
      setLoggedInUserProfile(null)
      return
    }
    fetch('/api/me', { credentials: 'include', cache: 'no-store' })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data?.authenticated && data.slug) {
          setLoggedInUserProfile({
            username: data.username,
            slug: data.slug,
            title: data.username,
            avatarUrl: data.avatarUrl,
          })
        } else {
          setLoggedInUserProfile(null)
        }
      })
      .catch(() => setLoggedInUserProfile(null))
  }, [session, sessionStatus])

  // Handle inline URL posting
  const handleInlinePost = async () => {
    if (!urlInput.trim() || isPosting) return
    
    setIsPosting(true)
    try {
      const profileSlug = loggedInUserProfile?.slug || loggedInUserProfile?.username || 'wvrld'
      
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ rawText: urlInput.trim() })
      })

      const data = await res.json()

      if (res.ok && (data?.success || data?.post)) {
        setUrlInput('')
        onAdded?.()
      }
    } catch (error) {
      console.error('Post error:', error)
    } finally {
      setIsPosting(false)
    }
  }

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleInlinePost()
    }
  }

  // Fetch user/playlist data if bucket is provided
  useEffect(() => {
    if (bucket) {
      const isPlaylistBucket = bucket.startsWith('p/')
      const isSiteBucket = bucket.startsWith('s/')
      if (isPlaylistBucket) {
        const playlistId = parseInt(bucket.replace('p/', ''))
        if (playlistId) {
          fetch(`/api/playlists/${playlistId}`)
            .then(res => res.json())
            .then(data => {
              setPlaylistData(data)
              // Create a mutate function for playlist
              setMutatePlaylist(() => () => {
                fetch(`/api/playlists/${playlistId}`)
                  .then(res => res.json())
                  .then(data => setPlaylistData(data))
                  .catch(() => {})
              })
            })
            .catch(() => {})
        }
      } else if (!isSiteBucket) {
        fetch(`/api/users/${bucket}`)
          .then(res => res.json())
          .then(data => {
            setUser(data)
            // Create a mutate function for user
            setMutateUser(() => () => {
              fetch(`/api/users/${bucket}`)
                .then(res => res.json())
                .then(data => setUser(data))
                .catch(() => {})
            })
          })
          .catch(() => {})
      }
    }
  }, [bucket])


  // Display text: show hovered nav label, or page title, defaulting to "WVRLD"
  const displayText = hoveredNav || pageTitle

  return (
    <>
      <nav style={{
        display: 'flex',
        alignItems: 'center',
        width: '100%',
        justifyContent: 'space-between'
      }}>
        {/* Left side: Nav emojis - fixed position, top-left */}
        <div 
          className={`top-nav-left${forumMode ? ' top-nav-forum-left' : ''}`}
          style={{ 
            position: 'fixed', 
            top: '0', 
            height: '28px',
            display: 'flex', 
            gap: '14px', 
            alignItems: 'center',
            zIndex: 1001,
            ...(forumMode ? { left: 'max(16px, calc(50% - 277.5px))' } : {}),
          }}
        >
          {/* Home - House icon */}
          <Link 
            href={homeHref} 
            className="nav-emoji-link" 
            style={{ 
              textDecoration: 'none',
              color: 'inherit', 
              opacity: isActive('/') ? 1 : 0.8,
              transition: 'opacity 0.15s ease',
              display: 'flex',
              alignItems: 'center'
            }}
            onMouseEnter={(e) => { 
              e.currentTarget.style.opacity = '1'
              setHoveredNav('Home')
            }}
            onMouseLeave={(e) => { 
              if (!isActive('/')) e.currentTarget.style.opacity = '0.8'
              setHoveredNav(null)
            }}
          >
            <svg width="13" height="13" viewBox="0 0 78.11 74.38" fill="currentColor" stroke="none">
              <path d="M78.11,29.04v43.24c0,1.16-.94,2.1-2.1,2.1h-24.75c-1.32,0-2.4-1.07-2.4-2.4v-25.86c0-1.47-1.19-2.66-2.66-2.66h-14.28c-1.47,0-2.66,1.19-2.66,2.66v25.86c0,1.32-1.07,2.4-2.4,2.4H2.1c-1.16,0-2.1-.94-2.1-2.1V27.97c0-1.03,.51-2,1.36-2.59L37.24,.55c1.09-.75,2.53-.74,3.6,.03l35.96,25.89c.82,.59,1.31,1.54,1.31,2.56Z"/>
            </svg>
          </Link>
          
          {!forumMode && (
          <Link 
            href="/saved" 
            className="nav-emoji-link" 
            style={{ 
              textDecoration: 'none',
              color: 'inherit', 
              opacity: isActive('/saved') ? 1 : 0.8,
              transition: 'opacity 0.15s ease',
              display: 'flex',
              alignItems: 'center'
            }}
            onMouseEnter={(e) => { 
              e.currentTarget.style.opacity = '1'
              setHoveredNav('Saved')
            }}
            onMouseLeave={(e) => { 
              if (!isActive('/saved')) e.currentTarget.style.opacity = '0.8'
              setHoveredNav(null)
            }}
          >
            <svg width="15" height="15" viewBox="0 0 81.32 77.5" fill="currentColor" stroke="none" style={{ transform: 'rotate(180deg)' }}>
              <path d="M41.61,16.56L63.86,.32c1.26-.92,2.95,.31,2.47,1.79l-8.57,26.18c-.22,.66,.02,1.39,.58,1.8l22.32,16.14c1.26,.91,.61,2.9-.94,2.9l-27.55-.06c-.7,0-1.31,.45-1.53,1.11l-8.46,26.22c-.48,1.48-2.57,1.48-3.05,0l-8.46-26.22c-.21-.66-.83-1.11-1.53-1.11l-27.55,.06c-1.55,0-2.2-1.99-.94-2.9L22.99,30.08c.56-.41,.8-1.13,.58-1.8L15,2.11c-.48-1.48,1.21-2.71,2.47-1.79l22.25,16.24c.56,.41,1.33,.41,1.89,0Z"/>
            </svg>
          </Link>
          )}

          {/* Add button - circle with + icon, shows "⌘V" helper text to the right on hover */}
          <button
            onClick={() => { setPastedText(undefined); setIsAddOpen(true) }}
            className="nav-emoji-link"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'inherit',
              opacity: 0.8,
              cursor: 'pointer',
              padding: 0,
              transition: 'opacity 0.15s ease',
              display: 'flex',
              alignItems: 'center',
              gap: '5px'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.opacity = '1'
              setHoveredNav('Add')
              const helper = e.currentTarget.querySelector('.cmd-v-helper') as HTMLElement
              if (helper) helper.style.opacity = '0.4'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.opacity = '0.8'
              setHoveredNav(null)
              const helper = e.currentTarget.querySelector('.cmd-v-helper') as HTMLElement
              if (helper) helper.style.opacity = '0'
            }}
          >
            <svg width="13" height="13" viewBox="0 0 74.92 74.92" fill="currentColor" stroke="none">
              <path d="M74.92,32.32v10.28c0,1.47-1.19,2.66-2.66,2.66h-25.84c-.64,0-1.16,.52-1.16,1.16v25.84c0,1.47-1.19,2.66-2.66,2.66h-10.28c-1.47,0-2.66-1.19-2.66-2.66v-25.84c0-.64-.52-1.16-1.16-1.16H2.66c-1.47,0-2.66-1.19-2.66-2.66v-10.28c0-1.47,1.19-2.66,2.66-2.66H28.5c.64,0,1.16-.52,1.16-1.16V2.66c0-1.47,1.19-2.66,2.66-2.66h10.28c1.47,0,2.66,1.19,2.66,2.66V28.5c0,.64,.52,1.16,1.16,1.16h25.84c1.47,0,2.66,1.19,2.66,2.66Z"/>
            </svg>
            <span
              className="cmd-v-helper"
              style={{
                fontFamily: "'Inter', sans-serif",
                fontSize: '10px',
                fontWeight: 400,
                opacity: 0,
                transition: 'opacity 0.15s ease',
                whiteSpace: 'nowrap',
                pointerEvents: 'none'
              }}
            >⌘v</span>
          </button>
        </div>
        
        {!forumMode && (
        <div 
          className="top-nav-center"
          style={{ 
            position: 'fixed', 
            top: '0', 
            left: '50%',
            transform: 'translateX(-50%)',
            height: '28px',
            display: 'flex', 
            alignItems: 'center',
            zIndex: 1001
          }}
        >
          <span 
            style={{ 
              fontFamily: "'Inter', sans-serif",
              fontSize: '11px',
              fontWeight: 400,
              opacity: 0.5,
              transition: 'opacity 0.15s ease',
              textTransform: 'lowercase'
            }}
          >
            {displayText}
          </span>
        </div>
        )}

        {/* Right side: edit, @username - fixed position */}
        <div 
          className={`top-nav-right${forumMode ? ' top-nav-forum-right' : ''}`}
          style={{ 
            position: 'fixed', 
            top: '0', 
            right: forumMode ? 'max(16px, calc(50% - 277.5px))' : '16px',
            height: '28px',
            display: 'flex', 
            gap: '12px', 
            alignItems: 'center',
            zIndex: 1001
          }}
        >
          {/* Edit button */}
          {(bucket || currentUser) && (
            <button 
              onClick={() => setIsEditOpen(true)} 
              className="type-tiny nav-link" 
              style={{ 
                background: 'transparent', 
                color: 'inherit', 
                opacity: 0.8, 
                border: 'none',
                cursor: 'pointer',
                padding: 0,
                transition: 'opacity 0.15s ease',
                textDecoration: 'none'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.opacity = '1' }}
              onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.8' }}
            >
              edit
            </button>
          )}
          {/* Login or username */}
          {sessionStatus === 'authenticated' && session?.user ? (
            <Link 
              href={loggedInUserProfile ? `${profileBase}/${loggedInUserProfile.slug || loggedInUserProfile.username}` : (forumMode ? '/forum' : '/')} 
              className="type-tiny nav-link" 
              style={{ 
                textDecoration: 'none', 
                color: 'inherit', 
                opacity: 0.8,
                transition: 'opacity 0.15s ease'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.opacity = '1' }}
              onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.8' }}
            >
              @{loggedInUserProfile?.username || session.user.email?.split('@')[0]}
            </Link>
          ) : (
            <button 
              onClick={() => setIsSignInOpen(true)} 
              className="type-tiny nav-link" 
              style={{ 
                background: 'transparent', 
                color: 'inherit', 
                opacity: 0.8, 
                border: 'none',
                cursor: 'pointer',
                padding: 0,
                transition: 'opacity 0.15s ease',
                textDecoration: 'none'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.opacity = '1' }}
              onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.8' }}
            >
              login
            </button>
          )}
        </div>
      </nav>

      <AddTabsModal
        isOpen={isAddOpen}
        onClose={() => { setIsAddOpen(false); setPastedText(undefined) }}
        bucket={bucket || 'anonymous'}
        onAdded={onAdded}
        initialText={pastedText}
      />
      {bucket && user && !bucket.startsWith('p/') && (
        <ColorPicker
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          onSave={(c1, c2) => { mutateUser?.(); onEdited?.(); }}
          initialColor1={user.color1}
          initialColor2={user.color2}
          currentUser={{ id: user.id, username: user.username, title: user.title, color1: user.color1, color2: user.color2, description: user.description, website: (user as any).website, location: (user as any).location, avatarUrl: user.avatarUrl, headerUrl: (user as any).headerUrl }}
        />
      )}
      {bucket && playlistData && bucket.startsWith('p/') && (
        <ColorPicker
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          onSave={(c1, c2) => { mutatePlaylist?.(); onEdited?.(); }}
          initialColor1={playlistData.color1}
          initialColor2={playlistData.color2}
          currentUser={{ id: playlistData.id, username: playlistData.username, title: playlistData.title, color1: playlistData.color1, color2: playlistData.color2, description: playlistData.description, website: playlistData.website, location: playlistData.location, avatarUrl: playlistData.avatarUrl, headerUrl: playlistData.headerUrl }}
          isPlaylist={true}
        />
      )}
      {!bucket && currentUser && (
        <ColorPicker
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          onSave={(c1, c2) => { onEdited?.(); }}
          initialColor1={currentUser.color1}
          initialColor2={currentUser.color2}
          currentUser={currentUser}
        />
      )}
      <SignInModal
        isOpen={isSignInOpen}
        onClose={() => setIsSignInOpen(false)}
      />
    </>
  )
}

