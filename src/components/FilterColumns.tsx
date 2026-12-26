'use client'

import React, { useMemo, useState, useRef, useEffect } from 'react'
import { useFeedFilters } from '@/contexts/FeedFilters'
import { getNormalizedDomain } from '@/lib/utils'

/** Layout variants for FilterColumns */
export type FilterColumnsVariant = 'threads-sites' | 'sites-only'

interface FilterColumnsProps {
  posts: Array<{
    id?: number
    postId?: number
    comment?: string | null
    parentPostId?: number | null
    rootPostId?: number | null
    replyCount?: number
    url?: {
      url?: string
      domain?: string | null | undefined
      title?: string | null | undefined
    } | null
    userProfile?: {
      username?: string
      avatarUrl?: string | null
    }
  }>
  /** Layout variant - determines which columns to show */
  variant?: FilterColumnsVariant
  /** Override: force hide threads column */
  hideThreads?: boolean
  /** Override: force hide sites column */
  hideSites?: boolean
  className?: string
}

const getFavicon = (domain: string) => `https://www.google.com/s2/favicons?domain=${domain}&sz=16`
const MAX_TITLE_LENGTH = 40
const COLLAPSED_LIMIT = 5

// Shared button base styles
const pillButtonBase: React.CSSProperties = {
  fontFamily: "'Inter', sans-serif",
  fontSize: '11px',
  lineHeight: '18px',
  height: '18px',
  border: 'none',
  cursor: 'pointer',
  borderRadius: '9999px',
  transition: 'all 0.15s ease',
  whiteSpace: 'nowrap',
}

// Helper to detect PDF/IMG URLs
const isPdfUrl = (url: string) => url.toLowerCase().endsWith('.pdf')
const isImgUrl = (url: string) => {
  const lower = url.toLowerCase()
  return lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png') || 
         lower.endsWith('.gif') || lower.endsWith('.webp') || lower.endsWith('.svg') ||
         lower.endsWith('.bmp') || lower.endsWith('.ico')
}

/**
 * FilterColumns - Flexible filter layout component
 * 
 * Variants:
 * - 'threads-sites': Two columns - threads left (70%), sites right (30%)
 * - 'sites-only': Single column - just sites
 */
