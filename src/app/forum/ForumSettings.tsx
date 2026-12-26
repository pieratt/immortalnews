'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import OldeSettings from '@/app/wvrld/OldeSettings'
import { forumFetcher, forumLive } from './forumShared'
import '@/app/sand/sand-modals.css'
import '@/app/wvrld/wvrld.css'

type ForumMeResponse = {
  member: {
    handle: string
    name: string
    email: string
    phone?: string
    textInNumber?: string
    avatarUrl: string | null
    avatarHistory: string[]
    avatarCrops: Record<string, unknown>
    headerUrl: string | null
    bannerHistory: string[]
    bannerCrops: Record<string, unknown>
    wallpaper: unknown
    description: string | null
    website: string | null
    location: string | null
    highlightBg: string | null
    highlightInk: string | null
    folderWalls: Record<string, unknown>
    folderHidden: string[]
    folderLibrary: Record<string, unknown>
    folderCrops: Record<string, unknown>
    aspectWalls: Record<string, unknown>
    simWalls?: Record<string, unknown>
    binaryAdmin?: boolean
  }
}

/** Settings in the nav: a link to its page, like every other item there. */
export function ForumSettingsLink({ current = false }: { current?: boolean }) {
  const { status } = useSession()
  if (status !== 'authenticated') {
    return (
      <a href="#forum-login" className="forum-rail-settings">
        Settings
      </a>
    )
  }
  return (
    <Link href="/forum/settings" className={`forum-rail-item${current ? ' is-current' : ''}`}>
      Settings
    </Link>
  )
}

/**
 * The settings page: wvrld's OldeSettings, cut down to what the forum uses and
 * laid out in the page, one section under another, with no window and no tabs.
 */
export default function ForumSettings() {
  const { status } = useSession()
  const router = useRouter()
  const { data, error, mutate } = useSWR<ForumMeResponse>(
    status === 'authenticated' ? '/api/forum/me' : null,
    forumFetcher,
    forumLive,
  )

  if (status === 'loading') return <p className="forum-empty">Loading…</p>
  if (status !== 'authenticated') {
    return (
      <p className="forum-empty">
        <Link href="/forum">Sign in</Link> to change your settings.
      </p>
    )
  }
  if (error) return <p className="forum-empty">Could not load your settings.</p>
  if (!data?.member) return <p className="forum-empty">Loading…</p>

  const member = data.member
  return (
    <OldeSettings
      handle={member.handle}
      name={member.name}
      email={member.email}
      phone={member.phone}
      textInNumber={member.textInNumber}
      avatarUrl={member.avatarUrl}
      avatarHistory={member.avatarHistory}
      avatarCrops={member.avatarCrops as never}
      bannerUrl={member.headerUrl}
      bannerHistory={member.bannerHistory}
      bannerCrops={member.bannerCrops as never}
      wallpaper={member.wallpaper as never}
      description={member.description}
      website={member.website}
      location={member.location}
      highlightBg={member.highlightBg}
      highlightInk={member.highlightInk}
      folderWalls={member.folderWalls as never}
      folderHidden={member.folderHidden as never}
      folderLibrary={member.folderLibrary as never}
      folderCrops={member.folderCrops as never}
      aspectWalls={member.aspectWalls as never}
      simWalls={member.simWalls as never}
      binaryAdmin={Boolean(member.binaryAdmin)}
      // The forum shows a name, a face, a banner and a short profile, and nothing else of wvrld's.
      onlyTabs={['account', 'avatars', 'banners', 'members']}
      // A new handle has no wvrld profile page on this site, so stay put and reload who we are.
      onRenamed={() => {
        void mutate()
        router.refresh()
      }}
      plainCopy
      inline
      windowClassName="forum-settings-page"
    />
  )
}
