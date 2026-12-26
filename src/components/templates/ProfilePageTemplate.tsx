'use client'

import React from 'react'
import PageLayout from '../PageLayout'
import { BioHeader, BioHeaderProps } from '../molecules/BioHeader'
import { spacing } from '@/lib/design-tokens'

export interface ProfilePageTemplateProps {
  colors: { color1: string; color2: string }
  bioHeader: BioHeaderProps
  topNavProps?: {
    bucket?: string
    currentUser?: any
    onAdded?: () => void
    onEdited?: () => void
    pageTitle?: string
    homeHref?: string
    forumMode?: boolean
    profileBase?: string
  }
  feedNavBar?: {
    allDomains: Array<{ domain: string; count: number }>
    posts?: Array<{ 
      id?: number
      comment?: string | null
      parentPostId?: number | null
      rootPostId?: number | null
      replyCount?: number
      url?: { url?: string; domain?: string | null; title?: string | null } | null 
    }>
  }
  children: React.ReactNode
  className?: string
  linkCount?: number
  isHomePage?: boolean
}

/**
 * ProfilePageTemplate - unified layout for profile pages
 */
export function ProfilePageTemplate({
  colors,
  bioHeader,
  topNavProps,
  feedNavBar,
  children,
  className = '',
  linkCount,
  isHomePage = false
}: ProfilePageTemplateProps) {
  // Pass allDomains and posts to bioHeader
  const bioHeaderWithDomains = {
    ...bioHeader,
    allDomains: feedNavBar?.allDomains || [],
    posts: feedNavBar?.posts || [],
    isHomePage
  }
  
  return (
    <PageLayout
      userColors={colors}
      topNavProps={topNavProps}
      className={className}
      showNavBand={true}
      bioHeader={
        <div style={{ marginBottom: spacing.sm }}>
          <BioHeader {...bioHeaderWithDomains} />
        </div>
      }
    >
      {/* Main content (feed) */}
      {children}
    </PageLayout>
  )
}
