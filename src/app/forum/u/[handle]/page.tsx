'use client'

import React from 'react'
import { notFound } from 'next/navigation'
import { useSession } from 'next-auth/react'
import useSWR from 'swr'
import { alienFromText } from '@/lib/forumVeil'
import { oldeBannerHistory } from '@/lib/oldeTechShared'
import type { PostData } from '@/app/api/posts/route'
import type { UserProfileWithStats } from '@/types/api'
import { ForumFrame, ForumProfile, type ForumBannerSlide, type ForumLineage } from '../../ForumBoard'
import { forumFetcher } from '../../forumShared'

function bannerSlides(urls: string[]): ForumBannerSlide[] {
  return urls.map(url => ({ id: url, url, username: null }))
}

function ForumProfileContent({ handle }: { handle: string }) {
  const { status } = useSession()
  const authed = status === 'authenticated'
  const { data: userProfile, error: profileError } = useSWR<UserProfileWithStats>(
    authed ? `/api/users/${encodeURIComponent(handle)}` : null,
    forumFetcher,
  )
  const bucket = authed ? userProfile?.username : handle
  const { data: publicBanners } = useSWR<{ banners: ForumBannerSlide[] }>(
    authed ? null : `/api/forum/banner?profile=${encodeURIComponent(handle)}`,
    forumFetcher,
  )
  const { data: lineage } = useSWR<ForumLineage>(
    authed ? `/api/forum/lineage?profile=${encodeURIComponent(handle)}` : null,
    forumFetcher,
  )
  const { data: posts, error: postsError } = useSWR<PostData[]>(
    status === 'loading' || !bucket ? null : `/api/posts?forum=true&bucket=${encodeURIComponent(bucket)}`,
    forumFetcher,
  )

  if (profileError) notFound()

  if (postsError) {
    return (
      <ForumFrame>
        <p className="forum-empty">Could not load this page.</p>
      </ForumFrame>
    )
  }

  if (status === 'loading' || !posts || (authed && !userProfile)) {
    return (
      <ForumFrame>
        <p className="forum-empty">Loading…</p>
      </ForumFrame>
    )
  }

  const banners = authed && userProfile
    ? bannerSlides(oldeBannerHistory(userProfile))
    : (publicBanners?.banners || [])

  if (!authed || !userProfile) {
    return (
      <ForumProfile
        name={alienFromText(handle)}
        bio={null}
        avatarUrl={null}
        title={null}
        website={null}
        location={null}
        posts={posts}
        banners={banners}
      />
    )
  }

  return (
    <ForumProfile
      name={`@${userProfile.username}`}
      bio={userProfile.description}
      avatarUrl={userProfile.avatarUrl}
      title={userProfile.title}
      website={userProfile.website}
      location={userProfile.location}
      posts={posts}
      banners={banners}
      lineage={lineage}
    />
  )
}

export default function ForumProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = React.use(params)
  return <ForumProfileContent handle={handle} />
}
