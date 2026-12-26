'use client'

import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

interface EditURLModalProps {
  isOpen: boolean
  onClose: () => void
  urlData: {
    id: number
    url: string
    title: string | null
    comment: string | null
    description: string | null
    domain: string | null
    createdAt: string | Date
  } | null  // Can be null for comment-only posts
  postData: {
    id: number
    title: string | null
    owner: {
      id: number
      username: string
    }
    createdAt?: string | Date  // For comment-only posts
  }
  onSaved?: () => void
}

type ProfileOption = {
  id: number
  username: string
  title: string | null
  avatarUrl: string | null
  color1: string
  color2: string
}

export default function EditURLModal({ isOpen, onClose, urlData, postData, onSaved }: EditURLModalProps) {
  const [mounted, setMounted] = useState(false)
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [modalPosition, setModalPosition] = useState({ x: 0, y: 0 })
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  
  // Form fields
  const [url, setUrl] = useState(urlData?.url || '')
  const [urlComment, setUrlComment] = useState(urlData?.comment || '')
  const [createdAt, setCreatedAt] = useState('')
  const [postTitle, setPostTitle] = useState(postData.title || '')
  
  // Profile selection
  const [availableProfiles, setAvailableProfiles] = useState<ProfileOption[]>([])
  const [selectedProfile, setSelectedProfile] = useState<string>(postData.owner.username)
  const [loadingProfiles, setLoadingProfiles] = useState(false)
  
  // Status
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  
  // Delete confirmation
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)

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
    
    // Cleanup: ensure pointer events are set to none when component unmounts
    return () => {
      if (portalEl) {
        portalEl.style.pointerEvents = 'none'
      }
    }
  }, [isOpen, portalEl])

  // Initialize form when modal opens
  useEffect(() => {
    if (isOpen) {
      setUrl(urlData?.url || '')
      setUrlComment(urlData?.comment || '')
      setPostTitle(postData.title || '')
      setSelectedProfile(postData.owner.username)
      
      // Format createdAt for datetime-local input
      // Use urlData.createdAt if available, otherwise use postData.createdAt for comment-only posts
      const dateSource = urlData?.createdAt || postData.createdAt || new Date()
      const date = new Date(dateSource)
      const formatted = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16)
      setCreatedAt(formatted)
      
      fetchAvailableProfiles()
    } else {
      setStatus(null)
      setError(null)
      setModalPosition({ x: 0, y: 0 })
      setShowDeleteConfirm(false)
    }
  }, [isOpen, urlData, postData])

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  // Fetch profiles the current user has access to
  const fetchAvailableProfiles = async () => {
    setLoadingProfiles(true)
    try {
      const response = await fetch('/api/auth/session', {
        credentials: 'include',
        cache: 'no-store'
      })
      const session = await response.json()
      
      if (!session?.user?.email) {
        setAvailableProfiles([])
        setLoadingProfiles(false)
        return
      }

      // Get user ID from email
      const userLookupResponse = await fetch(`/api/users?email=${encodeURIComponent(session.user.email)}`, {
        credentials: 'include'
      })
      
      if (!userLookupResponse.ok) {
        setAvailableProfiles([])
        setLoadingProfiles(false)
        return
      }
      
      const userData = await userLookupResponse.json()
      const userId = userData.id
      
      if (!userId) {
        setAvailableProfiles([])
        setLoadingProfiles(false)
        return
      }

      // Fetch user's profile memberships
      const membershipsResponse = await fetch(`/api/users/memberships/${userId}`, {
        credentials: 'include'
      })
      
      if (membershipsResponse.ok) {
        const data = await membershipsResponse.json()
        const profiles = data.profiles || []
        setAvailableProfiles(profiles)
      }
    } catch (err) {
      console.error('Failed to fetch profiles:', err)
      setAvailableProfiles([])
    } finally {
      setLoadingProfiles(false)
    }
  }

  // Modal drag handlers
  const handleModalDragStart = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON' || target.closest('input') || target.closest('textarea') || target.closest('button')) {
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

  const handleSave = async () => {
    if (saving) return
    
    setError(null)
    setSaving(true)
    setStatus('Saving...')

    try {
      // Check if this is a URL edit or a comment-only post edit
      if (urlData) {
        // URL edit flow
        const originalDate = new Date(urlData.createdAt)
        const originalFormatted = new Date(originalDate.getTime() - originalDate.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16)
        const timestampChanged = createdAt !== originalFormatted

        const response = await fetch('/api/urls/edit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            urlId: urlData.id,
            postId: postData.id,
            url: url.trim(),
            comment: urlComment.trim() || null,
            // Only send createdAt if it was changed
            createdAt: timestampChanged ? new Date(createdAt).toISOString() : undefined,
            newOwnerUsername: selectedProfile !== postData.owner.username ? selectedProfile : undefined
          })
        })

        const data = await response.json()

        if (!response.ok || !data?.success) {
          throw new Error(data?.error || 'Failed to save changes')
        }
      } else {
        // Comment-only post edit flow
        const response = await fetch('/api/posts/edit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            postId: postData.id,
            title: postTitle.trim() || null,
            newOwnerUsername: selectedProfile !== postData.owner.username ? selectedProfile : undefined
          })
        })

        const data = await response.json()

        if (!response.ok || !data?.success) {
          throw new Error(data?.error || 'Failed to save changes')
        }
      }

      setStatus('Saved!')
      
      // Close modal and trigger parent refresh
      setTimeout(() => {
        onClose()
        onSaved?.()
      }, 300)
    } catch (e: any) {
      setError(e?.message || 'Failed to save changes')
      setStatus(null)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (deleting) return
    
    setDeleting(true)
    setError(null)

    try {
      const response = await fetch(`/api/posts/${postData.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
      })

      const data = await response.json()

      if (!response.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to delete post')
      }

      // Close modal and trigger parent refresh via onSaved callback
      onClose()
      onSaved?.()
    } catch (e: any) {
      setError(e?.message || 'Failed to delete post')
      setShowDeleteConfirm(false)
    } finally {
      setDeleting(false)
    }
  }

  if (!isOpen || !mounted || !portalEl) {
    // Ensure portal is non-interactive when modal is closed
    if (portalEl) {
      portalEl.style.pointerEvents = 'none'
    }
    return null
  }

  const urlChanged = urlData ? url.trim() !== urlData.url : false
  const isCommentOnlyPost = !urlData

  const modal = (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center" 
      style={{ 
        backgroundColor: 'rgba(0,0,0,0.3)',
        backdropFilter: 'blur(2px)'
      }}
      onClick={onClose}
    >
      <div 
        className="p-8 type-small"
        style={{
          backgroundColor: 'var(--c2, #ffffff)',
          color: 'var(--c1, #000000)',
          borderRadius: '0.5rem',
          width: '400px',
          maxWidth: 'calc(100vw - 32px)',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          transform: `translate(${modalPosition.x}px, ${modalPosition.y}px)`,
          cursor: isDragging ? 'grabbing' : 'default',
          border: '1px solid var(--c1)',
          padding: '16px 20px'
        }}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={handleModalDragStart}
      >
        <div style={{ display: 'flex', alignItems: 'center', cursor: isDragging ? 'grabbing' : 'grab' }}>
          <div className="type-small" style={{ opacity: 0.9 }}>EDIT POST</div>
          <button className="type-small hover:underline" onClick={onClose} style={{ marginLeft: 'auto', cursor: 'pointer' }}>Cancel</button>
          <button 
            onClick={handleSave} 
            disabled={saving || loadingProfiles} 
            className="type-small" 
            style={{ 
              marginLeft: '12px', 
              padding: '6px 10px', 
              borderRadius: '6px', 
              background: 'var(--c1)', 
              color: 'var(--c2)', 
              cursor: 'pointer', 
              opacity: (saving || loadingProfiles) ? 0.6 : 1 
            }}
          >
            Save
          </button>
        </div>
        <div style={{ height: 1, background: 'color-mix(in srgb, var(--c1) 20%, transparent)', margin: '10px 0 18px' }} />

        {error && (
          <div className="type-small" style={{ color: 'tomato', marginBottom: '12px' }}>{error}</div>
        )}

        {urlChanged && (
          <div className="type-small" style={{ color: 'var(--c1)', opacity: 0.7, marginBottom: '12px', fontStyle: 'italic' }}>
            ⚠️ Changing the URL will trigger metadata re-processing
          </div>
        )}

        {/* Body - scrollable form */}
        <div style={{ overflow: 'auto', flex: 1 }}>
          <div className="flex flex-col gap-4">
            {/* Owner/Profile Selector - moved to top */}
            <div className="type-small">
              <span style={{ display: 'block', marginBottom: '8px', opacity: 0.7, textTransform: 'uppercase' }}>
                OWNER
              </span>
              
              {loadingProfiles ? (
                <div className="type-small" style={{ opacity: 0.5, fontStyle: 'italic', padding: '12px' }}>
                  Loading profiles...
                </div>
              ) : availableProfiles.length === 0 ? (
                <div className="type-small" style={{ opacity: 0.5, padding: '12px' }}>
                  @{postData.owner.username}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {availableProfiles.map(profile => {
                    const isSelected = selectedProfile === profile.username
                    return (
                      <button
                        key={profile.username}
                        onClick={() => setSelectedProfile(profile.username)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          background: isSelected ? 'var(--c1)' : 'color-mix(in srgb, var(--c1) 8%, transparent)',
                          color: isSelected ? 'var(--c2)' : 'var(--c1)',
                          padding: '4px 10px 4px 4px',
                          borderRadius: '16px',
                          border: isSelected ? '2px solid var(--c1)' : '1px solid color-mix(in srgb, var(--c1) 20%, transparent)',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                          opacity: isSelected ? 1 : 0.7
                        }}
                        className="hover:opacity-100"
                      >
                        <div 
                          style={{ 
                            width: 20, 
                            height: 20, 
                            borderRadius: '50%',
                            background: `linear-gradient(135deg, ${profile.color1}, ${profile.color2})`,
                            flexShrink: 0
                          }}
                        />
                        <span className="type-small" style={{ fontWeight: isSelected ? 600 : 500, fontSize: '11px' }}>
                          @{profile.username}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Post Title - for comment-only posts */}
            {isCommentOnlyPost && (
              <label className="type-small">
                <span style={{ display: 'block', marginBottom: '6px', opacity: 0.7, textTransform: 'uppercase' }}>
                  POST TITLE
                </span>
                <input
                  type="text"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  disabled={saving}
                  className="w-full rounded type-small"
                  style={{
                    background: 'transparent',
                    color: 'inherit',
                    border: '1px solid color-mix(in srgb, var(--c1) 20%, transparent)',
                    padding: '8px 10px',
                    outline: 'none'
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              </label>
            )}

            {/* URL - only for URL posts */}
            {!isCommentOnlyPost && (
              <label className="type-small">
                <span style={{ display: 'block', marginBottom: '6px', opacity: 0.7, textTransform: 'uppercase' }}>
                  URL
                </span>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  disabled={saving}
                  className="w-full rounded type-small"
                  style={{
                    background: 'transparent',
                    color: 'inherit',
                    border: '1px solid color-mix(in srgb, var(--c1) 20%, transparent)',
                    padding: '8px 10px',
                    outline: 'none'
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              </label>
            )}

            {/* Comment - only for URL posts */}
            {!isCommentOnlyPost && (
              <label className="type-small">
                <span style={{ display: 'block', marginBottom: '6px', opacity: 0.7, textTransform: 'uppercase' }}>
                  COMMENT
                </span>
                <textarea
                  value={urlComment}
                  onChange={(e) => setUrlComment(e.target.value)}
                  disabled={saving}
                  placeholder="Your personal note about this link (up to 256 chars)"
                  maxLength={256}
                  className="w-full rounded type-small"
                  style={{
                    background: 'transparent',
                    color: 'inherit',
                    border: '1px solid color-mix(in srgb, var(--c1) 20%, transparent)',
                    padding: '8px 10px',
                    outline: 'none',
                    minHeight: '80px',
                    resize: 'vertical'
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
                <div className="type-tiny" style={{ opacity: 0.5, marginTop: '4px' }}>
                  {urlComment.length}/256 characters
                </div>
              </label>
            )}

            {/* Created Date - only for URL posts (not editable for comment-only) */}
            {!isCommentOnlyPost && (
              <label className="type-small">
                <span style={{ display: 'block', marginBottom: '6px', opacity: 0.7, textTransform: 'uppercase' }}>
                  CREATED DATE
                </span>
                <input
                  type="datetime-local"
                  value={createdAt}
                  onChange={(e) => setCreatedAt(e.target.value)}
                  disabled={saving}
                  className="w-full rounded type-small"
                  style={{
                    background: 'transparent',
                    color: 'inherit',
                    border: '1px solid color-mix(in srgb, var(--c1) 20%, transparent)',
                    padding: '8px 10px',
                    outline: 'none'
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              </label>
            )}
          </div>
        </div>

        {status && (
          <div className="type-small" style={{ padding: '8px 0', opacity: 0.8 }}>{status}</div>
        )}

        {/* Delete button */}
        <div style={{ borderTop: '1px solid color-mix(in srgb, var(--c1) 20%, transparent)', paddingTop: '16px', marginTop: '16px' }}>
          <button
            onClick={() => setShowDeleteConfirm(true)}
            disabled={saving || deleting}
            className="type-small hover:opacity-100"
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              background: 'transparent',
              color: 'var(--c1)',
              border: '1px solid var(--c1)',
              cursor: saving || deleting ? 'not-allowed' : 'pointer',
              opacity: saving || deleting ? 0.5 : 0.7,
              transition: 'opacity 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <svg 
              style={{
                width: '8px',
                height: '8px',
                fill: 'currentColor',
              }}
              viewBox="0 0 37.97 37.97"
            >
              <polygon points="37.97 8.74 29.24 0 18.99 10.25 8.74 0 0 8.74 10.25 18.99 0 29.24 8.74 37.97 18.99 27.72 29.24 37.97 37.97 29.24 27.72 18.99 37.97 8.74"/>
            </svg>
            Delete Post
          </button>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div 
          className="fixed inset-0 z-[60] flex items-center justify-center" 
          style={{ 
            backgroundColor: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(4px)'
          }}
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            className="p-8 type-small"
            style={{
              backgroundColor: 'var(--c2, #ffffff)',
              color: 'var(--c1, #000000)',
              borderRadius: '0.5rem',
              width: '400px',
              maxWidth: '90vw',
              border: '1px solid var(--c1)',
              padding: '22px 26px 22px 32px'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="type-small" style={{ opacity: 0.9, marginBottom: '16px' }}>
              DELETE POST?
            </div>
            <div style={{ height: 1, background: 'color-mix(in srgb, var(--c1) 20%, transparent)', margin: '0 0 18px' }} />
            
            <div className="type-small" style={{ marginBottom: '24px', lineHeight: 1.6 }}>
              This will permanently delete this post and cannot be undone.
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setShowDeleteConfirm(false)}
                disabled={deleting}
                className="type-small hover:underline"
                style={{
                  padding: '6px 10px',
                  cursor: deleting ? 'not-allowed' : 'pointer',
                  opacity: deleting ? 0.5 : 1
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="type-small"
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  background: 'var(--c1)',
                  color: 'var(--c2)',
                  border: 'none',
                  cursor: deleting ? 'not-allowed' : 'pointer',
                  opacity: deleting ? 0.6 : 1
                }}
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )

  return createPortal(modal, portalEl)
}

