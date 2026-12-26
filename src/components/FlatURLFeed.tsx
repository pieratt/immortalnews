'use client'

import Link from 'next/link'
import React, { useRef, useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useSavedURLsContext } from '@/contexts/SavedURLsContext'
import { useVisitedURLsContext } from '@/contexts/VisitedURLsContext'
import { useFeedFilters } from '@/contexts/FeedFilters'
import { 
  getDisplayTitle, 
  cleanDomain, 
  getBaseDomain,
  isImageUrl,
  isPdfUrl,
  getYouTubeVideoId,
  isTwitterTweetUrl,
  isTwitterProfileUrl,
  getTwitterUsername,
  isSubstackUrl,
  getSubstackPublication
} from '@/lib/utils'
import EditURLModal from './EditURLModal'
import SmartIframe from './SmartIframe'
import TwitterEmbed from './TwitterEmbed'
import { useSession } from 'next-auth/react'

export type FlatItem = {
  id: number
  url?: string | null  // Optional - text-only posts don't have URLs
  title?: string | null
  description?: string | null // URL metadata description
  image1?: string | null // Open Graph / Twitter Card image
  comment: string | null // Post text content
  comments?: Array<{ // New multiple comments array
    id: number
    comment: string
    createdAt: string
    userProfile: {
      id: number
      username: string
      slug: string
      avatarUrl: string | null
    }
  }>
  domain?: string | null
  createdAt?: string | Date
  updatedAt?: string | Date // For edited posts - jump to top of chronology
  metadataStatus?: 'PENDING' | 'SUCCESS' | 'FAILED'
  saves?: number
  clicks?: number
  owner: {
    id: number
    username: string
    slug?: string
    isUserProfile?: boolean
    title?: string | null
    avatarUrl?: string | null
    color1: string
    color2: string
  }
  tags?: Array<{ slug: string; label: string; category: 'QUALITY' | 'MEDIUM' | 'SIZE' | 'FREE' }>
  owners?: Array<{
    id: number
    username: string
    slug?: string
    isUserProfile?: boolean
    avatarUrl?: string | null
    color1: string
    color2: string
  }>
  postId?: number
  parentPostId?: number | null // If this is a reply
  rootPostId?: number | null // The root of the thread
  urlFirst?: boolean // true if URL was entered before text
  replies?: FlatItem[] // Nested replies for grouping (deprecated - not used in flat feed)
  replyCount?: number // Number of replies to this post (from API)
  parentOwner?: { username: string; slug: string } // Parent post owner for "to @username" display
  threadTitle?: string | null // Root post comment/title for thread context on replies
  likeCount?: number // Number of likes on the post
  relinks?: Array<{
    profileId: number
    profile: {
      id: number
      username: string
      slug?: string
      isUserProfile?: boolean
      avatarUrl: string | null
      color1: string
      color2: string
    }
  }>
}

