
'use client'

import React, { useEffect, useMemo, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useBrowserTabs, type BrowserTab } from '@/hooks/useBrowserTabs'

interface AddTabsModalProps {
  isOpen: boolean
  onClose: () => void
  bucket: string
  onAdded?: () => void
  /** Pre-fill the input text when the modal opens (e.g. from ⌘V paste) */
  initialText?: string
}

type ProfileOption = {
  id: number
  username: string
  title: string | null
  avatarUrl: string | null
  color1: string
  color2: string
  slug: string
}

// Unified item for the tab list (selected items at top, unselected below)
type TabItem = {
  id: string
  url: string
  title: string
  selected: boolean
  source: 'tab' | 'manual'
}

export default function AddTabsModal({ isOpen, onClose, bucket, onAdded, initialText }: AddTabsModalProps) {
  const [mounted, setMounted] = useState(false)
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [modalPosition, setModalPosition] = useState({ x: 0, y: 0 })
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  
  useEffect(() => {
    setMounted(true)
    let el = document.getElementById('wvrld-modal-root') as HTMLElement | null
    if (!el) {
      el = document.createElement('div')
      el.id = 'wvrld-modal-root'
      el.style.position = 'fixed'
      el.style.inset = '0'
      el.style.zIndex = '2147483647'
      el.style.pointerEvents = 'none'
      document.body.appendChild(el)
    }
    setPortalEl(el)
    return () => {
      // keep the root for reuse
    }
  }, [])

  // Toggle whether the invisible root intercepts clicks when modal is not open
  useEffect(() => {
    if (!portalEl) return
    portalEl.style.pointerEvents = isOpen ? 'auto' : 'none'
  }, [isOpen, portalEl])

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  const { tabs, loading, error, requestTabs, installed } = useBrowserTabs()
  
  // Unified input for comment + URLs (auto-detects URLs)
  const [inputText, setInputText] = useState('')
  
  // Unified list state: all tabs with selection state
  const [tabItems, setTabItems] = useState<TabItem[]>([])
  
  const [posting, setPosting] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [availableProfiles, setAvailableProfiles] = useState<ProfileOption[]>([])
  const [loadingProfiles, setLoadingProfiles] = useState(false)
  const [currentPostingProfile, setCurrentPostingProfile] = useState<ProfileOption | null>(null)
  const [showProfileDropdown, setShowProfileDropdown] = useState(false)
  const [userRole, setUserRole] = useState<string>('member')
  const dropdownRef = useRef<HTMLDivElement>(null)

  // When tabs load from extension, initialize tabItems
  useEffect(() => {
    if (tabs.length > 0) {
      setTabItems(prev => {
        // Keep existing manual items and selection state
        const existingByUrl = new Map(prev.map(item => [item.url, item]))
        
        const newItems: TabItem[] = tabs.map(t => {
          const existing = existingByUrl.get(t.url)
          return {
            id: `tab-${t.url}`,
            url: t.url,
            title: t.title || t.url,
            selected: existing?.selected ?? false,
            source: 'tab' as const
          }
        })
        
        // Add any manual items that aren't in tabs
        const manualItems = prev.filter(item => item.source === 'manual' && !tabs.some(t => t.url === item.url))
        
        return [...manualItems, ...newItems]
      })
    }
  }, [tabs])

  useEffect(() => {
    if (isOpen) {
      requestTabs()
      fetchAvailableProfiles()
      // Pre-fill input if initialText is provided (e.g. from ⌘V paste)
      if (initialText) {
        setInputText(initialText)
      }
    } else {
      setStatus(null)
      setPosting(false)
      setModalPosition({ x: 0, y: 0 })
      setSaveError(null)
      setInputText('')
      setTabItems([])
    }
  }, [isOpen, requestTabs, initialText])

  // Fetch profiles the current user has access to based on role
  const fetchAvailableProfiles = async () => {
    setLoadingProfiles(true)
    try {
      const response = await fetch('/api/auth/session', {
        credentials: 'include',
        cache: 'no-store'
      })
      const session = await response.json()
      
      if (!session?.user?.email) {
        console.log('📋 Add Modal - Not logged in, using bucket:', bucket)
        setAvailableProfiles([])
        setLoadingProfiles(false)
        return
      }
      
      console.log('📋 Add Modal - Logged in as:', session.user.email)

      // Get user data including role
      const email = session.user.email.trim().toLowerCase()
      const userLookupResponse = await fetch(`/api/users?email=${encodeURIComponent(email)}`, {
        credentials: 'include'
      })
      
      if (!userLookupResponse.ok) {
        console.error('📋 Add Modal - Failed to lookup user:', userLookupResponse.status)
        setAvailableProfiles([])
        setLoadingProfiles(false)
        return
      }
      
      const userData = await userLookupResponse.json()
      const userAuthId = userData.id
      const role = userData.role || 'member'
      setUserRole(role)
      
      console.log('📋 Add Modal - User Role:', role)
      
      const allProfiles: ProfileOption[] = []
      
      // Based on role, fetch different profiles
      if (role === 'owner') {
        // Owners can post as any profile
        const profilesRes = await fetch('/api/profiles', { credentials: 'include' })
        if (profilesRes.ok) {
          const profiles = await profilesRes.json()
          for (const p of profiles) {
            allProfiles.push({
              id: p.id,
              username: p.username,
              slug: p.slug || p.username,
              title: p.title,
              avatarUrl: p.avatarUrl || null,
              color1: p.color1 || '#8A7AFF',
              color2: p.color2 || '#ffffff'
            })
          }
        }
      } else {
        // Editors and Members: get own profile
        const profilesResponse = await fetch('/api/profiles', { credentials: 'include' })
        if (profilesResponse.ok) {
          const allProfilesData = await profilesResponse.json()
          const userProfile = allProfilesData.find((p: any) => p.userId === userAuthId && !p.isPlaylist)
          if (userProfile) {
            allProfiles.push({
              id: userProfile.id,
              username: userProfile.username,
              slug: userProfile.slug || userProfile.username,
              title: userProfile.title,
              avatarUrl: userProfile.avatarUrl,
              color1: userProfile.color1,
              color2: userProfile.color2
            })
          }
        }
        
        // Editors also get "anon" profile
        if (role === 'editor') {
          // Check for anon profile
          const anonRes = await fetch('/api/profiles?username=anon', { credentials: 'include' })
          if (anonRes.ok) {
            const anonData = await anonRes.json()
            const anonProfile = Array.isArray(anonData) 
              ? anonData.find((p: any) => p.username === 'anon')
              : anonData.username === 'anon' ? anonData : null
            if (anonProfile) {
              allProfiles.push({
                id: anonProfile.id,
                username: anonProfile.username,
                slug: anonProfile.slug || 'anon',
                title: anonProfile.title || 'Anonymous',
                avatarUrl: anonProfile.avatarUrl || null,
                color1: anonProfile.color1 || '#888888',
                color2: anonProfile.color2 || '#ffffff'
              })
            }
          }
        }
      }
      
      console.log('📋 Add Modal - Available profiles:', allProfiles.map(p => p.username))
      setAvailableProfiles(allProfiles)
      
      // Auto-select the first profile
      if (allProfiles.length > 0) {
        setCurrentPostingProfile(allProfiles[0])
      }
    } catch (err) {
      console.error('📋 Add Modal - Error:', err)
      setAvailableProfiles([])
    } finally {
      setLoadingProfiles(false)
    }
  }

  // Modal drag handlers
  const handleModalDragStart = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement
    if (
      target.tagName === 'INPUT' || 
      target.tagName === 'BUTTON' || 
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'A' ||
      target.tagName === 'IMG' ||
      target.closest('input') || 
      target.closest('button') ||
      target.closest('textarea') ||
      target.closest('a') ||
      target.closest('[data-no-drag]')
    ) {
      return
    }
    setIsDragging(true)
    setDragStart({
      x: e.clientX - modalPosition.x,
      y: e.clientY - modalPosition.y
    })
  }

  const handleModalDrag = React.useCallback((e: MouseEvent) => {
    if (!isDragging) return
    setModalPosition({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    })
  }, [isDragging, dragStart])

  const handleModalDragEnd = React.useCallback(() => {
    setIsDragging(false)
  }, [])

  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleModalDrag)
      document.addEventListener('mouseup', handleModalDragEnd)
      return () => {
        document.removeEventListener('mousemove', handleModalDrag)
        document.removeEventListener('mouseup', handleModalDragEnd)
      }
    }
  }, [isDragging, handleModalDrag, handleModalDragEnd])

  // Extract URLs from input text
  const extractedUrls = useMemo(() => {
    const urlRegex = /https?:\/\/[^\s<>"{}|\\^`\[\]]+/gi
    return (inputText.match(urlRegex) || [])
  }, [inputText])

  // Get non-URL text as comment
  const commentText = useMemo(() => {
    let text = inputText
    for (const url of extractedUrls) {
      text = text.replace(url, '')
    }
    return text.trim()
  }, [inputText, extractedUrls])

  // Get ordered list: selected items first (in order), then unselected
  const orderedTabItems = useMemo(() => {
    const selectedItems = tabItems.filter(t => t.selected)
    const unselectedItems = tabItems.filter(t => !t.selected)
    return [...selectedItems, ...unselectedItems]
  }, [tabItems])

  // Get final URLs for posting (selected tabs + extracted URLs from input)
  const allSelectedUrls = useMemo(() => {
    const selectedTabUrls = tabItems.filter(t => t.selected).map(t => t.url)
    // Combine extracted URLs with selected tab URLs, avoiding duplicates
    const allUrls = [...extractedUrls]
    for (const url of selectedTabUrls) {
      if (!allUrls.includes(url)) {
        allUrls.push(url)
      }
    }
    return allUrls
  }, [tabItems, extractedUrls])

  const toggleTab = (item: TabItem) => {
    setTabItems(prev => {
      const updated = prev.map(t => 
        t.id === item.id ? { ...t, selected: !t.selected } : t
      )
      // If selecting, move to top of selected items
      if (!item.selected) {
        const thisItem = updated.find(t => t.id === item.id)
        const others = updated.filter(t => t.id !== item.id)
        const selectedOthers = others.filter(t => t.selected)
        const unselectedOthers = others.filter(t => !t.selected)
        return thisItem ? [...selectedOthers, thisItem, ...unselectedOthers] : updated
      }
      return updated
    })
  }

  // Reorder within selected items
  const moveItemUp = (item: TabItem) => {
    setTabItems(prev => {
      const selected = prev.filter(t => t.selected)
      const unselected = prev.filter(t => !t.selected)
      const idx = selected.findIndex(t => t.id === item.id)
      if (idx <= 0) return prev
      const newSelected = [...selected]
      const temp = newSelected[idx - 1]
      newSelected[idx - 1] = newSelected[idx]
      newSelected[idx] = temp
      return [...newSelected, ...unselected]
    })
  }

  const moveItemDown = (item: TabItem) => {
    setTabItems(prev => {
      const selected = prev.filter(t => t.selected)
      const unselected = prev.filter(t => !t.selected)
      const idx = selected.findIndex(t => t.id === item.id)
      if (idx < 0 || idx >= selected.length - 1) return prev
      const newSelected = [...selected]
      const temp = newSelected[idx + 1]
      newSelected[idx + 1] = newSelected[idx]
      newSelected[idx] = temp
      return [...newSelected, ...unselected]
    })
  }

  const handleProfileSelect = (profile: ProfileOption) => {
    setCurrentPostingProfile(profile)
    setShowProfileDropdown(false)
  }

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowProfileDropdown(false)
      }
    }
    if (showProfileDropdown) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showProfileDropdown])

  const handlePost = async () => {
    if (posting) return
    if (allSelectedUrls.length === 0 && !commentText) {
      setStatus('Add some content or select URLs')
      return
    }
    if (!currentPostingProfile) {
      setStatus('Please select a profile to post as')
      return
    }
    setPosting(true)
    setStatus('Posting...')

    // Build the raw text: comment first (if any), then URLs
    const parts: string[] = []
    if (commentText) {
      parts.push(commentText)
    }
    parts.push(...allSelectedUrls)
    const rawText = parts.join('\n')

    try {
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ rawText })
      })
      const data = await res.json()
      if (!res.ok || (!data?.success && !data?.post)) {
        throw new Error(data?.error || 'Failed to save')
      }

      setStatus('Saved!')
      onAdded?.()
      onClose()
    } catch (e: any) {
      setStatus(e?.message || 'Failed to save')
    } finally {
      setPosting(false)
    }
  }

  if (!isOpen || !mounted || !portalEl) return null

  const selectedCount = tabItems.filter(t => t.selected).length + extractedUrls.length

  const modal = (
    <div className="fixed inset-0 flex items-center justify-center" style={{ zIndex: 2147483647, backgroundColor: 'rgba(0, 0, 0, 0.5)', pointerEvents: 'auto' }} onClick={onClose}>
      <div 
        className="p-8 type-small"
        style={{
          backgroundColor: 'var(--c2, #ffffff)',
          color: 'var(--c1, #000000)',
          borderRadius: '0.5rem',
          width: '760px',
          maxWidth: '95vw',
          maxHeight: '85vh',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          transform: `translate(${modalPosition.x}px, ${modalPosition.y}px)`,
          cursor: isDragging ? 'grabbing' : 'default',
          border: '1px solid var(--c1)',
          padding: '22px 26px 22px 32px'
        }}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={handleModalDragStart}
      >
        {/* Header with posting profile selector */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
          {/* Left: Posting As Profile Selector */}
          <div style={{ position: 'relative' }} ref={dropdownRef}>
            {currentPostingProfile ? (
              <button
                onClick={() => setShowProfileDropdown(!showProfileDropdown)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  background: 'color-mix(in srgb, var(--c1) 8%, transparent)',
                  padding: '6px 12px 6px 6px',
                  borderRadius: '20px',
                  border: '1px solid color-mix(in srgb, var(--c1) 20%, transparent)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                className="hover:opacity-80"
              >
                {currentPostingProfile.avatarUrl ? (
                  <img 
                    src={currentPostingProfile.avatarUrl}
                    alt={currentPostingProfile.username}
                    style={{ 
                      width: 32, 
                      height: 32, 
                      borderRadius: '50%',
                      objectFit: 'cover'
                    }}
                  />
                ) : (
                  <div 
                    style={{ 
                      width: 32, 
                      height: 32, 
                      borderRadius: '50%',
                      backgroundColor: currentPostingProfile.color1
                    }}
                  />
                )}
                <div style={{ textAlign: 'left' }}>
                  <div className="type-small" style={{ fontWeight: 600, lineHeight: 1.2 }}>
                    {currentPostingProfile.title || currentPostingProfile.username}
                  </div>
                  <div className="type-small" style={{ opacity: 0.6, fontSize: '11px', lineHeight: 1.2 }}>
                    @{currentPostingProfile.username}
                  </div>
                </div>
                {availableProfiles.length > 1 && (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" style={{ marginLeft: '4px' }}>
                    <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
              </button>
            ) : loadingProfiles ? (
              <div className="type-small" style={{ opacity: 0.5, fontStyle: 'italic' }}>
                Loading profiles...
              </div>
            ) : (
              <div className="type-small" style={{ opacity: 0.7, fontStyle: 'italic' }}>
                Sign in to post — use the login link in the top nav.
              </div>
            )}
            
            {/* Dropdown Menu */}
            {showProfileDropdown && availableProfiles.length > 1 && (
              <div 
                data-no-drag
                style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  marginTop: '8px',
                  background: 'var(--c2)',
                  border: '1px solid var(--c1)',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                  minWidth: '220px',
                  maxHeight: '300px',
                  overflowY: 'auto',
                  zIndex: 1000
                }}
              >
                {availableProfiles.map((profile) => (
                  <button
                    key={profile.slug}
                    onClick={() => handleProfileSelect(profile)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '10px 12px',
                      background: currentPostingProfile?.slug === profile.slug ? 'color-mix(in srgb, var(--c1) 8%, transparent)' : 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'background 0.15s ease'
                    }}
                    onMouseEnter={(e) => {
                      if (currentPostingProfile?.slug !== profile.slug) {
                        e.currentTarget.style.background = 'color-mix(in srgb, var(--c1) 5%, transparent)'
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (currentPostingProfile?.slug !== profile.slug) {
                        e.currentTarget.style.background = 'transparent'
                      }
                    }}
                  >
                    {profile.avatarUrl ? (
                      <img 
                        src={profile.avatarUrl}
                        alt={profile.username}
                        style={{ 
                          width: 32, 
                          height: 32, 
                          borderRadius: '50%',
                          objectFit: 'cover'
                        }}
                      />
                    ) : (
                      <div 
                        style={{ 
                          width: 32, 
                          height: 32, 
                          borderRadius: '50%',
                          backgroundColor: profile.color1
                        }}
                      />
                    )}
                    <div style={{ flex: 1 }}>
                      <div className="type-small" style={{ fontWeight: 500, lineHeight: 1.2 }}>
                        {profile.title || profile.username}
                      </div>
                      <div className="type-small" style={{ opacity: 0.6, fontSize: '11px', lineHeight: 1.2 }}>
                        @{profile.username}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button className="type-small hover:underline" onClick={onClose} style={{ cursor: 'pointer', opacity: 0.7 }}>
              Cancel
            </button>
            <button 
              onClick={handlePost} 
              disabled={posting || loadingProfiles || (allSelectedUrls.length === 0 && !commentText) || !currentPostingProfile} 
              className="type-small" 
              style={{ 
                padding: '8px 16px', 
                borderRadius: '6px', 
                background: 'var(--c1)', 
                color: 'var(--c2)', 
                cursor: 'pointer', 
                opacity: (posting || loadingProfiles || (allSelectedUrls.length === 0 && !commentText) || !currentPostingProfile) ? 0.5 : 1,
                border: 'none'
              }}
            >
              {posting ? 'Posting...' : `Post${selectedCount > 0 ? ` (${selectedCount})` : ''}`}
          </button>
          </div>
        </div>
        <div style={{ height: 1, background: 'color-mix(in srgb, var(--c1) 20%, transparent)', marginBottom: '18px' }} />
        
        {saveError && (
          <div className="type-small" style={{ color: 'tomato', marginBottom: '8px' }}>{saveError}</div>
        )}

        {/* Unified Input Area */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-no-drag>
          {/* Single integrated comment + URL input */}
          <div>
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="context says what"
              className="type-small"
              style={{
                width: '100%',
                minHeight: '88px',
                padding: '12px 14px',
                background: 'var(--c2)',
                color: 'var(--c1)',
                border: '2px solid color-mix(in srgb, var(--c1) 25%, transparent)',
                borderRadius: '6px',
                resize: 'vertical',
                outline: 'none',
                fontWeight: 400,
                lineHeight: 1.5
              }}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--c1) 50%, transparent)'
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--c1) 25%, transparent)'
              }}
            />
            {extractedUrls.length > 0 && (
              <div className="type-small" style={{ marginTop: '6px', opacity: 0.6, fontSize: '11px' }}>
                {extractedUrls.length} URL{extractedUrls.length !== 1 ? 's' : ''} detected
              </div>
            )}
          </div>

          {/* Unified Tabs List */}
          {installed && orderedTabItems.length > 0 && (
            <>
              <div style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '12px',
                margin: '4px 0'
              }}>
                <div style={{ flex: 1, height: '1px', background: 'color-mix(in srgb, var(--c1) 20%, transparent)' }} />
                <span className="type-small" style={{ opacity: 0.5, fontSize: '11px', textTransform: 'uppercase' }}>
                  {tabItems.some(t => t.selected) ? `Open Tabs (${tabItems.filter(t => t.selected).length} selected)` : 'Open Tabs'}
                </span>
                <div style={{ flex: 1, height: '1px', background: 'color-mix(in srgb, var(--c1) 20%, transparent)' }} />
              </div>

              <div style={{ 
                maxHeight: '320px', 
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                padding: '4px'
              }}>
                {orderedTabItems.map((item, index) => {
                  const selectedItems = tabItems.filter(t => t.selected)
                  const selectedIndex = selectedItems.findIndex(t => t.id === item.id)
                  const isFirstSelected = selectedIndex === 0
                  const isLastSelected = selectedIndex === selectedItems.length - 1
                  
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-2"
                      style={{ 
                        background: item.selected ? 'color-mix(in srgb, var(--c1) 12%, transparent)' : 'var(--c2)', 
                        color: 'var(--c1)', 
                        padding: '8px 12px', 
                        borderRadius: '4px',
                        border: item.selected 
                          ? '1px solid color-mix(in srgb, var(--c1) 30%, transparent)'
                          : '1px solid color-mix(in srgb, var(--c1) 12%, transparent)',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                      onClick={() => toggleTab(item)}
                      onMouseEnter={(e) => {
                        if (!item.selected) {
                          e.currentTarget.style.background = 'color-mix(in srgb, var(--c1) 5%, transparent)'
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!item.selected) {
                          e.currentTarget.style.background = 'var(--c2)'
                        }
                      }}
                    >
                      {/* Order number for selected items */}
                      {item.selected && (
                        <span 
                          className="type-small" 
                          style={{ 
                            fontWeight: 600, 
                            opacity: 0.5, 
                            width: '20px',
                            fontSize: '11px',
                            flexShrink: 0
                          }}
                        >
                          {selectedIndex + 1}.
                        </span>
                      )}
                      
                      <input
                        type="checkbox"
                        checked={item.selected}
                        onChange={() => toggleTab(item)}
                        onClick={(e) => e.stopPropagation()}
                        style={{ cursor: 'pointer', flexShrink: 0 }}
                      />
                      
                      <span 
                        className="truncate type-small" 
                        style={{ flex: 1, fontSize: '12px' }}
                        title={item.url}
                      >
                        {item.title}
                      </span>
                      
                      {/* Reorder buttons for selected items */}
                      {item.selected && (
                        <div style={{ display: 'flex', gap: '2px', flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                          <button
                            aria-label="Move up"
                            onClick={() => moveItemUp(item)}
                            disabled={isFirstSelected}
                            style={{
                              padding: '4px 6px',
                              borderRadius: '4px',
                              background: isFirstSelected ? 'transparent' : 'color-mix(in srgb, var(--c1) 10%, transparent)',
                              border: 'none',
                              cursor: isFirstSelected ? 'default' : 'pointer',
                              opacity: isFirstSelected ? 0.3 : 0.7,
                              transition: 'all 0.15s ease'
                            }}
                            onMouseEnter={(e) => {
                              if (!isFirstSelected) e.currentTarget.style.opacity = '1'
                            }}
                            onMouseLeave={(e) => {
                              if (!isFirstSelected) e.currentTarget.style.opacity = '0.7'
                            }}
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                              <path d="M12 5l-7 7h14l-7-7z" fill="currentColor"/>
                            </svg>
                          </button>
                          <button
                            aria-label="Move down"
                            onClick={() => moveItemDown(item)}
                            disabled={isLastSelected}
                            style={{
                              padding: '4px 6px',
                              borderRadius: '4px',
                              background: isLastSelected ? 'transparent' : 'color-mix(in srgb, var(--c1) 10%, transparent)',
                              border: 'none',
                              cursor: isLastSelected ? 'default' : 'pointer',
                              opacity: isLastSelected ? 0.3 : 0.7,
                              transition: 'all 0.15s ease'
                            }}
                            onMouseEnter={(e) => {
                              if (!isLastSelected) e.currentTarget.style.opacity = '1'
                            }}
                            onMouseLeave={(e) => {
                              if (!isLastSelected) e.currentTarget.style.opacity = '0.7'
                            }}
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                              <path d="M12 19l7-7H5l7 7z" fill="currentColor"/>
                            </svg>
                          </button>
                        </div>
                      )}
                      
                      <button
                        aria-label="Open in new tab"
                        onClick={(e) => { e.stopPropagation(); window.open(item.url, '_blank', 'noopener,noreferrer') }}
                        title={item.url}
                        style={{ opacity: 0.6, cursor: 'pointer', flexShrink: 0 }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M14 3h7v7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          <path d="M10 14L21 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          <path d="M21 14v7H3V3h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </button>
                    </div>
                  )
                })}
              </div>
            </>
          )}

          {/* Loading/Error states */}
          {error && (
            <div className="type-small" style={{ color: 'tomato' }}>{error}</div>
          )}
          {loading && !tabs.length && (
            <div className="type-small" style={{ opacity: 0.5 }}>Loading tabs…</div>
          )}
          {!installed && (
            <div className="type-small" style={{ opacity: 0.6, fontStyle: 'italic' }}>
              Install the WVRLD Tabs Helper extension to select from open tabs
            </div>
          )}
        </div>

        {!!status && (
          <div className="type-small" style={{ padding: '8px 0', opacity: 0.8 }}>{status}</div>
        )}
      </div>
    </div>
  )

  return createPortal(modal, portalEl)
}