export function FilterColumns({ 
  posts, 
  variant = 'threads-sites',
  hideThreads = false,
  hideSites = false,
  className = ''
}: FilterColumnsProps) {
  const { tlds, toggleTld, selectedThread, toggleThread, clearThread } = useFeedFilters()
  const [showAllPosts, setShowAllPosts] = useState(false)
  const [showAllDomains, setShowAllDomains] = useState(false)
  const [isSticky, setIsSticky] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  
  // Determine which columns to show based on variant and overrides
  const showThreadsColumn = variant === 'threads-sites' && !hideThreads
  const showSitesColumn = !hideSites
  
  // Track when the filter columns scroll out of view
  useEffect(() => {
    const checkSticky = () => {
      if (!containerRef.current) return
      const rect = containerRef.current.getBoundingClientRect()
      setIsSticky(rect.bottom < 40)
    }
    
    checkSticky()
    window.addEventListener('scroll', checkSticky, { passive: true })
    return () => window.removeEventListener('scroll', checkSticky)
  }, [])
  
  // Build a map of rootPostId -> all posts in that thread
  const threadPostsMap = useMemo(() => {
    const map = new Map<number, typeof posts>()
    
    posts.forEach(post => {
      const postId = post.postId || post.id || 0
      if (!post.parentPostId) {
        if (!map.has(postId)) {
          map.set(postId, [])
        }
        map.get(postId)!.push(post)
      } else {
        const rootId = post.rootPostId || post.parentPostId
        if (rootId) {
          if (!map.has(rootId)) {
            map.set(rootId, [])
          }
          map.get(rootId)!.push(post)
        }
      }
    })
    
    return map
  }, [posts])
  
  // Calculate domain counts from posts
  const baseDomainList = useMemo(() => {
    const domainCounts = new Map<string, number>()
    let pdfCount = 0
    let imgCount = 0
    
    posts.forEach(post => {
      if (!post.url?.url) return
      
      const url = post.url.url
      
      if (isPdfUrl(url)) {
        pdfCount++
      } else if (isImgUrl(url)) {
        imgCount++
      }
      
      if (post.url?.domain) {
        const domain = getNormalizedDomain(post.url.domain) || post.url.domain.toLowerCase().replace(/^www\./, '')
        domainCounts.set(domain, (domainCounts.get(domain) || 0) + 1)
      }
    })
    
    const minCount = 2
    const domainItems = Array.from(domainCounts.entries())
      .filter(([, count]) => count >= minCount)
      .map(([domain, count]) => ({ domain, baseCount: count, isSpecial: false }))
    
    const specialItems: { domain: string; baseCount: number; isSpecial: boolean }[] = []
    if (pdfCount > 0) {
      specialItems.push({ domain: '__pdf__', baseCount: pdfCount, isSpecial: true })
    }
    if (imgCount > 0) {
      specialItems.push({ domain: '__img__', baseCount: imgCount, isSpecial: true })
    }
    
    return [...domainItems, ...specialItems].sort((a, b) => b.baseCount - a.baseCount)
  }, [posts])
  
  // Calculate filtered domain counts when a thread is selected
  const filteredDomainCounts = useMemo(() => {
    if (selectedThread === null) return null
    
    const domainCounts = new Map<string, number>()
    let pdfCount = 0
    let imgCount = 0
    
    const postsInThread = posts.filter(post => {
      const postId = post.postId || post.id || 0
      return postId === selectedThread || post.rootPostId === selectedThread || post.parentPostId === selectedThread
    })
    
    postsInThread.forEach(post => {
      if (!post.url?.url) return
      
      const url = post.url.url
      
      if (isPdfUrl(url)) {
        pdfCount++
      } else if (isImgUrl(url)) {
        imgCount++
      }
      
      if (post.url?.domain) {
        const domain = getNormalizedDomain(post.url.domain) || post.url.domain.toLowerCase().replace(/^www\./, '')
        domainCounts.set(domain, (domainCounts.get(domain) || 0) + 1)
      }
    })
    
    if (pdfCount > 0) domainCounts.set('__pdf__', pdfCount)
    if (imgCount > 0) domainCounts.set('__img__', imgCount)
    
    return domainCounts
  }, [posts, selectedThread])
  
  // Combined domain list with filtered counts
  const domainList = useMemo(() => {
    return baseDomainList.map(({ domain, baseCount, isSpecial }) => ({
      domain,
      count: filteredDomainCounts ? (filteredDomainCounts.get(domain) || 0) : baseCount,
      baseCount,
      isSpecial
    }))
  }, [baseDomainList, filteredDomainCounts])
  
  // Extract threads with aggregated data
  const threads = useMemo(() => {
    if (!showThreadsColumn) return []
    
    const rootPosts = posts.filter(p => !p.parentPostId)
    
    return rootPosts
      .map(rootPost => {
        const postId = rootPost.postId || rootPost.id || 0
        let rawTitle = rootPost.comment?.trim() || rootPost.url?.title?.trim() || ''
        if (rawTitle === '/' || rawTitle === '') rawTitle = ''
        if (!rawTitle) return null
        const title = rawTitle.length > MAX_TITLE_LENGTH 
          ? rawTitle.slice(0, MAX_TITLE_LENGTH).trim() + '…'
          : rawTitle
        
        const threadPosts = threadPostsMap.get(postId) || [rootPost]
        const replyCount = threadPosts.length - 1
        
        const threadDomains = new Set<string>()
        threadPosts.forEach(p => {
          if (p.url?.domain) {
            threadDomains.add(p.url.domain.toLowerCase().replace(/^www\./, ''))
          }
        })
        
        const avatarUrl = rootPost.userProfile?.avatarUrl || null
        const username = rootPost.userProfile?.username || ''
        
        return { 
          id: postId, 
          title, 
          replyCount,
          domains: Array.from(threadDomains),
          avatarUrl,
          username
        }
      })
      .filter((t): t is { id: number; title: string; replyCount: number; domains: string[]; avatarUrl: string | null; username: string } => 
        t !== null && t.id > 0 && t.title.length > 0 && t.replyCount > 0
      )
      .sort((a, b) => b.replyCount - a.replyCount)
  }, [posts, threadPostsMap, showThreadsColumn])
  
  const threadMatchesFilters = (thread: { domains: string[] }) => {
    if (tlds.size === 0) return true
    if (tlds.size > 0 && !thread.domains.some(d => tlds.has(d))) return false
    return true
  }
  
  const anyTldSelected = tlds.size > 0
  const threadIsSelected = selectedThread !== null
  const anyFilterActive = tlds.size > 0 || threadIsSelected
  
  const visibleThreads = showAllPosts ? threads : threads.slice(0, COLLAPSED_LIMIT)
  const visibleDomains = showAllDomains ? domainList : domainList.slice(0, COLLAPSED_LIMIT)
  
  const activeThreadData = useMemo(() => {
    if (selectedThread === null) return null
    const thread = threads.find(t => t.id === selectedThread)
    if (!thread) return null
    return { title: thread.title, replyCount: thread.replyCount }
  }, [selectedThread, threads])
  
  // Don't render if no content
  if (!showSitesColumn && !showThreadsColumn) return null
  if (domainList.length === 0 && threads.length === 0) return null
  
  return (
    <>
      {/* Sticky filter indicator */}
      {isSticky && (selectedThread !== null || tlds.size > 0) && (
        <div 
          className="sticky-filter-indicator content-column"
          style={{
            position: 'fixed',
            top: '40px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 99,
            display: 'flex',
            flexDirection: 'row',
            justifyContent: 'space-between',
            width: '100%',
            padding: '0 16px',
            boxSizing: 'border-box',
            pointerEvents: 'none',
            gap: '12px'
          }}
        >
          {/* Left: Thread pills */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'flex-start', pointerEvents: 'auto', flex: '0 0 auto' }}>
            {selectedThread !== null && activeThreadData && (
              <button
                onClick={() => clearThread()}
                style={{
                  ...pillButtonBase,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  gap: '4px',
                  backgroundColor: 'var(--c2)',
                  color: 'var(--c1)',
                  padding: '0 8px',
                }}
              >
                <span style={{ fontWeight: 400 }}>{activeThreadData.title}</span>
                <span style={{ opacity: 0.6 }}>{activeThreadData.replyCount}</span>
                <span style={{ opacity: 0.6, marginLeft: '2px' }}>×</span>
              </button>
            )}
          </div>
          
          {/* Right: Site pills */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'flex-end', pointerEvents: 'auto', flex: '0 0 auto' }}>
            {Array.from(tlds).map(domain => {
              const domainData = domainList.find(d => d.domain === domain)
              const count = domainData?.count ?? 0
              const displayName = domain === '__pdf__' ? 'pdf' 
                : domain === '__img__' ? 'image'
                : domain.replace(/\.(com|org|net|io|co|tv|me|app|dev|ai|news|land)$/, '')
              
              return (
                <button
                  key={domain}
                  onClick={() => toggleTld(domain)}
                  style={{
                    ...pillButtonBase,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    gap: '4px',
                    backgroundColor: 'var(--c2)',
                    color: 'var(--c1)',
                    padding: '0 8px',
                  }}
                >
                  <span style={{ fontWeight: 400 }}>{displayName}</span>
                  <span style={{ opacity: 0.6 }}>{count}</span>
                  <span style={{ opacity: 0.6, marginLeft: '2px' }}>×</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
      
      <div 
        ref={containerRef}
        className={`filter-columns ${className}`}
        style={{
          display: 'flex',
          flexDirection: 'row',
          gap: '12px',
          width: '100%',
          padding: '8px 0',
          alignItems: 'flex-start',
        }}
      >
        {/* Left Column: Threads */}
        {showThreadsColumn && threads.length > 0 && (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
            alignItems: 'flex-start',
            width: showSitesColumn && domainList.length > 0 ? '70%' : '100%',
            flexGrow: 1,
          }}>
            <button
              onClick={() => setShowAllPosts(!showAllPosts)}
              style={{
                ...pillButtonBase,
                color: 'var(--c2)',
                background: 'transparent',
                padding: '0',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontWeight: 400,
              }}
              onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
              onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
            >
              <span style={{ opacity: 0.5 }}>Top Threads</span>
              <span style={{ opacity: 0.4, fontWeight: 400 }}>{threads.length}</span>
              <span style={{ width: '12px', display: 'flex', justifyContent: 'center' }}>
                <svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ opacity: 0.5, transform: showAllPosts ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.15s ease' }}><path d="M1.5 2.5L4 5.5L6.5 2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </span>
            </button>
            {visibleThreads.map(thread => {
              const matches = threadMatchesFilters(thread)
              const isSelected = selectedThread === thread.id
              const dimmed = threadIsSelected ? !isSelected : (anyFilterActive && !matches)
              
              return (
                <button
                  key={thread.id}
                  onClick={() => toggleThread(thread.id)}
                  style={{
                    ...pillButtonBase,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-start',
                    gap: '4px',
                    textDecoration: 'none',
                    color: isSelected ? 'var(--c1)' : 'var(--c2)',
                    backgroundColor: isSelected ? 'var(--c2)' : 'transparent',
                    padding: isSelected ? '0 8px' : '0',
                    marginLeft: '13px',
                    opacity: dimmed ? 0.15 : 1,
                    textAlign: 'left',
                  }}
                  onMouseEnter={(e) => { 
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = 'var(--c2)'
                      e.currentTarget.style.color = 'var(--c1)'
                      e.currentTarget.style.padding = '0 8px'
                    }
                    e.currentTarget.style.opacity = '1'
                  }}
                  onMouseLeave={(e) => { 
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = 'transparent'
                      e.currentTarget.style.color = 'var(--c2)'
                      e.currentTarget.style.padding = '0'
                    }
                    e.currentTarget.style.opacity = dimmed ? '0.15' : '1'
                  }}
                >
                  <span style={{ fontWeight: 400 }}>{thread.title}</span>
                  <span style={{ opacity: 0.45, fontSize: '11px' }}>{thread.replyCount}</span>
                  {isSelected && <span style={{ opacity: 0.6, marginLeft: '2px' }}>×</span>}
                </button>
              )
            })}
          </div>
        )}
        
        {/* Right Column: Sites */}
        {showSitesColumn && domainList.length > 0 && (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
            alignItems: showThreadsColumn && threads.length > 0 ? 'flex-end' : 'flex-start',
            width: showThreadsColumn && threads.length > 0 ? '30%' : '100%',
            flexShrink: 0,
          }}>
            <button
              onClick={() => setShowAllDomains(!showAllDomains)}
              style={{
                ...pillButtonBase,
                color: 'var(--c2)',
                background: 'transparent',
                padding: '0',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontWeight: 400,
              }}
              onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
              onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
            >
              <span style={{ opacity: 0.5 }}>Top Sites</span>
              <span style={{ opacity: 0.4, fontWeight: 400 }}>{domainList.length}</span>
              <span style={{ width: '12px', display: 'flex', justifyContent: 'center' }}>
                <svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ opacity: 0.5, transform: showAllDomains ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.15s ease' }}><path d="M1.5 2.5L4 5.5L6.5 2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </span>
            </button>
            {visibleDomains.map(({ domain, count, isSpecial }) => {
              const isSelected = tlds.has(domain)
              const hasCountInThread = count > 0
              const dimmed = (anyTldSelected && !isSelected) || (threadIsSelected && !hasCountInThread)
              
              const displayName = domain === '__pdf__' ? 'pdf' 
                : domain === '__img__' ? 'image'
                : domain.replace(/\.(com|org|net|io|co|tv|me|app|dev|ai|news|land)$/, '')
              
              return (
                <button
                  key={domain}
                  onClick={() => toggleTld(domain)}
                  style={{
                    ...pillButtonBase,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: showThreadsColumn && threads.length > 0 ? 'flex-end' : 'flex-start',
                    gap: '4px',
                    backgroundColor: isSelected ? 'var(--c2)' : 'transparent',
                    color: isSelected ? 'var(--c1)' : 'var(--c2)',
                    padding: isSelected ? '0 8px' : '0',
                    opacity: dimmed ? 0.15 : 1,
                  }}
                  onMouseEnter={(e) => { 
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = 'var(--c2)'
                      e.currentTarget.style.color = 'var(--c1)'
                      e.currentTarget.style.padding = '0 8px'
                    }
                    e.currentTarget.style.opacity = '1'
                  }}
                  onMouseLeave={(e) => { 
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = 'transparent'
                      e.currentTarget.style.color = 'var(--c2)'
                      e.currentTarget.style.padding = '0'
                    }
                    e.currentTarget.style.opacity = dimmed ? '0.15' : '1'
                  }}
                >
                  <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '11px', fontWeight: 400 }}>{displayName}</span>
                  <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '11px', opacity: 0.45 }}>{count}</span>
                  {isSelected && <span style={{ opacity: 0.6, marginLeft: '2px' }}>×</span>}
                  {!isSelected && isSpecial && domain === '__pdf__' && (
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" style={{ flexShrink: 0, opacity: 0.7 }}>
                      <path d="M14 4.5V14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2h5.5L14 4.5zM10 4a1 1 0 0 1-1-1V1.5L13.5 6H11a1 1 0 0 1-1-1V4zM4.5 12.5a.5.5 0 0 1-.5-.5v-2a.5.5 0 0 1 .5-.5h1a1.5 1.5 0 0 1 0 3h-1zm0-2v1h1a.5.5 0 0 0 0-1h-1zm3 2a.5.5 0 0 1-.5-.5v-2a.5.5 0 0 1 .5-.5h1a1.5 1.5 0 0 1 1.5 1.5 1.5 1.5 0 0 1-1.5 1.5h-1zm0-2v2h1a.5.5 0 0 0 0-2h-1zm4 0h-1v-.5a.5.5 0 0 1 1 0v.5zm0 1h-1v1.5a.5.5 0 0 1-1 0v-2a.5.5 0 0 1 .5-.5H12a.5.5 0 0 1 0 1z"/>
                    </svg>
                  )}
                  {!isSelected && isSpecial && domain === '__img__' && (
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" style={{ flexShrink: 0, opacity: 0.7 }}>
                      <path d="M6.002 5.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z"/>
                      <path d="M2.002 1a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V3a2 2 0 0 0-2-2h-12zm12 1a1 1 0 0 1 1 1v6.5l-3.777-1.947a.5.5 0 0 0-.577.093l-3.71 3.71-2.66-1.772a.5.5 0 0 0-.63.062L1.002 12V3a1 1 0 0 1 1-1h12z"/>
                    </svg>
                  )}
                  {!isSelected && !isSpecial && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img 
                      src={getFavicon(domain)} 
                      alt=""
                      width={12}
                      height={12}
                      style={{ borderRadius: '2px', flexShrink: 0 }}
                    />
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}
