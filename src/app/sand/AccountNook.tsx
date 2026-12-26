'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { personalityAura } from '@/lib/personalityAura'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'

type SwitchProfile = {
  username: string
  slug: string
  title: string | null
  avatarUrl: string | null
}

/** Slack-style corner lockup: avatar + name, quiet admin switcher, settings. */
export default function AccountNook({
  username,
  slug,
  title,
  avatarUrl,
  switchProfiles,
  children,
}: {
  username: string
  slug: string
  title?: string | null
  avatarUrl?: string | null
  switchProfiles: SwitchProfile[]
  children?: ReactNode
}) {
  const router = useRouter()

  return (
    <footer className="sand-account-nook">
      <Link
        className="sand-account-identity"
        href={`${WWWISH_PREFIX}/${slug}`}
        title={`Open @${username}'s profile`}
      >
        <span className="sand-account-avatar" style={{ background: personalityAura(slug) }}>
          {avatarUrl && (
            <img src={getOptimizedAvatarUrl(avatarUrl, 'small') || avatarUrl} alt="" />
          )}
        </span>
        <span className="sand-account-copy">
          <strong>{title || username}</strong>
          <small>@{username}</small>
        </span>
      </Link>

      {switchProfiles.length > 1 && (
        <span className="sand-account-switch" title="Switch profile">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="m4 6 4 4 4-4" />
          </svg>
          <select
            aria-label="Switch profile"
            value={slug}
            onChange={event => router.push(`${WWWISH_PREFIX}/${event.target.value}?profile=1`)}
          >
            {switchProfiles.map(item => (
              <option key={item.slug} value={item.slug}>
                {item.title || item.username} · @{item.username}
              </option>
            ))}
          </select>
        </span>
      )}

      {children}
    </footer>
  )
}
