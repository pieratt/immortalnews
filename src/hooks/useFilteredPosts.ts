import { useMemo } from 'react'
import { PostData } from '@/app/api/posts/route'
import { useFeedFilters } from '@/contexts/FeedFilters'
import { getNormalizedDomain } from '@/lib/utils'

export type FormatFilter = 'txt' | 'pdf' | 'img' | 'url' | null

export interface UseFilteredPostsOptions {
  posts: PostData[] | undefined
  selectedFormat?: FormatFilter
  /** If true, also filter by editors (used on home page) */
  filterByEditors?: boolean
}

export interface UseFilteredPostsResult {
  /** Filtered posts based on current filter state */
  filteredPosts: PostData[]
  /** All domains with counts (unfiltered, for filter UI) */
  allFeedDomains: Array<{ domain: string; count: number }>
  /** Domains that only appear once (for "Other" filter) */
  singletonDomains: Set<string>
  /** Format counts for format navigator */
  formatCounts: { txt: number; pdf: number; img: number; url: number }
}

/**
 * Unified hook for filtering posts by TLD, thread, editors, and format.
 * Extracts common filtering logic from page components.
 */
export function useFilteredPosts({
  posts,
  selectedFormat = null,
  filterByEditors = false
}: UseFilteredPostsOptions): UseFilteredPostsResult {
  const { tlds, editors, selectedThread } = useFeedFilters()

  // Calculate ALL domains for the feed header (not filtered - stays consistent)
  const allFeedDomains = useMemo(() => {
    if (!posts || !Array.isArray(posts)) return []
    const domainMap = new Map<string, number>()
    posts.forEach(post => {
      if (post.url?.domain) {
        domainMap.set(post.url.domain, (domainMap.get(post.url.domain) || 0) + 1)
      }
    })
    return Array.from(domainMap.entries())
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count)
  }, [posts])

  // Build a set of singleton domains (domains that appear only once)
  const singletonDomains = useMemo(() => {
    const singletons = new Set<string>()
    allFeedDomains.forEach(({ domain, count }) => {
      if (count === 1) singletons.add(domain)
    })
    return singletons
  }, [allFeedDomains])

  // Calculate format counts for the format navigator
  const formatCounts = useMemo(() => {
    if (!posts || !Array.isArray(posts)) return { txt: 0, pdf: 0, img: 0, url: 0 }

    let txt = 0, pdf = 0, img = 0, url = 0

    posts.forEach(post => {
      if (!post.url?.url) {
        txt++
      } else {
        const postUrl = post.url.url.toLowerCase()
        if (postUrl.endsWith('.pdf')) {
          pdf++
        } else if (postUrl.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp)(\?|$)/i)) {
          img++
        } else {
          url++
        }
      }
    })

    return { txt, pdf, img, url }
  }, [posts])

  // Filter posts based on tlds, editors, and selected thread
  const filteredPosts = useMemo(() => {
    if (!posts || !Array.isArray(posts)) return []

    return posts.filter(post => {
      // Filter by selected thread - show only posts in this thread
      if (selectedThread !== null) {
        const isRootPost = post.id === selectedThread
        const isInThread = post.rootPostId === selectedThread || post.parentPostId === selectedThread
        if (!isRootPost && !isInThread) {
          return false
        }

        // Root post ALWAYS shows
        if (isRootPost) {
          return true
        }

        // For replies: apply TLD filters if active
        if (tlds.size > 0) {
          const rawDomain = post.url?.domain
          const postUrl = post.url?.url || ''
          if (!rawDomain && !postUrl) return true // Text-only replies still show

          // Check for special __pdf__ and __img__ filters
          const isPdfFilter = tlds.has('__pdf__')
          const isImgFilter = tlds.has('__img__')
          const isPdfUrl = postUrl.toLowerCase().endsWith('.pdf')
          const isImgUrl = /\.(jpg|jpeg|png|gif|webp|svg|bmp|ico)(\?|$)/i.test(postUrl)

          if (isPdfFilter && isPdfUrl) return true
          if (isImgFilter && isImgUrl) return true

          if (!rawDomain) return true // Text-only replies still show

          // Normalize domain with tumblr aggregation
          const normalizedDomain = getNormalizedDomain(rawDomain) || rawDomain.toLowerCase().replace(/^www\./, '')
          const matchesSelectedDomain = tlds.has(normalizedDomain)
          const normalizedSingletons = new Set(Array.from(singletonDomains).map(d => getNormalizedDomain(d) || d.toLowerCase().replace(/^www\./, '')))
          const isSingleton = normalizedSingletons.has(normalizedDomain)
          const matchesOther = tlds.has('__other__') && isSingleton

          if (!matchesSelectedDomain && !matchesOther) {
            return false
          }
        }

        return true
      }

      // Filter by TLDs (including __other__ for singletons, __pdf__ for PDFs, __img__ for images)
      if (tlds.size > 0) {
        const rawDomain = post.url?.domain
        const postUrl = post.url?.url || ''

        // Check for special __pdf__ and __img__ filters
        const isPdfFilter = tlds.has('__pdf__')
        const isImgFilter = tlds.has('__img__')
        const isPdfUrl = postUrl.toLowerCase().endsWith('.pdf')
        const isImgUrl = /\.(jpg|jpeg|png|gif|webp|svg|bmp|ico)(\?|$)/i.test(postUrl)

        // If PDF/IMG filter is active, check if post matches
        if (isPdfFilter && isPdfUrl) return true
        if (isImgFilter && isImgUrl) return true

        // For regular domain filters
        if (!rawDomain) return false

        // Normalize domain to match how FilterColumns stores them (with tumblr aggregation)
        const normalizedDomain = getNormalizedDomain(rawDomain) || rawDomain.toLowerCase().replace(/^www\./, '')

        // Check if domain matches any selected TLD
        const matchesSelectedDomain = tlds.has(normalizedDomain)
        // Check if __other__ is selected and this is a singleton domain
        const normalizedSingletons = new Set(Array.from(singletonDomains).map(d => getNormalizedDomain(d) || d.toLowerCase().replace(/^www\./, '')))
        const isSingleton = normalizedSingletons.has(normalizedDomain)
        const matchesOther = tlds.has('__other__') && isSingleton

        if (!matchesSelectedDomain && !matchesOther) {
          return false
        }
      }

      // Filter by editors (only if enabled, typically on home page)
      if (filterByEditors && editors.size > 0) {
        if (!editors.has(post.userProfile.username)) {
          return false
        }
      }

      // Filter by format
      if (selectedFormat) {
        if (selectedFormat === 'txt') {
          if (post.url?.url) return false // txt = no URL
        } else if (selectedFormat === 'pdf') {
          if (!post.url?.url?.toLowerCase().endsWith('.pdf')) return false
        } else if (selectedFormat === 'img') {
          if (!post.url?.url?.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp)(\?|$)/i)) return false
        } else if (selectedFormat === 'url') {
          // url = has URL but not pdf or img
          if (!post.url?.url) return false
          const postUrl = post.url.url.toLowerCase()
          if (postUrl.endsWith('.pdf') || postUrl.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp)(\?|$)/i)) return false
        }
      }

      return true
    })
  }, [posts, tlds, editors, singletonDomains, selectedThread, selectedFormat, filterByEditors])

  return {
    filteredPosts,
    allFeedDomains,
    singletonDomains,
    formatCounts
  }
}