export default function FlatURLFeed({
  items,
  hoveredUsername,
  bucket,
  onDataChange,
  selectedEditors,
  selectedTlds,
  selectedThread,
  linear = false,
  isPostPage = false,
  showHeader = false,
  headerLabel = 'Recent Posts',
  routeBase = '/forum',
  profileBase = '/u',
}: {
  items: FlatItem[]
  hoveredUsername?: string | null
  bucket?: string
  onDataChange?: () => void
  selectedEditors?: Set<string>
  selectedTlds?: Set<string>
  selectedThread?: number | null
  linear?: boolean
  isPostPage?: boolean
  showHeader?: boolean
  headerLabel?: string
  /** Base path for post permalinks, e.g. `/forum` → `/forum/post/123` */
  routeBase?: string
  /** Base path for profile links, e.g. `/u` → `/u/pieratt` */
  profileBase?: string
}) {
  const postPath = (id: number, hash?: string) =>
    `${routeBase}/post/${id}${hash ? `#${hash.startsWith('post-') ? hash : `post-${hash}`}` : ''}`
  const profilePath = (owner: { slug?: string; username: string }) =>
    `${profileBase}/${owner.slug || owner.username}`
  const { isSaved, toggleSave } = useSavedURLsContext()
  const { isVisited, markAsVisited } = useVisitedURLsContext()
  const { data: session } = useSession()
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest')
  const [reposting, setReposting] = useState<number | null>(null)
  const [showRelinkModal, setShowRelinkModal] = useState<number | null>(null) // Changed from showRepostModal
  const [availableProfiles, setAvailableProfiles] = useState<any[]>([])
  const [relinkedProfileIds, setRelinkedProfileIds] = useState<Set<number>>(new Set()) // Which profiles user has relinked with
  const [relinkedUrlIds, setRelinkedUrlIds] = useState<Set<number>>(new Set()) // Which URLs user has relinked
  const [relinkCounts, setRelinkCounts] = useState<Map<number, number>>(new Map()) // URL ID -> count
  const [likedPostIds, setLikedPostIds] = useState<Set<number>>(new Set()) // Post IDs user has liked
  const [likeCounts, setLikeCounts] = useState<Map<number, number>>(new Map()) // Post ID -> like count
  const [repliedPostIds, setRepliedPostIds] = useState<Set<number>>(new Set()) // Post IDs user has replied to
  const [replyCounts, setReplyCounts] = useState<Map<number, number>>(new Map()) // Post ID -> reply count
  const [clickCounts, setClickCounts] = useState<Map<number, number>>(new Map()) // URL ID -> click count (for real-time updates)
  const [saveCounts, setSaveCounts] = useState<Map<number, number>>(new Map()) // URL ID -> save count (for real-time updates)
  const [avatarPreviews, setAvatarPreviews] = useState<Record<string, string | null>>({})
  const [commentInputs, setCommentInputs] = useState<Map<number, string>>(new Map()) // URL ID -> comment text
  const [commentingUrlIds, setCommentingUrlIds] = useState<Set<number>>(new Set()) // URLs currently being commented on
  const [localComments, setLocalComments] = useState<Map<number, Array<{ id: number; comment: string; createdAt: string; userProfile: { id: number; username: string; slug: string; avatarUrl: string | null } }>>>(new Map()) // Optimistic comment updates
  
  // Edit modal state
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<FlatItem | null>(null)
  const [openPostMenuId, setOpenPostMenuId] = useState<number | null>(null)
  
  // Delete state
  const [deletingPostId, setDeletingPostId] = useState<number | null>(null)
  
  // Reply modal state
  const [replyModalItem, setReplyModalItem] = useState<FlatItem | null>(null)
  const [replyText, setReplyText] = useState('')
  const [submittingReply, setSubmittingReply] = useState(false)
  
  // Fetch logged-in user's profile
  const [loggedInUserProfile, setLoggedInUserProfile] = useState<any>(null)
  
  useEffect(() => {
    if (session?.user?.email) {
      fetch(`/api/users?email=${encodeURIComponent(session.user.email)}`)
        .then(res => res.json())
        .then(userData => {
          if (userData?.profile) {
            setLoggedInUserProfile({ ...userData.profile, role: userData.role })
          }
        })
        .catch(() => {})
    } else {
      setLoggedInUserProfile(null)
    }
  }, [session])

  // Portal state for Relink modal
  const [mounted, setMounted] = useState(false)
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null)

  // Track URLs being removed (for fade effect)
  const [removingUrlIds, setRemovingUrlIds] = useState<Set<number>>(new Set())

  // Track expanded media items (YouTube, PDF, Spotify - click to expand)
  const [expandedMedia, setExpandedMedia] = useState<Set<number>>(new Set())
  
  
  // Clear expanded media only when the actual item IDs change (not just reference equality)
  // This prevents YouTube videos from collapsing/restarting on filter or soft refresh
  const prevItemIdsRef = useRef<string>('')
  useEffect(() => {
    const currentIds = items.map(i => i.id).join(',')
    if (prevItemIdsRef.current !== '' && prevItemIdsRef.current !== currentIds) {
      // Only collapse videos that are no longer in the list
      setExpandedMedia(prev => {
        const currentIdSet = new Set(items.map(i => i.id))
        const newSet = new Set<number>()
        prev.forEach(id => {
          if (currentIdSet.has(id)) newSet.add(id)
        })
        return newSet
      })
    }
    prevItemIdsRef.current = currentIds
  }, [items])

  // Track initial saved state per URL id to compute an optimistic display count
  const initialSavedRef = useRef<Map<number, boolean>>(new Map())

  // Setup portal for Relink modal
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
    portalEl.style.pointerEvents = (showRelinkModal || replyModalItem) ? 'auto' : 'none'
    
    return () => {
      if (portalEl) {
        portalEl.style.pointerEvents = 'none'
      }
    }
  }, [showRelinkModal, replyModalItem, portalEl])

  // Listen for avatar preview events - track per username
  useEffect(() => {
    const handleAvatarPreview = (e: CustomEvent) => {
      const { url, username } = e.detail
      if (username) {
        setAvatarPreviews(prev => ({ ...prev, [username]: url }))
      }
    }
    
    window.addEventListener('avatarPreview', handleAvatarPreview as EventListener)
    return () => {
      window.removeEventListener('avatarPreview', handleAvatarPreview as EventListener)
    }
  }, [])

  // Helper to get avatar URL with preview support
  const getAvatarUrl = (username: string, originalUrl?: string | null) => {
    if (avatarPreviews[username]) {
      return avatarPreviews[username]
    }
    return originalUrl || `https://api.dicebear.com/7.x/thumbs/svg?seed=${encodeURIComponent(username)}`
  }

  // Fetch user's profile and relinks when component mounts
  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const sessionRes = await fetch('/api/auth/session', { credentials: 'include' })
        const session = await sessionRes.json()
        
        if (!session?.user?.email) return
        
        const userRes = await fetch(`/api/users?email=${encodeURIComponent(session.user.email)}`)
        const userData = await userRes.json()
        
        if (userData?.id && userData?.profile) {
          // User has one profile
          setAvailableProfiles([userData.profile])
          
          // Fetch relinks
          const relinksRes = await fetch('/api/relinks')
          if (relinksRes.ok) {
            const relinksData = await relinksRes.json()
            setRelinkedUrlIds(new Set(relinksData.relinkedUrlIds || []))
          }
        }
        
        // Fetch likes (these APIs handle auth internally)
        const likesRes = await fetch('/api/likes')
        if (likesRes.ok) {
          const likesData = await likesRes.json()
          setLikedPostIds(new Set(likesData.likedPostIds || []))
        }
        
        // Fetch replied-to posts
        const repliesRes = await fetch('/api/replies')
        if (repliesRes.ok) {
          const repliesData = await repliesRes.json()
          const allRepliedIds = new Set<number>([
            ...(repliesData.repliedToPostIds || []),
            ...(repliesData.rootPostIds || [])
          ])
          setRepliedPostIds(allRepliedIds)
        }
      } catch (error) {
        console.error('Failed to fetch user data:', error)
      }
    }
    fetchUserData()
  }, [])

  // Group items by URL to collect all unique owners (text-only posts use post ID as key)
  const groupedItems = React.useMemo(() => {
    const urlMap = new Map<string, FlatItem & { owners: Array<typeof items[0]['owner']> }>()
    
    items.forEach(item => {
      // For text-only posts (no URL), use a unique key based on post ID
      const key = item.url || `text-post-${item.postId || item.id}`
      const existing = urlMap.get(key)
      if (existing) {
        // Add this owner if not already in the list
        if (!existing.owners.some(o => o.id === item.owner.id)) {
          existing.owners.push({ ...item.owner })
        }
        
        // Use the most recent createdAt
        if (item.createdAt && (!existing.createdAt || new Date(item.createdAt) > new Date(existing.createdAt))) {
          existing.createdAt = item.createdAt
        }
        
        // Keep postId from first item
        if (!existing.postId && item.postId) {
          existing.postId = item.postId
        }
        
        // Merge relinks (deduplicate by profileId)
        if (item.relinks && item.relinks.length > 0) {
          const existingRelinkProfileIds = new Set((existing.relinks || []).map(r => r.profileId))
          const newRelinks = item.relinks.filter(r => !existingRelinkProfileIds.has(r.profileId))
          if (newRelinks.length > 0) {
            existing.relinks = [...(existing.relinks || []), ...newRelinks]
          }
        }
      } else {
        // First time seeing this URL or text post
        const owners = [{ ...item.owner }]
        
        urlMap.set(key, {
          ...item,
          owners,
          postId: item.postId, // Preserve postId
          relinks: item.relinks || [] // Include relinks
        })
      }
    })
    
    return Array.from(urlMap.values())
  }, [items])

  // Initialize counts from items
  useEffect(() => {
    const relinkCountsMap = new Map<number, number>()
    const clickCountsMap = new Map<number, number>()
    const saveCountsMap = new Map<number, number>()
    const likeCountsMap = new Map<number, number>()
    const replyCountsMap = new Map<number, number>()
    const currentUrlIds = new Set<number>()
    groupedItems.forEach(item => {
      // Count unique profiles that have relinked this URL
      const relinkCount = item.relinks?.length || 0
      relinkCountsMap.set(item.id, relinkCount)
      // Initialize click and save counts from item data
      clickCountsMap.set(item.id, item.clicks || 0)
      saveCountsMap.set(item.id, item.saves || 0)
      // Initialize like counts and reply counts from item data (using postId)
      if (item.postId) {
        likeCountsMap.set(item.postId, item.likeCount || 0)
        replyCountsMap.set(item.postId, item.replyCount ?? item.replies?.length ?? 0)
      }
      currentUrlIds.add(item.id)
    })
    setRelinkCounts(relinkCountsMap)
    setClickCounts(clickCountsMap)
    setSaveCounts(saveCountsMap)
    setLikeCounts(likeCountsMap)
    setReplyCounts(replyCountsMap)
    
    // Clear removingUrlIds for items that are no longer in the list
    setRemovingUrlIds(prev => {
      const stillRemoving = new Set<number>()
      prev.forEach(id => {
        if (currentUrlIds.has(id)) {
          stillRemoving.add(id)
        }
      })
      return stillRemoving
    })
    
    // Clear local comments that are now in the actual data (to avoid showing stale optimistic updates)
    // When data refreshes, clear optimistic comments if the API now has comments for that URL
    setLocalComments(prev => {
      const newMap = new Map(prev)
      groupedItems.forEach(item => {
        if (newMap.has(item.id)) {
          const optimisticComments = newMap.get(item.id) || []
          const apiComments = item.comments || []
          
          // If API has comments, check if our optimistic comment is now in the API data
          if (apiComments.length > 0) {
            // Check if any optimistic comment matches an API comment (by checking if API has same or more comments)
            // If API has at least as many comments as we had optimistic ones, clear optimistic
            // This handles the case where the comment was successfully added
            if (apiComments.length >= optimisticComments.length) {
              newMap.delete(item.id)
            }
          }
        }
      })
      return newMap
    })
  }, [groupedItems])

  const formatRelative = (dateInput: string | Date) => {
    const now = new Date()
    const d = new Date(dateInput)
    const diffMs = now.getTime() - d.getTime()
    const sec = Math.max(0, Math.floor(diffMs / 1000))
    if (sec < 45) return 'now'
    const min = Math.floor(sec / 60)
    if (min < 60) return `${min}m`
    const hr = Math.floor(min / 60)
    if (hr < 24) return `${hr}h`
    const day = Math.floor(hr / 24)
    if (day < 7) return `${day}d`
    const wk = Math.floor(day / 7)
    if (wk < 5) return `${wk}w`
    const mo = Math.floor(day / 30)
    if (mo < 12) return `${mo}mo`
    const yr = Math.floor(day / 365)
    return `${yr}y`
  }

  const handleClick = async (item: FlatItem) => {
    // Only process clicks for posts with URLs
    if (!item.url) return
    
    markAsVisited(item.id)
    
    // Optimistically update click count
    setClickCounts(prev => {
      const newMap = new Map(prev)
      const currentCount = newMap.get(item.id) || item.clicks || 0
      newMap.set(item.id, currentCount + 1)
      return newMap
    })
    
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const payload = new Blob([JSON.stringify({ urlId: item.id })], { type: 'application/json' })
        navigator.sendBeacon('/api/urls/click', payload)
      } else {
        fetch('/api/urls/click', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ urlId: item.id }),
          keepalive: true as any,
        }).catch(() => {
          // On error, revert the optimistic update
          setClickCounts(prev => {
            const newMap = new Map(prev)
            const currentCount = newMap.get(item.id) || 0
            newMap.set(item.id, Math.max(0, currentCount - 1))
            return newMap
          })
        })
      }
    } catch {
      // On error, revert the optimistic update
      setClickCounts(prev => {
        const newMap = new Map(prev)
        const currentCount = newMap.get(item.id) || 0
        newMap.set(item.id, Math.max(0, currentCount - 1))
        return newMap
      })
    }
    window.open(item.url, '_blank', 'noopener,noreferrer')
  }

  const handleRelinkButtonClick = async (e: React.MouseEvent, urlId: number) => {
    e.stopPropagation()
    
    // If user has only one profile, directly toggle the relink
    if (availableProfiles.length === 1) {
      await handleRelink(e, urlId, availableProfiles[0].id)
    } else if (availableProfiles.length > 1) {
      // Fetch which profiles have already relinked this URL
      try {
        const res = await fetch('/api/relinks')
        if (res.ok) {
          const data = await res.json()
          const relinksByProfile = data.relinksByProfile || {}
          // Set which profiles have this URL relinked
          const profilesWithThisUrl = new Set<number>()
          Object.entries(relinksByProfile).forEach(([profileId, urlIds]) => {
            if ((urlIds as number[]).includes(urlId)) {
              profilesWithThisUrl.add(parseInt(profileId))
            }
          })
          setRelinkedProfileIds(profilesWithThisUrl)
        }
      } catch (error) {
        console.error('Failed to fetch relinks:', error)
      }
      // Show modal to select which profile to relink to
      setShowRelinkModal(urlId)
    } else {
      // No profiles available - show modal anyway to show sign-in message
      setShowRelinkModal(urlId)
    }
  }

  const handleRelink = async (e: React.MouseEvent, urlId: number, profileId: number) => {
    e.stopPropagation()
    setReposting(urlId) // Reuse reposting state for loading indicator
    
    try {
      const res = await fetch('/api/relinks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urlId, profileId })
      })
      
      if (res.ok) {
        const data = await res.json()
        // Update the relinked state based on action
        if (data.action === 'created') {
          setRelinkedProfileIds(prev => new Set([...prev, profileId]))
          setRelinkedUrlIds(prev => new Set([...prev, urlId]))
          // Update relink count for this URL
          setRelinkCounts(prev => {
            const newMap = new Map(prev)
            const currentCount = newMap.get(urlId) || 0
            newMap.set(urlId, currentCount + 1)
            return newMap
          })
          // Refresh data to show the new relink
          if (onDataChange) {
            onDataChange()
          }
        } else if (data.action === 'deleted') {
          setRelinkedProfileIds(prev => {
            const newSet = new Set(prev)
            newSet.delete(profileId)
            return newSet
          })
          // Check if user still has this URL relinked via any other profile
          const stillRelinked = availableProfiles.some(p => 
            p.id !== profileId && relinkedProfileIds.has(p.id)
          )
          if (!stillRelinked) {
            setRelinkedUrlIds(prev => {
              const newSet = new Set(prev)
              newSet.delete(urlId)
              return newSet
            })
          }
          // Update relink count for this URL
          setRelinkCounts(prev => {
            const newMap = new Map(prev)
            const currentCount = newMap.get(urlId) || 0
            newMap.set(urlId, Math.max(0, currentCount - 1))
            return newMap
          })
          
          // Mark URL as removing for fade effect
          setRemovingUrlIds(prev => new Set([...prev, urlId]))
          
          // Refresh data to remove the URL if it should no longer appear
          if (onDataChange) {
            onDataChange()
          }
        }
        // Keep modal open - don't close it or reload
      }
    } catch (error) {
      console.error('Failed to relink:', error)
    } finally {
      setReposting(null)
    }
  }

  const handleLike = async (e: React.MouseEvent, postId: number) => {
    e.preventDefault()
    e.stopPropagation()
    
    if (!session?.user?.email) {
      // Could show sign-in modal here
      return
    }
    
    const wasLiked = likedPostIds.has(postId)
    
    // Optimistically update UI
    setLikedPostIds(prev => {
      const newSet = new Set(prev)
      if (wasLiked) {
        newSet.delete(postId)
      } else {
        newSet.add(postId)
      }
      return newSet
    })
    setLikeCounts(prev => {
      const newMap = new Map(prev)
      const currentCount = newMap.get(postId) || 0
      newMap.set(postId, wasLiked ? Math.max(0, currentCount - 1) : currentCount + 1)
      return newMap
    })
    
    try {
      const res = await fetch('/api/likes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId })
      })
      
      if (res.ok) {
        const data = await res.json()
        // Update with server count
        setLikeCounts(prev => {
          const newMap = new Map(prev)
          newMap.set(postId, data.likeCount)
          return newMap
        })
      } else {
        // Revert on error
        setLikedPostIds(prev => {
          const newSet = new Set(prev)
          if (wasLiked) {
            newSet.add(postId)
          } else {
            newSet.delete(postId)
          }
          return newSet
        })
        setLikeCounts(prev => {
          const newMap = new Map(prev)
          const currentCount = newMap.get(postId) || 0
          newMap.set(postId, wasLiked ? currentCount + 1 : Math.max(0, currentCount - 1))
          return newMap
        })
      }
    } catch (error) {
      console.error('Failed to toggle like:', error)
      // Revert on error
      setLikedPostIds(prev => {
        const newSet = new Set(prev)
        if (wasLiked) {
          newSet.add(postId)
        } else {
          newSet.delete(postId)
        }
        return newSet
      })
    }
  }

  const handleEditUrl = (item: FlatItem) => {
    setEditingItem(item)
    setOpenPostMenuId(null)
    setEditModalOpen(true)
  }

  const handleEditSaved = () => {
    setEditModalOpen(false)
    setEditingItem(null)
    // Trigger data refresh in parent component
    onDataChange?.()
  }
  
  const handleDeletePost = async (postId: number) => {
    if (deletingPostId) return
    
    setDeletingPostId(postId)
    try {
      const response = await fetch(`/api/posts/${postId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
      })
      
      const data = await response.json()
      
      if (response.ok && data.success) {
        // Trigger data refresh in parent component
        setOpenPostMenuId(null)
        onDataChange?.()
      } else {
        console.error('Failed to delete post:', data.error)
      }
    } catch (error) {
      console.error('Delete error:', error)
    } finally {
      setDeletingPostId(null)
    }
  }

  const canManagePost = (item: FlatItem) => {
    if (!loggedInUserProfile) return false
    return (
      item.owner.id === loggedInUserProfile.id ||
      loggedInUserProfile.id === 1 ||
      loggedInUserProfile.id === 2
    )
  }

  const handleCommentSubmit = async (urlId: number, commentText: string) => {
    if (!commentText.trim() || !session?.user?.email || commentingUrlIds.has(urlId)) return

    setCommentingUrlIds(prev => new Set([...prev, urlId]))
    
    // Optimistically add the comment
    if (loggedInUserProfile) {
      const optimisticComment = {
        id: Date.now(), // Temporary ID
        comment: commentText.trim(),
        createdAt: new Date().toISOString(),
        userProfile: {
          id: loggedInUserProfile.id,
          username: loggedInUserProfile.username,
          slug: loggedInUserProfile.slug || loggedInUserProfile.username,
          avatarUrl: loggedInUserProfile.avatarUrl || null
        }
      }
      
      setLocalComments(prev => {
        const newMap = new Map(prev)
        const existingComments = newMap.get(urlId) || []
        newMap.set(urlId, [...existingComments, optimisticComment])
        return newMap
      })
    }

    try {
      // Create a reply post with the comment
      // Find the original post ID for this URL - if we have a postId, use it
      const item = groupedItems.find(i => i.id === urlId)
      const parentPostId = item?.postId
      
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: commentText.trim(),
          parentPostId: parentPostId || undefined
        })
      })

      const data = await res.json()

      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to add comment')
      }

      // Clear input
      setCommentInputs(prev => {
        const newMap = new Map(prev)
        newMap.delete(urlId)
        return newMap
      })

      // Refresh data to get updated comments
      onDataChange?.()
    } catch (error: any) {
      console.error('Comment error:', error)
      // Remove optimistic update on error
      setLocalComments(prev => {
        const newMap = new Map(prev)
        const existingComments = newMap.get(urlId) || []
        if (existingComments.length > 0) {
          existingComments.pop() // Remove last optimistic comment
          if (existingComments.length === 0) {
            newMap.delete(urlId)
          } else {
            newMap.set(urlId, existingComments)
          }
        }
        return newMap
      })
      alert(error?.message || 'Failed to add comment')
    } finally {
      setCommentingUrlIds(prev => {
        const newSet = new Set(prev)
        newSet.delete(urlId)
        return newSet
      })
    }
  }

  // Open reply modal for an item
  const openReplyModal = (item: FlatItem) => {
    setReplyModalItem(item)
    setReplyText('')
  }

  // Close modals on Escape
  useEffect(() => {
    if (!showRelinkModal && !replyModalItem) return
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowRelinkModal(null)
        setReplyModalItem(null)
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [showRelinkModal, replyModalItem])

  // Keep all items in their original order
  const sortedItems = React.useMemo(() => {
    return [...groupedItems]
  }, [groupedItems])


  // Helper function to render modals
  const renderModals = () => {
  return (
    <>
        {/* Relink Modal */}
        {showRelinkModal && mounted && portalEl && createPortal(
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center"
            onClick={() => setShowRelinkModal(null)}
          >
            <div 
              className="p-8 type-small"
              style={{
                backgroundColor: 'var(--c2, #ffffff)',
                color: 'var(--c1, #000000)',
                borderRadius: '0.5rem',
                width: '420px',
                maxWidth: '90vw',
                border: '1px solid var(--c1)',
                padding: '22px 26px 22px 32px'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <div className="type-small" style={{ opacity: 0.9 }}>
                  RELINK TO PROFILE
                </div>
                <button 
                  className="type-small hover:underline" 
                  onClick={() => setShowRelinkModal(null)} 
                  style={{ marginLeft: 'auto', cursor: 'pointer' }}
                >
                  Close
                </button>
              </div>
              <div style={{ height: 1, background: 'color-mix(in srgb, var(--c1) 20%, transparent)', margin: '10px 0 18px' }} />

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {availableProfiles.length === 0 ? (
                  <div className="type-small" style={{ opacity: 0.6, padding: '12px 0' }}>
                    Sign in to relink
                  </div>
                ) : (
                  availableProfiles.map(profile => {
                    const isRelinked = relinkedProfileIds.has(profile.id)
                    return (
                      <button
                        key={profile.id}
                        onClick={(e) => handleRelink(e, showRelinkModal, profile.id)}
                        disabled={reposting === showRelinkModal}
                        className="type-small hover:opacity-80"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          padding: '10px 12px',
                          background: isRelinked 
                            ? 'color-mix(in srgb, var(--c1) 15%, transparent)' 
                            : 'color-mix(in srgb, var(--c1) 5%, transparent)',
                          border: isRelinked
                            ? '2px solid var(--c1)'
                            : '1px solid color-mix(in srgb, var(--c1) 15%, transparent)',
                          borderRadius: '2px',
                          cursor: reposting === showRelinkModal ? 'not-allowed' : 'pointer',
                          opacity: reposting === showRelinkModal ? 0.5 : 1,
                          textAlign: 'left',
                          color: 'inherit',
                          position: 'relative'
                        }}
                      >
                        <Link
                          href={profilePath({ slug: (profile as any).slug, username: profile.username })}
                          onClick={(e) => e.stopPropagation()}
                          style={{ display: 'flex', lineHeight: 0 }}
                        >
                          <img 
                            src={getAvatarUrl(profile.username, profile.avatarUrl)}
                            alt={profile.username}
                            style={{ width: 32, height: 32, objectFit: 'cover', borderRadius: '50%' }}
                          />
                        </Link>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 500 }}>
                            @{profile.username}
                            {isRelinked && (
                              <span style={{ marginLeft: '8px' }}>✓</span>
                            )}
                          </div>
                          {profile.title && <div style={{ opacity: 0.6, fontSize: '12px' }}>{profile.title}</div>}
                        </div>
                        <div className="type-tiny" style={{ opacity: 0.7, fontSize: '12px' }}>
                          {isRelinked ? 'Remove' : 'Relink'}
                        </div>
                      </button>
                    )
                  })
                )}
              </div>
            </div>
          </div>,
          portalEl
        )}

        {/* Edit URL Modal */}
        {editModalOpen && editingItem && editingItem.postId && (
          <EditURLModal
            isOpen={editModalOpen}
            onClose={() => setEditModalOpen(false)}
            urlData={editingItem.url ? {
              id: editingItem.id,
              url: editingItem.url,
              title: editingItem.title ?? null,
              comment: editingItem.comment,
              description: null,
              domain: editingItem.domain ?? null,
              createdAt: editingItem.createdAt ? String(editingItem.createdAt) : new Date().toISOString()
            } : null}
            postData={{
              id: editingItem.postId,
              title: editingItem.url ? null : editingItem.comment,
              owner: {
                id: editingItem.owner.id,
                username: editingItem.owner.username
              }
            }}
            onSaved={handleEditSaved}
          />
        )}

        {/* Reply Modal */}
        {replyModalItem && mounted && portalEl && createPortal(
          <div 
              style={{
              position: 'fixed', 
              top: 0, 
              left: 0, 
              right: 0, 
              bottom: 0, 
              zIndex: 9999, 
              display: 'flex',
              alignItems: 'center', 
              justifyContent: 'center',
              backgroundColor: 'rgba(0, 0, 0, 0.6)', 
              backdropFilter: 'blur(4px)',
              pointerEvents: 'auto'
            }}
            onClick={() => setReplyModalItem(null)}
          >
            <div 
              style={{
                position: 'relative',
                width: '512px',
                maxWidth: '90vw',
                maxHeight: '80vh',
                overflow: 'auto',
                pointerEvents: 'auto',
                cursor: 'auto',
                backgroundColor: 'var(--c1)',
                borderRadius: '12px',
                border: '1px solid color-mix(in srgb, var(--c2) 18%, transparent)',
                padding: '16px'
              }}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {/* Original post card - styled identically */}
              <div style={{ marginBottom: '0' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '44px 1fr', gap: '2px' }}>
                  {/* Avatar */}
                  <div style={{ paddingTop: '2px' }}>
                    {renderAvatar(replyModalItem.owner, 40)}
                  </div>
                  {/* Content */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {/* Meta row */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontFamily: "'PP Neue Montreal', sans-serif", fontSize: '12px', padding: '2px 0', color: 'var(--c2)' }}>
                  <Link href={profilePath(replyModalItem.owner)} onClick={(e) => e.stopPropagation()} style={{ textDecoration: 'none', color: 'inherit', opacity: 0.9 }}>
                    @{replyModalItem.owner.username}
                  </Link>
                  {replyModalItem.domain && (
                    <>
                      <span style={{ opacity: 0.33 }}>from</span>
                      <span style={{ opacity: 0.8 }}>{cleanDomain(replyModalItem.domain)}</span>
                    </>
                  )}
                </div>
                    {/* Card content - top rounded only, outlined */}
                <div style={{ 
                      backgroundColor: 'transparent', 
                  color: 'var(--c2)', 
                  borderRadius: '12px 12px 0 0', 
                      border: '1px solid color-mix(in srgb, var(--c2) 20%, transparent)',
                      borderBottom: 'none',
                  padding: '8px', 
                  display: 'flex', 
                  flexDirection: 'column', 
                  gap: '4px' 
                }}>
                  {/* Title pill if URL exists */}
                  {replyModalItem.url && (
                    <div style={{ padding: '8px 12px', backgroundColor: 'color-mix(in srgb, var(--c2) 10%, transparent)', borderRadius: '12px', display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                      <img 
                        src={`https://www.google.com/s2/favicons?domain=${replyModalItem.domain || ''}&sz=16`}
                        alt=""
                        style={{ width: '16px', height: '16px', flexShrink: 0, marginTop: '2px' }}
                      />
                      <span style={{ fontFamily: "'PP Neue Montreal', sans-serif", fontSize: '12px', fontWeight: 500, opacity: 0.9, color: 'var(--c2)', flex: 1, textAlign: 'left' }}>
                        {replyModalItem.title || 'Untitled'}
                      </span>
                    </div>
                  )}
                  {/* Comment - human-written content in serif */}
                  {replyModalItem.comment && (
                    <div style={{ fontFamily: "serif", fontSize: '15px', lineHeight: 1.5, padding: '4px 4px 0', opacity: 0.9, color: 'var(--c2)' }}>
                      {replyModalItem.comment}
                    </div>
                  )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Reply section - connected to post above */}
              <div style={{ display: 'grid', gridTemplateColumns: '44px 1fr', gap: '2px' }}>
                {/* Your avatar */}
                <div style={{ paddingTop: '10px', display: 'flex', justifyContent: 'flex-end', paddingRight: '4px' }}>
                  {loggedInUserProfile ? renderAvatar({
                    id: loggedInUserProfile.id,
                    username: loggedInUserProfile.username,
                    slug: loggedInUserProfile.slug,
                    avatarUrl: loggedInUserProfile.avatarUrl,
                    color1: loggedInUserProfile.color1 || '#888',
                    color2: loggedInUserProfile.color2 || '#fff'
                  }, 24) : (
                    <div style={{ width: 24, height: 24, borderRadius: '50%', backgroundColor: '#888' }} />
                  )}
                </div>
                {/* Reply card - bottom rounded only, outlined */}
                <div style={{ 
                  backgroundColor: 'transparent', 
                  color: 'var(--c2)', 
                  borderRadius: '0 0 16px 16px',
                  borderBottom: '1px solid color-mix(in srgb, var(--c2) 20%, transparent)',
                  borderTop: 'none',
                  padding: '0', 
                  display: 'flex', 
                  flexDirection: 'column', 
                  gap: '0' 
                }}>
                  {/* Horizontal divider */}
                  <div style={{ height: '1px', backgroundColor: 'var(--c2)', opacity: 0.15, margin: '0 12px' }} />
                  
                  <div style={{ padding: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {/* Replying to indicator */}
                    <div style={{ fontFamily: "'PP Neue Montreal', sans-serif", fontSize: '12px', color: 'var(--c2)', opacity: 0.6 }}>
                      Replying to @{replyModalItem.owner.username}
                    </div>
                    
                    {/* Single input for URL or text */}
                    <textarea
                      autoFocus
                      placeholder="paste URL or write a reply..."
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={async (e) => {
                        if (e.key === 'Enter' && !e.shiftKey && replyText.trim() && !submittingReply) {
                          e.preventDefault()
                          
                          setSubmittingReply(true)
                          try {
                            const response = await fetch('/api/posts', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                rawText: replyText.trim(),
                                parentPostId: replyModalItem.postId
                              })
                            })
                            
                            if (response.ok) {
                              // Update repliedPostIds to fill the icon immediately
                              if (replyModalItem.postId) {
                                setRepliedPostIds(prev => new Set([...prev, replyModalItem.postId!]))
                                // Increment reply count optimistically
                                setReplyCounts(prev => {
                                  const newMap = new Map(prev)
                                  const current = newMap.get(replyModalItem.postId!) || 0
                                  newMap.set(replyModalItem.postId!, current + 1)
                                  return newMap
                                })
                              }
                              setReplyModalItem(null)
                              setReplyText('')
                              if (onDataChange) onDataChange()
                            } else {
                              const data = await response.json()
                              if (response.status === 401) {
                                alert('Please sign in to reply')
                              }
                            }
                          } catch (error) {
                            console.error('Failed to post reply:', error)
                          } finally {
                            setSubmittingReply(false)
                          }
                        }
                      }}
                      style={{ 
                        width: '100%',
                        minHeight: '60px',
                        padding: '8px 12px',
                        backgroundColor: 'color-mix(in srgb, var(--c2) 10%, transparent)',
                        border: 'none',
                        borderRadius: '8px',
                        fontFamily: "'PP Neue Montreal', sans-serif",
                        fontSize: '13px',
                        color: 'var(--c2)',
                        outline: 'none',
                        resize: 'vertical',
                        boxSizing: 'border-box'
                      }}
                    />
                    
                    {/* Submit button row */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => setReplyModalItem(null)}
                        style={{ 
                          padding: '6px 12px',
                          backgroundColor: 'transparent',
                          border: '1px solid color-mix(in srgb, var(--c2) 30%, transparent)',
                          borderRadius: '6px',
                          fontFamily: "'PP Neue Montreal', sans-serif",
                          fontSize: '11px',
                          color: 'var(--c2)',
                          cursor: 'pointer',
                          opacity: 0.7
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!replyText.trim()) return
                          
                          setSubmittingReply(true)
                          try {
                            const response = await fetch('/api/posts', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                rawText: replyText.trim(),
                                parentPostId: replyModalItem.postId
                              })
                            })
                            
                            if (response.ok) {
                              // Update repliedPostIds to fill the icon immediately
                              if (replyModalItem.postId) {
                                setRepliedPostIds(prev => new Set([...prev, replyModalItem.postId!]))
                                // Increment reply count optimistically
                                setReplyCounts(prev => {
                                  const newMap = new Map(prev)
                                  const current = newMap.get(replyModalItem.postId!) || 0
                                  newMap.set(replyModalItem.postId!, current + 1)
                                  return newMap
                                })
                              }
                              setReplyModalItem(null)
                              setReplyText('')
                              if (onDataChange) onDataChange()
                            } else {
                              const data = await response.json()
                              console.error('Reply failed:', data.error || 'Unknown error')
                              if (response.status === 401) {
                                alert('Please sign in to reply')
                              }
                            }
                          } catch (error) {
                            console.error('Failed to post reply:', error)
                          } finally {
                            setSubmittingReply(false)
                          }
                        }}
                        disabled={!replyText.trim() || submittingReply}
                        style={{
                          padding: '6px 12px',
                          backgroundColor: 'var(--c2)',
                          border: 'none',
                          borderRadius: '6px',
                          fontFamily: "'PP Neue Montreal', sans-serif",
                          fontSize: '11px',
                          fontWeight: 500,
                          color: 'var(--c1)',
                          cursor: !replyText.trim() || submittingReply ? 'not-allowed' : 'pointer',
                          opacity: !replyText.trim() || submittingReply ? 0.5 : 1
                        }}
                      >
                        {submittingReply ? 'Posting...' : 'Reply'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          portalEl
        )}
      </>
    )
  }

  // Helper to render stats icons (reply, relink, save) - left-aligned at bottom of card
  const renderStatsIcons = (item: FlatItem, saved: boolean) => {
    const replyCount = item.replies?.length || 0
    
    return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
      {/* Reply button with count */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        <button
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setReplyModalItem(item); setReplyText(''); }}
          title="Reply"
          style={{ cursor: 'pointer', background: 'transparent', border: 'none', color: 'inherit', padding: 0, opacity: 0.3, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'opacity 0.15s ease' }}
          onMouseEnter={(e) => e.currentTarget.style.opacity = '1'}
          onMouseLeave={(e) => e.currentTarget.style.opacity = '0.3'}
        >
          <svg width="12" height="12" viewBox="0 0 157.78 157.78" fill="none" stroke="currentColor" strokeWidth="10">
            <path d="M0,0H78.89C122.43,0,157.78,35.35,157.78,78.89h0c0,43.54-35.35,78.89-78.89,78.89h0C35.35,157.78,0,122.43,0,78.89V0H0Z"/>
          </svg>
        </button>
        {replyCount > 0 && (
          <span style={{ fontSize: '10px', opacity: 0.5, fontFamily: "'PP Neue Montreal', sans-serif", color: 'inherit' }}>
            {replyCount}
                      </span>
                    )}
      </div>
                    
      {/* Relink button with count */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <button
                      onClick={(e) => handleRelinkButtonClick(e, item.id)}
                      title="Relink"
          style={{ cursor: 'pointer', background: 'transparent', border: 'none', color: 'inherit', padding: 0, opacity: 0.3, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'opacity 0.15s ease' }}
                      onMouseEnter={(e) => e.currentTarget.style.opacity = '1'}
          onMouseLeave={(e) => e.currentTarget.style.opacity = '0.3'}
                    >
                      <svg width="12" height="12" viewBox="0 0 9.04 9.09" xmlns="http://www.w3.org/2000/svg">
            <path d="M9.04,4.52c0,1.01-.34,1.94-.9,2.69-.2,.27-.62,.13-.62-.2,0-.49-.13-1.01-.43-1.52-.53-.93-1.56-1.43-2.64-1.46-1.07-.03-1.94-.92-1.94-2C2.52,1.07,3.19,.25,4.11,.06v-.02c.13-.02,.26-.04,.4-.04,2.5,0,4.52,2.02,4.52,4.52Zm-4.45,.55c-1.07-.03-2.1-.53-2.64-1.46-.29-.51-.42-1.03-.43-1.52,0-.33-.42-.47-.62-.2-.56,.75-.9,1.67-.9,2.69,0,2.5,2.02,4.52,4.52,4.52,.14,0,.27-.03,.41-.04v-.02c.92-.19,1.59-1.01,1.59-1.96,0-1.08-.86-1.97-1.94-2Z" fill="currentColor" opacity="0.3"/>
                      </svg>
                    </button>
        {(relinkCounts.get(item.id) || item.relinks?.length || 0) > 0 && (
          <span style={{ fontSize: '10px', opacity: 0.5, fontFamily: "'PP Neue Montreal', sans-serif", color: 'inherit' }}>
            {relinkCounts.get(item.id) || item.relinks?.length || 0}
                      </span>
                    )}
      </div>
                    
      {/* Save button with count */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <button
                      onClick={async (e) => {
            e.preventDefault(); e.stopPropagation()
                        const wasSaved = saved
            setSaveCounts(prev => { const newMap = new Map(prev); newMap.set(item.id, wasSaved ? Math.max(0, (newMap.get(item.id) ?? item.saves ?? 0) - 1) : (newMap.get(item.id) ?? item.saves ?? 0) + 1); return newMap })
                        try {
                          if (item.url) await toggleSave({ id: item.id, url: item.url, title: item.title ?? null, domain: item.domain ?? null })
              const saveRes = await fetch('/api/urls/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urlId: item.id, action: wasSaved ? 'unsave' : 'save' }) })
              if (saveRes.ok) { const saveData = await saveRes.json(); if (saveData.success && typeof saveData.newSaveCount === 'number') { setSaveCounts(prev => { const newMap = new Map(prev); newMap.set(item.id, saveData.newSaveCount); return newMap }) } }
            } catch { setSaveCounts(prev => { const newMap = new Map(prev); newMap.set(item.id, wasSaved ? (newMap.get(item.id) ?? 0) + 1 : Math.max(0, (newMap.get(item.id) ?? 0) - 1)); return newMap }) }
          }}
          title="Save"
          style={{ cursor: 'pointer', background: 'transparent', border: 'none', color: 'inherit', padding: 0, opacity: 0.3, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'opacity 0.15s ease' }}
                      onMouseEnter={(e) => e.currentTarget.style.opacity = '1'}
          onMouseLeave={(e) => e.currentTarget.style.opacity = '0.3'}
                    >
                      <svg width="10" height="10" viewBox="0 0 10 9.58" xmlns="http://www.w3.org/2000/svg">
            <path d="M4.61,8.07l-1.89,1.38c-.52,.38-1.23-.13-1.03-.75l.73-2.22c.09-.28,0-.58-.24-.75L.28,4.36C-.25,3.98,.02,3.15,.67,3.15H3.01c.29,0,.55-.18,.64-.46L4.36,.46c.2-.62,1.07-.62,1.27,0l.72,2.23c.09,.28,.35,.46,.64,.46h2.34c.65,0,.92,.82,.39,1.2l-1.9,1.37c-.24,.17-.33,.47-.24,.75l.73,2.22c.2,.62-.5,1.13-1.03,.75l-1.89-1.38c-.23-.17-.55-.17-.79,0Z" fill="currentColor" opacity="0.3"/>
                      </svg>
                    </button>
        {(saveCounts.get(item.id) ?? item.saves ?? 0) > 0 && (
          <span style={{ fontSize: '10px', opacity: 0.5, fontFamily: "'PP Neue Montreal', sans-serif", color: 'inherit' }}>
            {saveCounts.get(item.id) ?? item.saves ?? 0}
          </span>
        )}
                  </div>
                  
      {/* Like button with count */}
      {item.postId && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <button
            onClick={(e) => handleLike(e, item.postId!)}
            title={likedPostIds.has(item.postId) ? "Unlike" : "Like"}
            style={{ 
              cursor: 'pointer', 
              background: 'transparent', 
              border: 'none', 
              color: 'inherit', 
              padding: 0, 
              opacity: likedPostIds.has(item.postId) ? 0.85 : 0.3, 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              transition: 'opacity 0.15s ease' 
            }}
            onMouseEnter={(e) => { if (!likedPostIds.has(item.postId!)) e.currentTarget.style.opacity = '1' }}
            onMouseLeave={(e) => { if (!likedPostIds.has(item.postId!)) e.currentTarget.style.opacity = '0.3' }}
          >
            <svg width="12" height="11" viewBox="0 0 98.58 86.86" fill={likedPostIds.has(item.postId) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="6">
              <path d="M44.45,2.8L.76,78.47c-2.15,3.73,.54,8.39,4.84,8.39H92.98c4.3,0,6.99-4.66,4.84-8.39L54.13,2.8c-2.15-3.73-7.53-3.73-9.68,0Z"/>
            </svg>
          </button>
          {(likeCounts.get(item.postId) ?? item.likeCount ?? 0) > 0 && (
            <span style={{ 
              fontSize: '10px', 
              opacity: likedPostIds.has(item.postId) ? 0.85 : 0.5, 
              fontFamily: "'PP Neue Montreal', sans-serif", 
              color: 'inherit' 
            }}>
              {likeCounts.get(item.postId) ?? item.likeCount ?? 0}
            </span>
          )}
        </div>
      )}
                </div>
  )}

  // Helper to render avatar
  const renderAvatar = (owner: FlatItem['owner'], size: number = 32) => (
    <Link 
      href={profilePath(owner)} 
      onClick={(e) => e.stopPropagation()} 
      style={{ display: 'flex', alignItems: 'flex-start', flexShrink: 0 }}
    >
      {owner.avatarUrl ? (
        <img
          src={getAvatarUrl(owner.username, owner.avatarUrl)}
          alt={`@${owner.username}`}
          style={{ width: size, height: size, objectFit: 'cover', borderRadius: '50%', flexShrink: 0 }}
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                    />
                  ) : (
        <div style={{ width: size, height: size, borderRadius: '50%', backgroundColor: owner.color1, flexShrink: 0 }} />
      )}
    </Link>
  )

  // Helper to copy URL to clipboard
  const handleCopyUrl = (url: string, e: React.MouseEvent) => {
                          e.preventDefault()
                          e.stopPropagation()
    navigator.clipboard.writeText(url)
  }

  // ==========================================
  // URL PILL - The iconic browser address bar reference
  // ==========================================
  
  const renderURLPill = (item: FlatItem) => {
    if (!item.url) return null
    
    // Clean URL for display (remove protocol, keep path)
    const displayUrl = item.url.replace(/^https?:\/\//, '').replace(/\/$/, '')
    
    return (
      <div 
        className="url-pill"
        style={{ 
          padding: '8px 10px', 
          background: 'transparent',
          border: '1px solid color-mix(in srgb, var(--c2) 12%, transparent)',
          borderRadius: '10px',
          display: 'flex', 
          alignItems: 'center', 
          gap: '10px', 
          minWidth: 0, 
          maxWidth: '100%',
          transition: 'all 0.25s ease',
          cursor: 'pointer'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--c2) 22%, transparent)'
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--c2) 12%, transparent)'
        }}
        onMouseDown={(e) => {
          e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--c2) 28%, transparent)'
        }}
        onMouseUp={(e) => {
          e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--c2) 22%, transparent)'
        }}
      >
        {/* Favicon - 28px to span both rows nicely */}
        <img 
          src={`https://www.google.com/s2/favicons?domain=${item.domain || new URL(item.url).hostname}&sz=64`}
          alt=""
          style={{ width: '28px', height: '28px', flexShrink: 0, borderRadius: '4px', alignSelf: 'flex-start', marginTop: '2px' }}
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
        />
        
        {/* Title + Description + Full URL stacked */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0' }}>
          {/* Page title - wraps to multiple lines, heavier weight */}
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
            style={{ 
              fontFamily: "'Inter', sans-serif", 
              fontSize: '14px', 
              fontWeight: 600, 
              color: 'var(--c2)',
              opacity: 0.75,
              textDecoration: 'none', 
              lineHeight: 1.4
            }}
            onMouseEnter={(e) => e.currentTarget.style.textDecoration = 'underline'}
            onMouseLeave={(e) => e.currentTarget.style.textDecoration = 'none'}
          >
            {item.title || 'Untitled'}
          </a>
          
          {/* Full URL */}
          <span style={{
            fontFamily: "'Inter', sans-serif",
            fontSize: '12px',
            color: 'var(--c2)',
            opacity: 0.4,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            lineHeight: 1.3
          }}>
            {displayUrl}
          </span>
        </div>
        
        {/* Copy button */}
        {item.url && <button
          onClick={(e) => handleCopyUrl(item.url!, e)}
          style={{
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            padding: '4px',
            color: 'var(--c2)',
            opacity: 0.35,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '4px',
            transition: 'opacity 0.15s ease'
          }}
          onMouseEnter={(e) => e.currentTarget.style.opacity = '0.7'}
          onMouseLeave={(e) => e.currentTarget.style.opacity = '0.35'}
          title="Copy URL"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
        </button>}
      </div>
    )
  }
  
  // Alias for compatibility
  const renderTitlePill = renderURLPill

  // ==========================================
  // BROWSER WINDOW - URL card with randomized gradient background
  // Detection order: YouTube > Twitter Tweet > Twitter Profile > Substack > Wikipedia > Image > PDF > SmartIframe
  // ==========================================
  
  const renderBrowserWindow = (
    item: FlatItem,
    options: {
      isReply?: boolean;
      replyToOwner?: { username: string; slug?: string };
      itemIndex?: number;
    } = {}
  ) => {
    if (!item.url) return null
    
    const { itemIndex = 0 } = options
    
    // Clean URL for display (remove protocol, keep path)
    const displayUrl = item.url.replace(/^https?:\/\//, '').replace(/\/$/, '').replace(/^www\./, '')
    
    // Detect content types using utilities from @/lib/utils
    const youtubeId = getYouTubeVideoId(item.url)
    const isTweet = isTwitterTweetUrl(item.url)
    const isTwitterProfile = isTwitterProfileUrl(item.url)
    const isSubstack = isSubstackUrl(item.url)
    const isImage = isImageUrl(item.url)
    const isPdf = isPdfUrl(item.url)
    
    // Generate randomized gradient based on item index and id
    const baseAngles = [45, 180, 90, 270, 135, 315, 0, 225]
    const baseAngle = baseAngles[itemIndex % 8]
    const variation = ((item.id * 17) % 31) - 15
    const gradientAngle = (baseAngle + variation + 360) % 360
    const gradientType = item.id % 2
    
    // Same opacities, but hover inverts which side is high vs low
    const high = 'color-mix(in srgb, var(--c2) 8%, transparent)'
    const low = 'color-mix(in srgb, var(--c2) 4%, transparent)'
    
    const getGradient = (inverted: boolean = false) => {
      const type = inverted ? 1 - gradientType : gradientType
      return type === 0 
        ? `linear-gradient(${gradientAngle}deg, ${high} 0%, ${low} 100%)`
        : `linear-gradient(${gradientAngle}deg, ${low} 0%, ${high} 100%)`
    }
    
    // Card wrapper styles - outline style, asymmetric corners (top-left square)
    const cardWrapperStyle: React.CSSProperties = {
      background: 'transparent',
      border: '1px solid color-mix(in srgb, var(--c2) 12%, transparent)',
      borderRadius: '10px',
      overflow: 'hidden',
      cursor: 'default',
      transition: 'all 0.2s ease'
    }
    
    // Hover handlers for outline style
    const handleMouseEnter = (e: React.MouseEvent<HTMLDivElement>) => {
      e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--c2) 22%, transparent)'
    }
    const handleMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
      e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--c2) 12%, transparent)'
    }
    
    // Check saved and visited status for dots
    const saved = isSaved(item.id)
    const visited = isVisited(item.id)
    
    // Combined card content: thumbnail left, all text right, icons top-right
    const renderTopRow = () => null // Not used anymore
    
    const renderMiddleRow = () => (
      <div style={{
            display: 'flex',
        position: 'relative'
          }}>
        {/* Thumbnail - flush to left edge */}
        <a 
          href={item.url || '#'}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
          style={{ 
            width: '88px',
            minHeight: '76px',
            flexShrink: 0,
            backgroundColor: 'color-mix(in srgb, var(--c2) 6%, transparent)',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'opacity 0.15s ease',
            borderRight: '1px solid color-mix(in srgb, var(--c2) 10%, transparent)'
          }}
          onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.85' }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = '1' }}
        >
          {item.image1 ? (
                <img 
              src={item.image1}
                  alt=""
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover'
                  }}
              onError={(e) => {
                e.currentTarget.style.display = 'none'
                e.currentTarget.parentElement!.innerHTML = `
                  <img 
                    src="https://www.google.com/s2/favicons?domain=${item.domain}&sz=64"
                    style="width: 32px; height: 32px; opacity: 0.3"
                  />
                `
              }}
            />
          ) : (
            <img 
              src={`https://www.google.com/s2/favicons?domain=${item.domain}&sz=64`}
              alt=""
              style={{ width: '32px', height: '32px', opacity: 0.3 }}
            />
          )}
        </a>
        
        {/* URL + Title + Description - stacked to the right of thumbnail */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px', padding: '10px 14px 10px 12px' }}>
          {/* Raw URL - 1 line */}
          <a
            href={item.url || '#'}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
            style={{
              fontFamily: "'Inter', sans-serif",
              fontSize: '12px',
              fontWeight: 400,
              letterSpacing: '-0.02em',
              color: 'var(--c2)',
              opacity: 0.4,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              paddingRight: '40px',
              lineHeight: 1.4,
              cursor: 'pointer',
              textDecoration: 'none',
              display: 'block',
              width: 'fit-content',
              maxWidth: '100%'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
            onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
          >
            {displayUrl}
          </a>
          {/* Title - 1 line, heavier weight */}
          <a
            href={item.url || '#'}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
            style={{ 
              fontFamily: "'Inter', sans-serif",
              fontSize: '14px',
              fontWeight: 600,
              letterSpacing: '-0.03em',
              color: 'var(--c2)',
              opacity: 0.75,
              lineHeight: 1.4,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              cursor: 'pointer',
              textDecoration: 'none',
              display: 'block',
              width: 'fit-content',
              maxWidth: '100%'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
            onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
          >
            {item.title || item.domain}
          </a>
          {/* Description - 1 line max */}
            {item.description && (
            <a
              href={item.url || '#'}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
              style={{ 
                fontFamily: "'Inter', sans-serif",
                fontSize: '12px',
                fontWeight: 400,
                letterSpacing: '-0.02em',
                color: 'var(--c2)',
                opacity: 0.5,
                lineHeight: 1.4,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                cursor: 'pointer',
                textDecoration: 'none',
                display: 'block',
                width: 'fit-content',
                maxWidth: '100%'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
              onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
            >
                {item.description}
            </a>
          )}
        </div>
        
        {/* Icons - absolute positioned top right */}
        <div style={{
          position: 'absolute',
          top: '10px',
          right: '12px',
          display: 'flex',
          alignItems: 'center',
          gap: '6px'
        }}>
          {/* Copy button */}
          <button
            onClick={(e) => {
              e.stopPropagation()
              navigator.clipboard.writeText(item.url || '')
            }}
            title="Copy URL"
            style={{
              cursor: 'pointer',
              background: 'transparent',
              border: 'none',
              color: 'var(--c2)',
              padding: 0,
              opacity: 0.25,
              display: 'flex',
              alignItems: 'center',
              transition: 'opacity 0.15s ease',
              flexShrink: 0
            }}
            onMouseEnter={(e) => e.currentTarget.style.opacity = '0.7'}
            onMouseLeave={(e) => e.currentTarget.style.opacity = '0.25'}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
          </button>
          {/* Favicon - links to domain page */}
          <Link 
            href={`/${item.domain?.replace(/^www\./, '') || ''}`}
            onClick={(e) => e.stopPropagation()}
            style={{ 
              display: 'flex',
              alignItems: 'center',
              transition: 'opacity 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.7' }}
            onMouseLeave={(e) => { e.currentTarget.style.opacity = '1' }}
          >
            <img 
              src={`https://www.google.com/s2/favicons?domain=${item.domain}&sz=32`}
              alt=""
              style={{ 
                width: '14px', 
                height: '14px', 
                flexShrink: 0,
                borderRadius: '2px'
              }}
              onError={(e) => { e.currentTarget.style.display = 'none' }}
            />
          </Link>
      </div>
    </div>
    )
          
    // Bottom divider - hidden
    const renderBottomDivider = () => null
    
    // 1. YouTube - 128px thumbnail, click to expand to full embed
    if (youtubeId) {
      const isExpanded = expandedMedia.has(item.id)
      
      if (isExpanded) {
        // Full embed view - video plays inline with browser chrome bar at top
        // autoplay=1 only triggers on initial iframe mount; React preserves the iframe
        // across re-renders as long as the key (item.id) stays the same
        return (
          <div 
            className="browser-window browser-youtube"
            style={cardWrapperStyle}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          >
            {/* Browser chrome bar - click empty space to collapse video */}
            <div 
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setExpandedMedia(prev => { const next = new Set(prev); next.delete(item.id); return next }) }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 12px',
                borderBottom: '1px solid color-mix(in srgb, var(--c2) 10%, transparent)',
                cursor: 'pointer',
                position: 'relative',
                zIndex: 2
              }}
            >
              {/* URL text - only as wide as its content; clicking opens in new window */}
              <a
                href={item.url || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => { e.stopPropagation(); }}
                style={{
                  fontFamily: "'Inter', sans-serif",
                  fontSize: '12px',
                  fontWeight: 400,
                  letterSpacing: '-0.02em',
                  color: 'var(--c2)',
                  opacity: 0.4,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  textDecoration: 'none',
                  minWidth: 0,
                  maxWidth: '60%',
                  cursor: 'pointer',
                  flexShrink: 1
                }}
                onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline'; e.currentTarget.style.opacity = '0.6' }}
                onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none'; e.currentTarget.style.opacity = '0.4' }}
              >
                {displayUrl}
              </a>
              {/* Spacer - clickable area that belongs to parent (collapses) */}
              <div style={{ flex: 1 }} />
              {/* Copy button */}
              <button
                onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(item.url || '') }}
                title="Copy URL"
                style={{
                  cursor: 'pointer',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--c2)',
                  padding: 0,
                  opacity: 0.25,
                  display: 'flex',
                  alignItems: 'center',
                  transition: 'opacity 0.15s ease',
                  flexShrink: 0
                }}
                onMouseEnter={(e) => e.currentTarget.style.opacity = '0.7'}
                onMouseLeave={(e) => e.currentTarget.style.opacity = '0.25'}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
              </button>
              {/* Favicon - links to domain page */}
              <Link 
                href={`/${item.domain?.replace(/^www\./, '') || ''}`}
                onClick={(e) => e.stopPropagation()}
                style={{ 
                  display: 'flex',
                  alignItems: 'center',
                  transition: 'opacity 0.15s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.7' }}
                onMouseLeave={(e) => { e.currentTarget.style.opacity = '1' }}
              >
                <img 
                  src={`https://www.google.com/s2/favicons?domain=${item.domain}&sz=32`}
                  alt=""
                  style={{ width: '14px', height: '14px', flexShrink: 0, borderRadius: '2px' }}
                  onError={(e) => { e.currentTarget.style.display = 'none' }}
                />
              </Link>
            </div>
            {/* Video embed - flush below chrome bar, no autoplay */}
            <div style={{ position: 'relative', paddingBottom: '56.25%', height: 0, overflow: 'hidden' }}>
              <iframe
                key={`yt-${item.id}`}
                src={`https://www.youtube.com/embed/${youtubeId}?rel=0`}
                title={item.title || 'YouTube video'}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: '100%',
                  border: 'none'
                }}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        )
      }
      
      // Collapsed thumbnail view - YouTube specific with play button
      // Clicking background (anything not spoken for) expands the video
      return (
        <div 
          className="browser-window browser-youtube"
          style={{ ...cardWrapperStyle, cursor: 'pointer' }}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setExpandedMedia(prev => new Set(prev).add(item.id)) }}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          {/* YouTube card: thumbnail left flush, vertical separator, text right, icons top-right */}
          <div style={{
            display: 'flex',
            position: 'relative'
          }}>
            {/* YouTube Thumbnail with play button - flush to edge */}
            <div 
              style={{
                width: '88px',
                minHeight: '76px',
                flexShrink: 0,
                overflow: 'hidden',
                position: 'relative',
                backgroundColor: '#000',
                cursor: 'pointer',
                transition: 'opacity 0.15s ease',
                borderRight: '1px solid color-mix(in srgb, var(--c2) 10%, transparent)'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.9' }}
              onMouseLeave={(e) => { e.currentTarget.style.opacity = '1' }}
            >
              <img 
                src={`https://img.youtube.com/vi/${youtubeId}/mqdefault.jpg`}
                alt=""
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
              {/* Play button overlay */}
              <div style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                width: '24px',
                height: '24px',
                backgroundColor: 'rgba(255, 0, 0, 0.9)',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="white">
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
              </div>
            </div>
            
            {/* URL + Title + Description - stacked to the right of thumbnail */}
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px', padding: '10px 14px 10px 12px' }}>
              {/* Raw URL - 1 line */}
              <a
                href={item.url || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
                style={{
                  fontFamily: "'Inter', sans-serif",
                  fontSize: '12px',
                  fontWeight: 400,
                  letterSpacing: '-0.02em',
                  color: 'var(--c2)',
                  opacity: 0.4,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  paddingRight: '40px',
                  lineHeight: 1.4,
                  cursor: 'pointer',
                  textDecoration: 'none',
                  display: 'block',
                  width: 'fit-content',
                  maxWidth: '100%'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
                onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
              >
                {displayUrl}
              </a>
              {/* Title - 1 line, heavier weight */}
              <a
                href={item.url || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
                style={{
                fontFamily: "'Inter', sans-serif",
                fontSize: '14px',
                fontWeight: 600,
                letterSpacing: '-0.03em',
                color: 'var(--c2)',
                opacity: 0.75,
                lineHeight: 1.4,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                cursor: 'pointer',
                textDecoration: 'none',
                display: 'block',
                width: 'fit-content',
                maxWidth: '100%'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
              onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
              >
                {item.title || 'YouTube Video'}
              </a>
              {/* Description - 1 line max */}
            {item.description && (
              <a
                href={item.url || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
                style={{ 
                  fontFamily: "'Inter', sans-serif",
                  fontSize: '12px',
                  fontWeight: 400,
                  letterSpacing: '-0.02em',
                  color: 'var(--c2)',
                  opacity: 0.5,
                  lineHeight: 1.4,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  cursor: 'pointer',
                  textDecoration: 'none',
                  display: 'block',
                  width: 'fit-content',
                  maxWidth: '100%'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
                onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
              >
                {item.description}
              </a>
            )}
            </div>
            
            {/* Icons - absolute positioned top right */}
            <div style={{
              position: 'absolute',
              top: '10px',
              right: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              {/* Copy button */}
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  navigator.clipboard.writeText(item.url || '')
                }}
                title="Copy URL"
                style={{
                  cursor: 'pointer',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--c2)',
                  padding: 0,
                  opacity: 0.25,
                  display: 'flex',
                  alignItems: 'center',
                  transition: 'opacity 0.15s ease',
                  flexShrink: 0
                }}
                onMouseEnter={(e) => e.currentTarget.style.opacity = '0.7'}
                onMouseLeave={(e) => e.currentTarget.style.opacity = '0.25'}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
              </button>
              {/* Favicon - links to domain page */}
              <Link 
                href={`/${item.domain?.replace(/^www\./, '') || ''}`}
                onClick={(e) => e.stopPropagation()}
                style={{ 
                  display: 'flex',
                  alignItems: 'center',
                  transition: 'opacity 0.15s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.7' }}
                onMouseLeave={(e) => { e.currentTarget.style.opacity = '1' }}
              >
                <img 
                  src={`https://www.google.com/s2/favicons?domain=${item.domain}&sz=32`}
                  alt=""
                  style={{ 
                    width: '14px', 
                    height: '14px', 
                    flexShrink: 0,
                    borderRadius: '2px'
                  }}
                  onError={(e) => { e.currentTarget.style.display = 'none' }}
                />
              </Link>
          </div>
        </div>
          {renderBottomDivider()}
      </div>
    )
  }

    // 2. Twitter/X Tweet - Circular avatar with text to the right
    if (isTweet) {
      const twitterUsername = getTwitterUsername(item.url)
      // Iframely puts tweet content in description
      let tweetText = item.description || ''
      // Remove "— Author (@handle) Date" suffix that Iframely appends
      tweetText = tweetText.replace(/—\s*[\w\s]+\(@\w+\)\s*\w+\s*\d+,?\s*\d*\s*$/i, '').trim()
      // Extract display name from title (format: "DisplayName on Twitter / X")
      const displayName = item.title?.replace(/ on (Twitter|X).*$/i, '').trim() || twitterUsername || 'X User'
      
      // Check if we have a tweet media image (not a screenshot or profile pic)
      const hasTweetMedia = item.image1 && 
        (item.image1.includes('pbs.twimg.com/media/') || 
         item.image1.includes('pbs.twimg.com/ext_tw_video_thumb/'))

      // Consistent text style
      const textStyle: React.CSSProperties = {
        fontFamily: "'Inter', sans-serif",
        fontSize: '12px',
        fontWeight: 500,
        letterSpacing: '-0.05em',
        color: 'var(--c2)',
        opacity: 0.6,
        lineHeight: 1.4,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        cursor: 'pointer'
      }

    return (
        <div 
          className="browser-window browser-tweet"
          style={cardWrapperStyle}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          {/* Tweet card: circular avatar left, all text right, icons top-right */}
          <div style={{ 
            display: 'flex', 
              gap: '10px',
            padding: '10px 12px 12px 10px',
            position: 'relative'
            }}>
            {/* Circular avatar - same width as thumbnail for alignment */}
            <a
              href={item.url || '#'}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
              style={{
                width: '54px',
                height: '54px',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'opacity 0.15s ease, transform 0.15s ease'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.85'; e.currentTarget.style.transform = 'scale(1.02)' }}
              onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.transform = 'scale(1)' }}
            >
              <div style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                backgroundColor: '#1d9bf0',
                backgroundImage: `url(https://unavatar.io/twitter/${twitterUsername})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                {/* Fallback initial if image fails to load */}
              </div>
            </a>
            
            {/* URL + Display Name + Tweet text - stacked to the right */}
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}>
              {/* Raw URL */}
              <a
                href={item.url || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
                style={{ ...textStyle, paddingRight: '40px', textDecoration: 'none', display: 'block', width: 'fit-content', maxWidth: '100%' }}
                onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
                onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
              >
                {displayUrl}
              </a>
              {/* Display Name + Handle */}
              <a
                href={item.url || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
                style={{ ...textStyle, fontWeight: 500, textDecoration: 'none', display: 'block', width: 'fit-content', maxWidth: '100%' }}
                onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
                onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
              >
                {displayName} @{twitterUsername}
              </a>
              {/* Tweet text preview */}
              <a
                href={item.url || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
                style={{ ...textStyle, textDecoration: 'none', display: 'block', width: 'fit-content', maxWidth: '100%' }}
                onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
                onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
              >
                {tweetText || 'View tweet on X →'}
              </a>
            </div>
            
            {/* Icons - absolute positioned top right */}
            <div style={{
              position: 'absolute',
              top: '10px',
              right: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  navigator.clipboard.writeText(item.url || '')
                }}
                title="Copy URL"
                style={{
                  cursor: 'pointer',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--c2)',
                  padding: 0,
                  opacity: 0.25,
                  display: 'flex',
                  alignItems: 'center',
                  transition: 'opacity 0.15s ease',
                  flexShrink: 0
                }}
                onMouseEnter={(e) => e.currentTarget.style.opacity = '0.7'}
                onMouseLeave={(e) => e.currentTarget.style.opacity = '0.25'}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
              </button>
              <img 
                src={`https://www.google.com/s2/favicons?domain=x.com&sz=32`}
                alt=""
            style={{
                  width: '14px', 
                  height: '14px', 
                  flexShrink: 0,
                  borderRadius: '2px'
                }}
                onError={(e) => { e.currentTarget.style.display = 'none' }}
              />
            </div>
          </div>
          {renderBottomDivider()}
        </div>
      )
    }
    
    // 3. Twitter/X Profile - treated like normal website with rectangle thumbnail
    if (isTwitterProfile) {
      const twitterUsername = getTwitterUsername(item.url)
      // Extract display name from title (format: "DisplayName (@handle) on X")
      let displayName = item.title?.replace(/\s*\(@\w+\)\s*on\s*(Twitter|X).*$/i, '').trim()
      if (!displayName || displayName.startsWith('@')) {
        displayName = twitterUsername || 'X User'
      }

      // Consistent text style
      const textStyle: React.CSSProperties = {
        fontFamily: "'Inter', sans-serif",
        fontSize: '12px',
        fontWeight: 500,
        letterSpacing: '-0.05em',
        color: 'var(--c2)',
        opacity: 0.6,
        lineHeight: 1.4,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        cursor: 'pointer'
      }
      
      return (
        <div 
          className="browser-window browser-twitter-profile"
          style={cardWrapperStyle}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          {/* Profile card: rectangle thumbnail left flush, vertical separator, all text right, icons top-right */}
          <div style={{ 
            display: 'flex', 
            position: 'relative'
            }}>
            {/* Rectangle thumbnail with profile pic or avatar fallback - flush to edge */}
            <a
              href={item.url || '#'}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
              style={{
                width: '88px',
                minHeight: '76px',
                flexShrink: 0,
                backgroundColor: 'color-mix(in srgb, var(--c2) 6%, transparent)',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'opacity 0.15s ease',
                borderRight: '1px solid color-mix(in srgb, var(--c2) 10%, transparent)'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.85' }}
              onMouseLeave={(e) => { e.currentTarget.style.opacity = '1' }}
            >
              {item.image1 ? (
                <img 
                  src={item.image1}
                  alt=""
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover'
                  }}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none'
                  }}
                />
              ) : (
                <div style={{
                  width: '40px',
                  height: '40px',
                borderRadius: '50%',
                  backgroundColor: '#1d9bf0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <span style={{ color: '#fff', fontWeight: 700, fontSize: '14px' }}>
                    {(displayName?.[0] || twitterUsername?.[0] || 'X').toUpperCase()}
                  </span>
                </div>
              )}
            </a>
            
            {/* URL + Display Name + Bio - stacked to the right */}
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px', padding: '10px 14px 10px 12px' }}>
              {/* Raw URL */}
              <a
                href={item.url || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
                style={{ ...textStyle, fontSize: '12px', fontWeight: 400, opacity: 0.4, paddingRight: '40px', textDecoration: 'none', display: 'block', width: 'fit-content', maxWidth: '100%' }}
                onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
                onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
              >
                {displayUrl}
              </a>
              {/* Display Name + Handle */}
              <a
                href={item.url || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
                style={{ ...textStyle, fontSize: '14px', fontWeight: 600, opacity: 0.75, textDecoration: 'none', display: 'block', width: 'fit-content', maxWidth: '100%' }}
                onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
                onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
              >
                {displayName} @{twitterUsername}
              </a>
              {/* Bio */}
                {item.description && (
                <a
                  href={item.url || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClick(item) }}
                  style={{ ...textStyle, fontSize: '12px', fontWeight: 400, opacity: 0.5, textDecoration: 'none', display: 'block', width: 'fit-content', maxWidth: '100%' }}
                  onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
                  onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
                >
                    {item.description}
                </a>
                )}
              </div>
            
            {/* Icons - absolute positioned top right */}
            <div style={{
              position: 'absolute',
              top: '10px',
              right: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  navigator.clipboard.writeText(item.url || '')
                }}
                title="Copy URL"
                style={{
                  cursor: 'pointer',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--c2)',
                  padding: 0,
                  opacity: 0.25,
                  display: 'flex',
                  alignItems: 'center',
                  transition: 'opacity 0.15s ease',
                  flexShrink: 0
                }}
                onMouseEnter={(e) => e.currentTarget.style.opacity = '0.7'}
                onMouseLeave={(e) => e.currentTarget.style.opacity = '0.25'}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
              </button>
              <img 
                src={`https://www.google.com/s2/favicons?domain=x.com&sz=32`}
                alt=""
                style={{ 
                  width: '14px', 
                  height: '14px', 
                  flexShrink: 0,
                  borderRadius: '2px'
                }}
                onError={(e) => { e.currentTarget.style.display = 'none' }}
              />
            </div>
          </div>
          {renderBottomDivider()}
        </div>
      )
    }
    
    // 4. Substack - Compact publication card
    // Substack now uses the generic rich card below (no special handling needed)
    
    // 5. Wikipedia - Now handled by SmartIframe (trusted domain)
    // Wikipedia and other trusted domains will render as iframes automatically
    
    // 6. Image - 128px thumbnail, click to expand to full view
    if (isImage) {
      const isExpanded = expandedMedia.has(item.id)
      
      if (isExpanded) {
        // Full image view
        return (
          <div 
            className="browser-window browser-image"
            style={cardWrapperStyle}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          >
            {/* Full image */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              maxHeight: '500px',
              overflow: 'hidden'
            }}>
              <img
                src={item.url}
                alt={item.title || 'Image'}
                style={{
                  maxWidth: '100%',
                  maxHeight: '500px',
                  objectFit: 'contain'
                }}
                loading="lazy"
                onClick={(e) => { e.stopPropagation(); handleClick(item) }}
              />
            </div>
            {/* Title below */}
            <div style={{ padding: '12px 16px' }}>
              {renderTopRow()}
            </div>
          </div>
        )
      }
      
      // Collapsed 100px thumbnail
      return (
        <div 
          className="browser-window browser-image"
          style={cardWrapperStyle}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setExpandedMedia(prev => new Set(prev).add(item.id)) }}
        >
          {renderTopRow()}
          {/* Thumbnail + title - 64px square thumbnail on left */}
          <div style={{
            display: 'flex',
            gap: '10px',
            padding: '0 16px 12px 16px',
            cursor: 'pointer'
          }}>
            <div style={{
              width: '64px',
              height: '40px',
              flexShrink: 0,
              borderRadius: '4px',
              overflow: 'hidden',
              backgroundColor: 'color-mix(in srgb, var(--c2) 6%, transparent)'
            }}>
              <img
                src={item.url}
                alt={item.title || 'Image'}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                loading="lazy"
              />
            </div>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{
                fontFamily: "'Inter', sans-serif",
                fontSize: '11px',
                fontWeight: 500,
                color: 'var(--c2)',
                lineHeight: 1.3
              }}>
                {item.title || 'Image'}
              </div>
            </div>
          </div>
          {renderBottomDivider()}
        </div>
      )
    }
    
    // 5. PDF - 128px thumbnail, click to expand to full embed
    if (isPdf) {
      const isExpanded = expandedMedia.has(item.id)
      
      if (isExpanded) {
        // Full PDF view
        return (
          <div 
            className="browser-window browser-pdf"
            style={cardWrapperStyle}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          >
            {/* PDF embed - full height */}
            <div style={{
              height: '500px',
              overflow: 'hidden'
            }}>
              <embed
                src={item.url}
                type="application/pdf"
                style={{
                  width: '100%',
                  height: '100%',
                  border: 'none'
                }}
                title={item.title || 'PDF document'}
              />
            </div>
            {/* Title below */}
            <div style={{ padding: '12px 16px' }}>
              {renderTopRow()}
              <div style={{ marginTop: '8px' }}>
                <div style={{
                  fontFamily: "'Inter', sans-serif",
                  fontSize: '12px',
                  fontWeight: 500,
                  color: 'var(--c2)'
                }}>
                  {item.title || 'PDF Document'}
                </div>
              </div>
            </div>
          </div>
        )
      }
      
      // Collapsed PDF card - matches standard layout
      return (
        <div 
          className="browser-window browser-pdf"
          style={cardWrapperStyle}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          {/* PDF card: thumbnail left flush, vertical separator, all text right, icons top-right */}
          <div style={{
            display: 'flex',
            position: 'relative'
          }}>
            {/* Thumbnail with PDF icon - flush to edge */}
            <div 
              style={{
                width: '88px',
                minHeight: '76px',
                flexShrink: 0,
                overflow: 'hidden',
                backgroundColor: 'color-mix(in srgb, var(--c2) 6%, transparent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                borderRight: '1px solid color-mix(in srgb, var(--c2) 10%, transparent)'
              }}
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setExpandedMedia(prev => new Set(prev).add(item.id)) }}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.3 }}>
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="16" y1="13" x2="8" y2="13"></line>
                <line x1="16" y1="17" x2="8" y2="17"></line>
                <polyline points="10 9 9 9 8 9"></polyline>
              </svg>
            </div>
            
            {/* URL + Title + Description - stacked to the right */}
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px', padding: '10px 14px 10px 12px' }}>
              <span style={{
                fontFamily: "'Inter', sans-serif",
                fontSize: '12px',
                fontWeight: 400,
                letterSpacing: '-0.02em',
                color: 'var(--c2)',
                opacity: 0.4,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                paddingRight: '40px',
                lineHeight: 1.4,
                cursor: 'pointer'
              }}>
                {displayUrl}
              </span>
              <div style={{ 
                fontFamily: "'Inter', sans-serif",
                fontSize: '14px',
                fontWeight: 600,
                letterSpacing: '-0.03em',
                color: 'var(--c2)',
                opacity: 0.75,
                lineHeight: 1.4,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                cursor: 'pointer'
              }}>
                {item.title || 'PDF Document'}
              </div>
              <div style={{ 
                fontFamily: "'Inter', sans-serif",
                fontSize: '12px',
                fontWeight: 400,
                letterSpacing: '-0.02em',
                color: 'var(--c2)',
                opacity: 0.5,
                lineHeight: 1.4,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                cursor: 'pointer'
              }}>
                {item.description || 'Click to view PDF'}
              </div>
            </div>
            
            {/* Icons - absolute positioned top right */}
            <div style={{
              position: 'absolute',
              top: '10px',
              right: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  navigator.clipboard.writeText(item.url || '')
                }}
                title="Copy URL"
                style={{
                  cursor: 'pointer',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--c2)',
                  padding: 0,
                  opacity: 0.25,
                  display: 'flex',
                  alignItems: 'center',
                  transition: 'opacity 0.15s ease',
                  flexShrink: 0
                }}
                onMouseEnter={(e) => e.currentTarget.style.opacity = '0.7'}
                onMouseLeave={(e) => e.currentTarget.style.opacity = '0.25'}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
              </button>
              <img 
                src={`https://www.google.com/s2/favicons?domain=${item.domain}&sz=32`}
                alt=""
                style={{ 
                  width: '14px', 
                  height: '14px', 
                  flexShrink: 0,
                  borderRadius: '2px'
                }}
                onError={(e) => { e.currentTarget.style.display = 'none' }}
              />
            </div>
          </div>
          {renderBottomDivider()}
        </div>
      )
    }
    
    // 6. Default: Standard card with thumbnail + title/description
    // This is the main card layout matching the screenshot
    return (
      <div 
        className="browser-window browser-default"
        style={cardWrapperStyle}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {renderTopRow()}
        {renderMiddleRow()}
        {renderBottomDivider()}
          </div>
    )
  }

  // Thread mode: only when a specific thread is selected (via filter or dedicated page)
  // Thread lines and special sorting only happen when selectedThread is set
  const isThreadMode = !!selectedThread

  // Unified post unit renderer - two-column layout: avatar on left, content on right
  const renderPostUnit = (
    item: FlatItem, 
    options: { 
      isReply?: boolean; 
      replyToOwner?: { username: string; slug?: string };
      itemIndex?: number;
      isFirst?: boolean;
      isLast?: boolean;
    } = {}
  ) => {
    const { isReply = false, replyToOwner, itemIndex = 0, isFirst = false, isLast = false } = options
    const saved = isSaved(item.id)
    const hasUrl = !!item.url

    return (
      <div className="post-unit" style={{ 
        display: 'grid',
        gridTemplateColumns: '32px 1fr',
        gap: '8px'
      }}>
        {/* Left column: Avatar + thread line */}
            <div style={{ 
              display: 'flex', 
          flexDirection: 'column', 
              alignItems: 'center', 
          position: 'relative',
          paddingTop: isThreadMode && !isFirst ? '20px' : 0
        }}>
          {/* Thread line above avatar - extends past container top to overlap with previous post, and into avatar area */}
          {isThreadMode && !isFirst && (
            <div style={{
              position: 'absolute',
              top: '-1px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '1px',
              height: '25px',
              backgroundColor: 'color-mix(in srgb, var(--c2) 30%, transparent)',
              borderRadius: '0.5px'
            }} />
          )}
          
          {/* Avatar - with solid background to mask thread line behind it */}
          <div style={{ 
            position: 'relative', 
            zIndex: 1,
            borderRadius: '50%'
          }}>
            {renderAvatar(item.owner, 32)}
          </div>
          
          {/* Thread line below avatar - extends into avatar area with negative margin */}
          {isThreadMode && !isLast && (
            <div style={{
              flex: 1,
              width: '1px',
              backgroundColor: 'color-mix(in srgb, var(--c2) 30%, transparent)',
              borderRadius: '0.5px',
              marginTop: '-4px'
            }} />
          )}
        </div>
        
        {/* Right column: Meta + Comment + Card */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0px', minWidth: 0, paddingTop: isThreadMode && !isFirst ? '20px' : 0 }}>

          {/* Meta row - username + timestamp */}
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'space-between',
            gap: '6px', 
            fontFamily: "'Inter', sans-serif", 
            fontSize: '12px',
            fontWeight: 500,
            letterSpacing: '-0.05em',
            color: 'var(--c2)'
          }}>
            {/* Left side: username + timestamp */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', minWidth: 0 }}>
              {/* User's Name */}
              {item.owner.title && (
                <Link 
                  href={profilePath(item.owner)} 
                  onClick={(e) => e.stopPropagation()} 
                  style={{ 
                    textDecoration: 'none', 
                    color: 'var(--c2)', 
                    cursor: 'pointer',
                    fontFamily: "'PP Neue Montreal', sans-serif",
                    fontSize: '14px',
                    fontWeight: 600,
                    letterSpacing: 'normal'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
                  onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
                >
                  {item.owner.title}
                </Link>
              )}
              {/* Only show @username if no title is present */}
              {!item.owner.title && (
                <Link 
                  href={profilePath(item.owner)} 
                  onClick={(e) => e.stopPropagation()} 
                  style={{ textDecoration: 'none', color: 'inherit', opacity: 0.6, cursor: 'pointer' }}
                  onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
                  onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
                >
                  @{item.owner.username}
                </Link>
              )}
              
              {item.createdAt && (() => {
                const created = new Date(item.createdAt).getTime()
                const updated = item.updatedAt ? new Date(item.updatedAt).getTime() : created
                const wasEdited = updated - created > 60000
                const displayTime = wasEdited ? item.updatedAt! : item.createdAt
                
                return (
                  <>
                    <span style={{ opacity: 0.4 }}>·</span>
                    <Link 
                      href={postPath(item.rootPostId || item.postId!, item.rootPostId ? `post-${item.postId}` : undefined)} 
                      onClick={(e) => e.stopPropagation()} 
                      style={{ textDecoration: 'none', color: 'inherit', opacity: 0.5, cursor: 'pointer' }}
                      onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
                      onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
                    >
                      {formatRelative(displayTime)}{wasEdited && ' (edited)'}
                    </Link>
                  </>
                )
              })()}
              {item.postId && canManagePost(item) && (
                <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                  <button
                    type="button"
                    aria-label="Post actions"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      setOpenPostMenuId(prev => prev === item.postId ? null : item.postId!)
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '18px',
                      height: '18px',
                      padding: 0,
                      background: 'transparent',
                      border: 'none',
                      borderRadius: '9999px',
                      color: 'inherit',
                      cursor: 'pointer',
                      opacity: openPostMenuId === item.postId ? 0.8 : 0.45,
                      transition: 'opacity 0.15s ease, background 0.15s ease'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.opacity = '0.85'
                      e.currentTarget.style.background = 'color-mix(in srgb, var(--c2) 8%, transparent)'
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.opacity = openPostMenuId === item.postId ? '0.8' : '0.45'
                      e.currentTarget.style.background = 'transparent'
                    }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="none" style={{ flexShrink: 0 }}>
                      <circle cx="12" cy="12" r="1.5"/>
                      <circle cx="19" cy="12" r="1.5"/>
                      <circle cx="5" cy="12" r="1.5"/>
                    </svg>
                  </button>
                  {openPostMenuId === item.postId && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        position: 'absolute',
                        top: '22px',
                        right: 0,
                        zIndex: 20,
                        minWidth: '128px',
                        padding: '6px',
                        borderRadius: '10px',
                        border: '1px solid color-mix(in srgb, var(--c2) 14%, transparent)',
                        background: 'var(--c1)',
                        color: 'var(--c2)',
                        boxShadow: '0 12px 28px rgba(0,0,0,0.22)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '2px'
                      }}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          handleEditUrl(item)
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'inherit',
                          cursor: 'pointer',
                          padding: '8px 10px',
                          borderRadius: '7px',
                          textAlign: 'left',
                          fontFamily: "'Inter', sans-serif",
                          fontSize: '12px',
                          opacity: 0.85
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = 'color-mix(in srgb, var(--c2) 8%, transparent)' }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                      >
                        Edit post
                      </button>
                      <button
                        type="button"
                        disabled={deletingPostId === item.postId}
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          const isThreadRoot = !item.parentPostId
                          const message = isThreadRoot
                            ? 'Delete this thread and all replies? This cannot be undone.'
                            : 'Delete this reply? This cannot be undone.'
                          if (window.confirm(message)) {
                            handleDeletePost(item.postId!)
                          }
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'inherit',
                          cursor: deletingPostId === item.postId ? 'not-allowed' : 'pointer',
                          padding: '8px 10px',
                          borderRadius: '7px',
                          textAlign: 'left',
                          fontFamily: "'Inter', sans-serif",
                          fontSize: '12px',
                          opacity: deletingPostId === item.postId ? 0.45 : 0.85
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = 'color-mix(in srgb, var(--c2) 8%, transparent)' }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                      >
                        {deletingPostId === item.postId
                          ? 'Deleting...'
                          : item.parentPostId
                            ? 'Delete reply'
                            : 'Delete thread'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            </div>
          
          {/* Reply context row - 2nd row, below username, above comment — hidden in thread mode */}
          {!isThreadMode && isReply && item.parentPostId && replyToOwner && (
            <Link 
              href={postPath(item.rootPostId || item.parentPostId!, `post-${item.parentPostId}`)} 
              onClick={(e) => e.stopPropagation()} 
              style={{ 
                textDecoration: 'none', 
                color: 'var(--c2)', 
                display: 'flex', 
                alignItems: 'center', 
                gap: '4px', 
                cursor: 'pointer', 
                minWidth: 0,
                fontFamily: "'Inter', sans-serif",
                fontSize: '11px',
                fontWeight: 400,
                letterSpacing: '-0.02em',
                opacity: 0.65,
                marginTop: '1px',
                marginBottom: '1px'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.85' }}
              onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.65' }}
            >
              {/* Forward arrow reply icon */}
              <svg width="10" height="10" viewBox="0 0 85.08 81.32" fill="currentColor" stroke="none" style={{ opacity: 0.7, flexShrink: 0 }}>
                <path d="M82.77,65.26c-5.87-5.12-18.67-13.1-39.96-11.07-.9,.09-1.59,.86-1.59,1.77l.05,23.76c0,1.55-1.99,2.2-2.9,.94L.87,42.77c-1.15-1.17-1.15-3.04,0-4.21L38.37,.67c.91-1.26,2.9-.61,2.9,.94l-.05,23.11c0,.88,.65,1.62,1.52,1.76,14.92,2.3,33.45,10.68,42.27,37.3,.45,1.34-1.18,2.43-2.24,1.5Z"/>
              </svg>
              <span style={{ opacity: 0.8 }}>to</span>
              <span style={{ opacity: 0.95 }}>@{replyToOwner.username}</span>
              {item.threadTitle && (
                <span style={{ 
                  backgroundColor: 'color-mix(in srgb, var(--c2) 7%, transparent)',
                  borderRadius: '9999px',
                  padding: '0 7px',
                  lineHeight: '18px',
                  height: '18px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  overflow: 'hidden', 
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  maxWidth: '100%',
                  minWidth: 0
                }}>
                  {item.threadTitle.length > 60 ? item.threadTitle.slice(0, 60).trim() + '…' : item.threadTitle}
                </span>
              )}
            </Link>
          )}
            
          {/* Comment - FIRST, before the card */}
            {item.comment && (
              <div style={{ 
              fontFamily: "'PP Neue Montreal', sans-serif", 
              fontSize: '15px', 
              lineHeight: 1.35, 
              color: 'var(--c2)'
              }}>
                {item.comment}
              </div>
            )}
          
          {/* The URL card - AFTER the comment (only if URL exists) - 5px top margin for spacing */}
          {hasUrl && (
            <div style={{ marginTop: '5px' }}>
              {renderBrowserWindow(item, { isReply, replyToOwner, itemIndex })}
            </div>
          )}
          
          {/* Action bar - bottom left */}
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '28px',
            marginTop: '5px',
            fontFamily: "'Inter', sans-serif",
            fontSize: '12px',
            color: 'var(--c2)'
          }}>
            {/* Like - Heart */}
            {item.postId && (() => {
              const isLiked = likedPostIds.has(item.postId)
              const count = likeCounts.get(item.postId) ?? item.likeCount ?? 0
              return (
                <button
                  onClick={(e) => handleLike(e, item.postId!)}
                  style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '5px',
                    background: 'transparent', 
                    border: 'none', 
                    color: 'inherit', 
                    cursor: 'pointer',
                    padding: 0,
                    opacity: isLiked ? 0.85 : 0.25,
                    transition: 'opacity 0.15s ease',
                    position: 'relative'
                  }}
                  onMouseEnter={(e) => {
                    if (!isLiked) e.currentTarget.style.opacity = '0.7'
                    const label = e.currentTarget.querySelector('.action-label') as HTMLElement
                    const countEl = e.currentTarget.querySelector('.action-count') as HTMLElement
                    if (label) label.style.opacity = '1'
                    if (countEl) countEl.style.opacity = '0'
                  }}
                  onMouseLeave={(e) => {
                    if (!isLiked) e.currentTarget.style.opacity = '0.25'
                    const label = e.currentTarget.querySelector('.action-label') as HTMLElement
                    const countEl = e.currentTarget.querySelector('.action-count') as HTMLElement
                    if (label) label.style.opacity = '0'
                    if (countEl) countEl.style.opacity = '1'
                  }}
                >
                  <svg width="13" height="13" viewBox="0 0 83.36 76.54" fill="currentColor" stroke="none" style={{ flexShrink: 0 }}>
                    <path d="M83.36,21.73c0,34.86-41.68,54.82-41.68,54.82,0,0-41.68-19.96-41.68-54.82C0,9.73,9.73,0,21.73,0c8.95,0,16.63,5.41,19.96,13.13C45.01,5.41,52.69,0,61.64,0c12,0,21.73,9.73,21.73,21.73Z"/>
                  </svg>
                  <span style={{ position: 'relative', minWidth: '20px', height: '13px' }}>
                    <span className="action-count" style={{ position: 'absolute', left: 0, top: 0, fontSize: '10px', opacity: 1, transition: 'opacity 0.15s ease', lineHeight: '13px' }}>
                      {count > 0 ? count : ''}
                    </span>
                    <span className="action-label" style={{ position: 'absolute', left: 0, top: 0, fontSize: '10px', opacity: 0, transition: 'opacity 0.15s ease', whiteSpace: 'nowrap', lineHeight: '13px' }}>
                      Like
                    </span>
                  </span>
                </button>
              )
            })()}
            
            {/* Saved - Flower */}
            {(() => {
              const saveCount = saveCounts.get(item.id) ?? item.saves ?? 0
              return (
                <button
                  onClick={async (e) => { 
                    e.preventDefault(); e.stopPropagation()
                    const wasSaved = saved
                    setSaveCounts(prev => {
                      const newMap = new Map(prev)
                      const current = newMap.get(item.id) ?? item.saves ?? 0
                      newMap.set(item.id, wasSaved ? Math.max(0, current - 1) : current + 1)
                      return newMap
                    })
                    toggleSave({ id: item.id, url: item.url || '', title: item.title || null, domain: item.domain || null })
                  }}
                  style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '5px',
                    background: 'transparent', 
                    border: 'none', 
                    color: 'inherit', 
                    cursor: 'pointer',
                    padding: 0,
                    opacity: saved ? 0.85 : 0.25,
                    transition: 'opacity 0.15s ease',
                    position: 'relative'
                  }}
                  onMouseEnter={(e) => {
                    if (!saved) e.currentTarget.style.opacity = '0.7'
                    const label = e.currentTarget.querySelector('.action-label') as HTMLElement
                    const countEl = e.currentTarget.querySelector('.action-count') as HTMLElement
                    if (label) label.style.opacity = '1'
                    if (countEl) countEl.style.opacity = '0'
                  }}
                  onMouseLeave={(e) => {
                    if (!saved) e.currentTarget.style.opacity = '0.25'
                    const label = e.currentTarget.querySelector('.action-label') as HTMLElement
                    const countEl = e.currentTarget.querySelector('.action-count') as HTMLElement
                    if (label) label.style.opacity = '0'
                    if (countEl) countEl.style.opacity = '1'
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 81.32 77.5" fill="currentColor" stroke="none" style={{ flexShrink: 0, transform: 'rotate(180deg)' }}>
                    <path d="M41.61,16.56L63.86,.32c1.26-.92,2.95,.31,2.47,1.79l-8.57,26.18c-.22,.66,.02,1.39,.58,1.8l22.32,16.14c1.26,.91,.61,2.9-.94,2.9l-27.55-.06c-.7,0-1.31,.45-1.53,1.11l-8.46,26.22c-.48,1.48-2.57,1.48-3.05,0l-8.46-26.22c-.21-.66-.83-1.11-1.53-1.11l-27.55,.06c-1.55,0-2.2-1.99-.94-2.9L22.99,30.08c.56-.41,.8-1.13,.58-1.8L15,2.11c-.48-1.48,1.21-2.71,2.47-1.79l22.25,16.24c.56,.41,1.33,.41,1.89,0Z"/>
                  </svg>
                  <span style={{ position: 'relative', minWidth: '20px', height: '13px' }}>
                    <span className="action-count" style={{ position: 'absolute', left: 0, top: 0, fontSize: '10px', opacity: 1, transition: 'opacity 0.15s ease', lineHeight: '13px' }}>
                      {saveCount > 0 ? saveCount : ''}
                    </span>
                    <span className="action-label" style={{ position: 'absolute', left: 0, top: 0, fontSize: '10px', opacity: 0, transition: 'opacity 0.15s ease', whiteSpace: 'nowrap', lineHeight: '13px' }}>
                      Collect
                    </span>
                  </span>
                </button>
              )
            })()}
            
            {/* Reply - custom SVG */}
            {(() => {
              const hasReplied = item.postId ? repliedPostIds.has(item.postId) : false
              const replyCount = item.postId ? (replyCounts.get(item.postId) ?? item.replyCount ?? 0) : (item.replyCount ?? 0)
              return (
                <button
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); openReplyModal(item) }}
                  style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '5px',
                    background: 'transparent', 
                    border: 'none', 
                    color: 'inherit', 
                    cursor: 'pointer',
                    padding: 0,
                    opacity: hasReplied ? 0.85 : 0.25,
                    transition: 'opacity 0.15s ease',
                    position: 'relative'
                  }}
                  onMouseEnter={(e) => {
                    if (!hasReplied) e.currentTarget.style.opacity = '0.7'
                    const label = e.currentTarget.querySelector('.action-label') as HTMLElement
                    const countEl = e.currentTarget.querySelector('.action-count') as HTMLElement
                    if (label) label.style.opacity = '1'
                    if (countEl) countEl.style.opacity = '0'
                  }}
                  onMouseLeave={(e) => {
                    if (!hasReplied) e.currentTarget.style.opacity = '0.25'
                    const label = e.currentTarget.querySelector('.action-label') as HTMLElement
                    const countEl = e.currentTarget.querySelector('.action-count') as HTMLElement
                    if (label) label.style.opacity = '0'
                    if (countEl) countEl.style.opacity = '1'
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 85.08 81.32" fill="currentColor" stroke="none" style={{ flexShrink: 0 }}>
                    <path d="M82.77,65.26c-5.87-5.12-18.67-13.1-39.96-11.07-.9,.09-1.59,.86-1.59,1.77l.05,23.76c0,1.55-1.99,2.2-2.9,.94L.87,42.77c-1.15-1.17-1.15-3.04,0-4.21L38.37,.67c.91-1.26,2.9-.61,2.9,.94l-.05,23.11c0,.88,.65,1.62,1.52,1.76,14.92,2.3,33.45,10.68,42.27,37.3,.45,1.34-1.18,2.43-2.24,1.5Z"/>
                  </svg>
                  <span style={{ position: 'relative', minWidth: '20px', height: '13px' }}>
                    <span className="action-count" style={{ position: 'absolute', left: 0, top: 0, fontSize: '10px', opacity: 1, transition: 'opacity 0.15s ease', lineHeight: '13px' }}>
                      {replyCount > 0 ? replyCount : ''}
                    </span>
                    <span className="action-label" style={{ position: 'absolute', left: 0, top: 0, fontSize: '10px', opacity: 0, transition: 'opacity 0.15s ease', whiteSpace: 'nowrap', lineHeight: '13px' }}>
                      Reply
                    </span>
                  </span>
                </button>
              )
            })()}
            
            {/* Clicks - Globe icon (same as top nav) */}
            {(() => {
              const visited = isVisited(item.id)
              const clickCount = clickCounts.get(item.id) ?? item.clicks ?? 0
              return (
                <div
                  style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '5px',
                    opacity: visited ? 0.85 : 0.25,
                    transition: 'opacity 0.15s ease',
                    cursor: 'default',
                    position: 'relative'
                  }}
                  onMouseEnter={(e) => {
                    if (!visited) e.currentTarget.style.opacity = '0.7'
                    const label = e.currentTarget.querySelector('.action-label') as HTMLElement
                    const countEl = e.currentTarget.querySelector('.action-count') as HTMLElement
                    if (label) label.style.opacity = '1'
                    if (countEl) countEl.style.opacity = '0'
                  }}
                  onMouseLeave={(e) => {
                    if (!visited) e.currentTarget.style.opacity = '0.25'
                    const label = e.currentTarget.querySelector('.action-label') as HTMLElement
                    const countEl = e.currentTarget.querySelector('.action-count') as HTMLElement
                    if (label) label.style.opacity = '0'
                    if (countEl) countEl.style.opacity = '1'
                  }}
                >
                  <svg width="13" height="13" viewBox="0 0 71.33 74.92" fill="currentColor" stroke="none" style={{ flexShrink: 0 }}>
                    <path d="M19.6,45.9v26.36c0,1.47-1.19,2.66-2.66,2.66H2.66c-1.47,0-2.66-1.19-2.66-2.66v-26.36c0-1.47,1.19-2.66,2.66-2.66h14.28c1.47,0,2.66,1.19,2.66,2.66Zm49.07-25.86h-14.28c-1.47,0-2.66,1.19-2.66,2.66v49.56c0,1.47,1.19,2.66,2.66,2.66h14.28c1.47,0,2.66-1.19,2.66-2.66V22.7c0-1.47-1.19-2.66-2.66-2.66ZM42.81,0h-14.28c-1.47,0-2.66,1.19-2.66,2.66V72.26c0,1.47,1.19,2.66,2.66,2.66h14.28c1.47,0,2.66-1.19,2.66-2.66V2.66c0-1.47-1.19-2.66-2.66-2.66Z"/>
                  </svg>
                  <span style={{ position: 'relative', minWidth: '20px', height: '13px' }}>
                    <span className="action-count" style={{ position: 'absolute', left: 0, top: 0, fontSize: '10px', opacity: 1, transition: 'opacity 0.15s ease', lineHeight: '13px' }}>
                      {clickCount > 0 ? clickCount : ''}
                    </span>
                    <span className="action-label" style={{ position: 'absolute', left: 0, top: 0, fontSize: '10px', opacity: 0, transition: 'opacity 0.15s ease', whiteSpace: 'nowrap', lineHeight: '13px' }}>
                      Clicks
                    </span>
                  </span>
                </div>
              )
            })()}
            
          </div>
            </div>
      </div>
    )
  }

  // Helper function to render a URL item with new structure
  // Note: Filtering is handled upstream by useFilteredPosts hook - no need to filter here
  const renderURLItem = (item: FlatItem, index: number, totalItems: number) => {
    const saved = isSaved(item.id)
    if (!initialSavedRef.current.has(item.id)) {
      initialSavedRef.current.set(item.id, saved)
    }

    const isRemoving = removingUrlIds.has(item.id)

    return (
      <div
        key={`${item.id}-${index}`}
        className="post-thread"
        style={{ 
          opacity: isRemoving ? 0.1 : 1,
          transition: 'all 0.2s ease-out',
          pointerEvents: isRemoving ? 'none' : 'auto',
          marginBottom: '0'
        }}
      >
        {/* Post - with thread position info */}
        {renderPostUnit(item, {
          isReply: !!item.parentPostId,
          replyToOwner: item.parentOwner,
          itemIndex: index,
          isFirst: index === 0,
          isLast: index === totalItems - 1
        })}
      </div>
    )
  }

  // Helper to get effective date for sorting (use updatedAt if available, so edited posts jump to top)
  const getEffectiveDate = (item: FlatItem) => {
    const updated = item.updatedAt ? new Date(item.updatedAt).getTime() : 0
    const created = item.createdAt ? new Date(item.createdAt).getTime() : 0
    return Math.max(updated, created) // Use whichever is more recent
  }
  
  // Sort items for thread mode with different ordering based on context:
  // - Front page (linear=false): reverse chronological after first post (newest replies at top)
  // - Dedicated post page (linear=true): chronological order (oldest first, newest at bottom)
  const displayItems = React.useMemo(() => {
    if (!isThreadMode) {
      return sortedItems
    }
    
    // In thread mode, find the root post (the one that matches selectedThread, or has no parent)
    const rootPost = sortedItems.find(item => 
      (selectedThread && item.postId === selectedThread) || 
      (!item.parentPostId && !item.rootPostId)
    )
    const replies = sortedItems.filter(item => 
      item !== rootPost && (item.parentPostId || item.rootPostId)
    )
    
    // Sort replies based on context
    const sortedReplies = [...replies].sort((a, b) => {
      const dateA = getEffectiveDate(a)
      const dateB = getEffectiveDate(b)
      
      if (isPostPage) {
        // Dedicated post page: chronological (oldest first, newest at bottom)
        return dateA - dateB
      } else {
        // Front page/profile page: reverse chronological (newest first after root)
        return dateB - dateA
      }
    })
    
    return rootPost ? [rootPost, ...sortedReplies] : sortedReplies
  }, [sortedItems, isThreadMode, selectedThread, isPostPage])

  // Apply sort order to displayItems for header toggle
  const finalItems = React.useMemo(() => {
    if (!showHeader || isThreadMode) return displayItems
    
    const items = [...displayItems]
    if (sortOrder === 'oldest') {
      items.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0
        return dateA - dateB
      })
    }
    return items
  }, [displayItems, sortOrder, showHeader, isThreadMode])

  // Render normal links view - masonry grid layout (or linear for thread pages)
  return (
    <>
    {/* Posts header with sort toggle - only on main feed */}
    {showHeader && linear && (
      <div style={{
        display: 'flex',
        justifyContent: 'flex-start',
        alignItems: 'center',
        marginTop: '20px',
        marginBottom: '12px',
        transition: 'opacity 0.2s ease'
      }}>
        <button
          onClick={() => setSortOrder(prev => prev === 'newest' ? 'oldest' : 'newest')}
          disabled={isThreadMode}
          style={{
            fontFamily: "'Inter', sans-serif",
            fontSize: '11px',
            fontWeight: 400,
            color: 'var(--c2)',
            background: 'transparent',
            border: 'none',
            cursor: isThreadMode ? 'default' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: 0,
            textDecoration: 'none'
          }}
          onMouseEnter={(e) => { if (!isThreadMode) e.currentTarget.style.textDecoration = 'underline' }}
          onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
        >
          <span style={{ opacity: isThreadMode ? 0.3 : 0.5 }}>
            {sortOrder === 'newest' ? headerLabel : `Oldest ${headerLabel.toLowerCase()}`}
          </span>
          <span style={{ opacity: isThreadMode ? 0.15 : 0.25, fontWeight: 400 }}>{finalItems.length}</span>
          <svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ opacity: 0.5, transform: sortOrder === 'oldest' ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.15s ease' }}><path d="M1.5 2.5L4 5.5L6.5 2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
      </div>
    )}
    <section 
      className={linear ? "" : "columns-1 sm:columns-2 lg:columns-3 xl:columns-4 2xl:columns-5 gap-6"}
      style={{ 
        overflow: 'visible',
        ...(linear ? { display: 'flex', flexDirection: 'column' as const, gap: isThreadMode ? '0' : '12px' } : {})
      }}
    >
      {finalItems.map((item, index) => {
        return (
          <div 
            key={`masonry-${item.id}-${index}`}
            id={`post-${item.postId}`}
            className={linear ? "" : "break-inside-avoid mb-3"}
          >
            {renderURLItem(item, index, finalItems.length)}
            {/* Spacing between posts - skip in thread mode as they have connecting lines */}
            {!isThreadMode && index < finalItems.length - 1 && (
              <div style={{ height: '11px' }} />
            )}
        </div>
        )
      })}
    </section>

    {renderModals()}
    </>
  )
}

