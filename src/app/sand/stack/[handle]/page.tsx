import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { defaultAvatarDataUri } from '@/lib/defaultAvatar'
import { personalityAura } from '@/lib/personalityAura'
import { sandDisplayTitle, sandDisplayUsername } from '@/lib/siteProfile'
import StackView from '../StackView'
import { loadStackItems } from '../stackItems'
import '../../sand.css'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>
}) {
  const { handle } = await params
  return { title: `Stack • ${decodeURIComponent(handle)}` }
}

/**
 * /stack/[handle] — test page: one maker's postcards as the vertical
 * stack, with their avatar + bio floating over the feed's faded top.
 */
export default async function SandStackProfilePage({
  params,
}: {
  params: Promise<{ handle: string }>
}) {
  const { handle: rawHandle } = await params
  const handle = decodeURIComponent(rawHandle).toLowerCase()

  const profile = await prisma.userProfile.findFirst({
    where: { OR: [{ slug: handle }, { username: handle }] },
    select: {
      id: true,
      username: true,
      slug: true,
      title: true,
      description: true,
      location: true,
      website: true,
      avatarUrl: true,
    },
  })
  if (!profile) notFound()

  const items = await loadStackItems({ userProfileId: profile.id })
  const profileHandle = profile.slug || profile.username
  const username = sandDisplayUsername(profile.username, profile.slug)
  const displayTitle = sandDisplayTitle(profile.title, profile.username, profile.slug)
  const bio = profile.description?.trim() || ''
  const avatarSrc = profile.avatarUrl
    ? (getOptimizedAvatarUrl(profile.avatarUrl, 'medium') || profile.avatarUrl)
    : defaultAvatarDataUri(profileHandle)

  return (
    <StackView
      items={items}
      identity={(
        <div className="sand-vstack-rail-id">
          <Link className="sand-vstack-rail-face" href={`${WWWISH_PREFIX}/${profileHandle}`} aria-label={`@${username}`}>
            <span
              className="sand-vstack-head-avatar"
              style={{ background: personalityAura(profileHandle) }}
              aria-hidden="true"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={avatarSrc} alt="" />
            </span>
          </Link>
          <Link className="sand-vstack-rail-name" href={`${WWWISH_PREFIX}/${profileHandle}`}>{displayTitle}</Link>
          <span className="sand-vstack-rail-handle">@{username}</span>
          {(bio || profile.location || profile.website) && (
            <p className="sand-vstack-rail-bio">
              {bio && <span>{bio}</span>}
              {bio && (profile.location || profile.website) && <span aria-hidden="true"> • </span>}
              {profile.location && <span>{profile.location}</span>}
              {profile.location && profile.website && <span aria-hidden="true"> • </span>}
              {profile.website && (
                <a
                  href={/^https?:\/\//i.test(profile.website) ? profile.website : `https://${profile.website}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {profile.website.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
                </a>
              )}
            </p>
          )}
        </div>
      )}
    />
  )
}
