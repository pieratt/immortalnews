'use client'

import React, { useEffect } from 'react'
import Link from 'next/link'
import PageLayout from '@/components/PageLayout'
import { TopNav } from '@/components/TopNav'
import { FORUM_NAME } from '@/lib/siteHosts'

export function ForumShell({
  colors,
  title = FORUM_NAME,
  subtitle,
  meta,
  breadcrumb,
  masthead = 'full',
  topNavProps,
  children,
  showSignInBanner,
}: {
  colors: { color1: string; color2: string }
  title?: string
  subtitle?: string
  meta?: React.ReactNode
  breadcrumb?: React.ReactNode
  /** full = home masthead; thread = title + meta; none = spacer only (profiles) */
  masthead?: 'full' | 'thread' | 'none'
  topNavProps?: React.ComponentProps<typeof TopNav>
  children: React.ReactNode
  showSignInBanner?: React.ReactNode
}) {
  useEffect(() => {
    document.documentElement.style.setProperty('--c1', colors.color1)
    document.documentElement.style.setProperty('--c2', colors.color2)
    document.body.style.setProperty('--c1', colors.color1)
    document.body.style.setProperty('--c2', colors.color2)
  }, [colors.color1, colors.color2])

  return (
    <PageLayout
      userColors={colors}
      className="forum-layout"
      topNavProps={{
        pageTitle: title,
        homeHref: '/forum',
        forumMode: true,
        profileBase: '/forum/u',
        ...topNavProps,
      }}
      bioHeader={
        masthead === 'none' ? (
          <div className="forum-top-spacer" aria-hidden />
        ) : (
          <header className={`forum-masthead forum-masthead--${masthead}`}>
            {breadcrumb && <div className="forum-breadcrumb">{breadcrumb}</div>}
            <h1 className="forum-masthead-title">{title}</h1>
            {masthead === 'full' && subtitle && (
              <p className="forum-masthead-subtitle">{subtitle}</p>
            )}
            {meta && <div className="forum-masthead-meta">{meta}</div>}
          </header>
        )
      }
    >
      {showSignInBanner}
      {children}
    </PageLayout>
  )
}

export function ForumBreadcrumb({
  items,
}: {
  items: Array<{ label: string; href?: string }>
}) {
  return (
    <nav className="forum-breadcrumb-nav" aria-label="Breadcrumb">
      {items.map((item, i) => (
        <React.Fragment key={`${item.label}-${i}`}>
          {i > 0 && <span className="forum-breadcrumb-sep">›</span>}
          {item.href ? (
            <Link href={item.href} className="forum-breadcrumb-link">
              {item.label}
            </Link>
          ) : (
            <span className="forum-breadcrumb-current">{item.label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  )
}
