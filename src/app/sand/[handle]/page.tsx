import Link from 'next/link'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'
import { orderArtifactsByPostTimestamp, shortTimeAgo, visibleUserPrompt } from '@/lib/artifactFeed'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { normalizeAesthetic } from '@/lib/makerAesthetic'
import { canEditMakerAesthetic } from '@/lib/makerSettingsAuth'
import { personalityAura } from '@/lib/personalityAura'
import { ARTIFACT_TYPE_LABELS, isArtifactPostType } from '@/lib/artifactTypes'
import { sandDisplayTitle, sandDisplayUsername } from '@/lib/siteProfile'
import { EMPTY_REACTIONS, artifactReactionCounts } from '@/lib/sandReactions'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'
import {
  ARTIFACT_EDIT_PROPOSAL_PROVIDER,
} from '@/lib/artifactEditProposal'
import AccountNook from '../AccountNook'
import ChatComposer from '../ChatComposer'
import MakerThemeSettings from '../MakerThemeSettings'
import FeedRow from '../FeedRow'
import ArtifactGalleryPager from '../ArtifactGalleryPager'
import HomeFeedSortControl from '../HomeFeedSortControl'
import ArtifactGalleryCard from '../ArtifactGalleryCard'
import { ColumnMasthead } from '../SandMasthead'
import {
  ProfileFilterItem,
  ProfileFilterNav,
  ProfileFilterProvider,
  ProfileFilteredCount,
} from '../ProfileTypeFilter'
import { loadSandNavCounts, sandNavIdsFromCounts } from '../sandNavCounts'
import '../sand.css'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>
}) {
  const { handle } = await params
  const profile = await prisma.userProfile.findFirst({
    where: {
      OR: [{ slug: handle.toLowerCase() }, { username: handle.toLowerCase() }],
    },
    select: { username: true, slug: true, title: true, description: true },
  })
  if (!profile) return { title: 'Not found' }
  const username = sandDisplayUsername(profile.username, profile.slug)
  return {
    title: username,
    description: profile.description?.trim() || `@${username} on Wvrld.`,
  }
}

function isChatFirstSlug(slug: string) {
  return /^from-post-\d+$/.test(slug) || /^chat-[a-z0-9-]+$/.test(slug)
}

function sourcePostNumber(slug: string) {
  const match = /^from-post-(\d+)$/.exec(slug)
  return match ? Number(match[1]) : null
}

function excerptText(text: string | null | undefined, max = 220) {
  const clean = (text || '')
    // Excerpts are plain text — fold markdown links/emphasis down to their words.
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)\s]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max).replace(/\s+\S*$/, '')}…`
}

/** Sand profile — front-page layout: composer, then Prompts / Chats. */
export default async function SandProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string }>
  searchParams: Promise<{ sort?: string }>
}) {
  const { handle } = await params
  const sortParam = await searchParams
  const sort = sortParam.sort === 'popular' ? 'popular' : 'recent'
  const viewer = await getArtifactUser()
  const profile = await prisma.userProfile.findFirst({
    where: {
      OR: [{ slug: handle.toLowerCase() }, { username: handle.toLowerCase() }],
    },
    select: {
      id: true,
      username: true,
      slug: true,
      title: true,
      description: true,
      website: true,
      location: true,
      avatarUrl: true,
      makerAesthetic: true,
      user: { select: { email: true } },
    },
  })
  if (!profile) notFound()

  const rawArtifacts = await prisma.artifact.findMany({
    where: {
      userProfileId: profile.id,
      visibility: 'public',
      publishedRevisionId: { not: null },
    },
    orderBy: { updatedAt: 'desc' },
    take: 60,
    select: {
      id: true,
      title: true,
      description: true,
      slug: true,
      type: true,
      updatedAt: true,
      userId: true,
      userProfileId: true,
      hiddenFromHome: true,
      cardSource: true,
      publishedRevision: {
        select: { source: true },
      },
      conversation: {
        select: {
          messages: {
            where: {
              OR: [
                {
                  provider: {
                    in: [
                      'public-chat-user',
                      'public-chat-ai',
                      'artifact-generation-ai',
                      'artifact-generation-error',
                      ARTIFACT_EDIT_PROPOSAL_PROVIDER,
                    ],
                  },
                },
                { role: 'user' },
              ],
            },
            orderBy: { createdAt: 'asc' },
            take: 50,
            select: {
              id: true,
              role: true,
              content: true,
              provider: true,
              model: true,
              createdAt: true,
              parentExcerpt: true,
              parentWho: true,
              parentHref: true,
              authorProfile: {
                select: { id: true, username: true, slug: true, avatarUrl: true, makerAesthetic: true },
              },
              speakerProfile: {
                select: { id: true, username: true, slug: true, avatarUrl: true, makerAesthetic: true },
              },
            },
          },
        },
      },
    },
  })
  const artifacts = await orderArtifactsByPostTimestamp(rawArtifacts)

  // Source posts supply the opening text + shared links for from-post chats.
  const postNumbers = artifacts
    .map(artifact => sourcePostNumber(artifact.slug))
    .filter((number): number is number => number !== null)
  const sourcePosts = postNumbers.length
    ? await prisma.post.findMany({
        where: {
          userProfileId: profile.id,
          OR: [
            { publicNumber: { in: postNumbers } },
            { id: { in: postNumbers } },
          ],
        },
        select: {
          id: true,
          publicNumber: true,
          comment: true,
          replies: {
            where: { urlId: { not: null } },
            orderBy: { createdAt: 'asc' },
            select: {
              url: { select: { url: true } },
            },
          },
        },
      })
    : []
  const postByNumber = new Map<number, (typeof sourcePosts)[number]>()
  for (const post of sourcePosts) {
    postByNumber.set(post.id, post)
    if (post.publicNumber !== null) postByNumber.set(post.publicNumber, post)
  }

  const aesthetic = normalizeAesthetic(profile.makerAesthetic || null, profile.slug || profile.username)
  const canEditTheme = canEditMakerAesthetic({ viewer, targetProfile: profile })
  const privileged = viewer?.role === 'owner'
    || viewer?.role === 'admin'
    || (viewer?.profile?.slug || viewer?.profile?.username || '').toLowerCase() === 'pieratt'
  const canSwitchProfiles = privileged
  const switchProfiles = canSwitchProfiles
    ? await prisma.userProfile.findMany({
        orderBy: [{ title: 'asc' }, { username: 'asc' }],
        take: 200,
        select: { username: true, slug: true, title: true, avatarUrl: true },
      })
    : []

  const makerProfile = {
    username: profile.username,
    slug: profile.slug || profile.username,
    avatarUrl: profile.avatarUrl,
    makerAesthetic: profile.makerAesthetic,
  }

  const entries = artifacts.map(artifact => {
    const postNumber = sourcePostNumber(artifact.slug)
    const post = postNumber === null ? undefined : postByNumber.get(postNumber)
    const urls = (post?.replies || [])
      .map(reply => reply.url?.url)
      .filter((url): url is string => Boolean(url))
    const messages = artifact.conversation?.messages || []
    const firstUserMessage = messages.find(message => message.role === 'user')
    const firstUser = firstUserMessage
      ? visibleUserPrompt(firstUserMessage.content, firstUserMessage.provider)
      : ''
    const prompt = excerptText(post?.comment || firstUser || artifact.description || '', 240)
    const hasGeneratedObject = messages.some(
      message => message.role === 'assistant' && message.provider === 'artifact-generation-ai',
    )
    const openingText = post
      ? [(post.comment || '').trim(), ...urls].filter(Boolean).join('\n')
      : ''
    const lastGenerationRequestId = [...messages]
      .reverse()
      .find(message => message.role === 'user' && message.provider !== 'public-chat-user')
      ?.id
    return {
      artifact: {
        ...artifact,
        userProfile: makerProfile,
      },
      urls,
      prompt,
      openingText,
      messages,
      aesthetic,
      hasGeneratedObject,
      lastGenerationRequestId,
      openingResponse: post
        ? urls.length === 0
          ? 'Got it.'
          : urls.length === 1
            ? 'Got it. What would you like to know about this link?'
            : 'Got it. What would you like to do with these links?'
        : '',
    }
  })

  const seenUrls = new Set<string>()
  for (const entry of entries) {
    for (const url of entry.urls) seenUrls.add(url)
  }

  // Hearts + stars remain visible in the compact sidebar list.
  const [reactionMap, navCounts] = await Promise.all([
    artifactReactionCounts(
      artifacts.map(artifact => artifact.id),
      viewer?.id,
    ),
    loadSandNavCounts({ userProfileId: profile.id }),
  ])

  const promptEntries = sort === 'popular'
    ? [...entries].sort((left, right) => {
      const likesDelta = (reactionMap.get(right.artifact.id)?.likes || 0)
        - (reactionMap.get(left.artifact.id)?.likes || 0)
      if (likesDelta !== 0) return likesDelta
      return right.artifact.feedTimestamp.getTime() - left.artifact.feedTimestamp.getTime()
    })
    : entries

  // Admin profile switching is an acting identity, not just a settings view.
  // Everyone else continues to post as their authenticated profile.
  const viewerProfile = viewer?.profile
  const postingProfile = privileged ? profile : viewerProfile
  const postingAvatar = postingProfile?.avatarUrl
    ? (getOptimizedAvatarUrl(postingProfile.avatarUrl, 'small') || postingProfile.avatarUrl)
    : null
  const postingAura = personalityAura(postingProfile?.slug || postingProfile?.username || 'sand-guest')
  const postingAesthetic = normalizeAesthetic(
    postingProfile?.makerAesthetic || null,
    postingProfile?.slug || postingProfile?.username,
  )

  const chatCount = entries.length
  const linkCount = seenUrls.size

  const artifactTypes = artifacts.map(thing => thing.type)

  return (
    <ProfileFilterProvider>
    <main className="public-thing-shell chat-only is-nav-collapsed">
      <aside className="public-thing-projects">
        <div className="sand-projects-scroll">
          <ProfileFilterNav
            only={sandNavIdsFromCounts(navCounts)}
            counts={navCounts}
            leading={(
              <>
                <ColumnMasthead
                  href={`${WWWISH_PREFIX}/${profile.slug}`}
                  name={sandDisplayTitle(profile.title, profile.username, profile.slug)}
                  subtitle={`@${sandDisplayUsername(profile.username, profile.slug)}`}
                  avatarUrl={profile.avatarUrl ? (getOptimizedAvatarUrl(profile.avatarUrl, 'medium') || profile.avatarUrl) : null}
                  aura={personalityAura(profile.slug || profile.username)}
                  bio={profile.description}
                  meta={(
                    <>
                      {(profile.location || profile.website) && (
                        <p>
                          {profile.location && <span>{profile.location}</span>}
                          {profile.location && profile.website && <span aria-hidden="true"> · </span>}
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
                      <p>
                        {chatCount} {chatCount === 1 ? 'thing' : 'things'}
                        <span aria-hidden="true"> · </span>
                        {linkCount} {linkCount === 1 ? 'link' : 'links'}
                      </p>
                    </>
                  )}
                />
                <nav className="sand-nav-links sand-profile-activity-nav" aria-label="Profile views">
                  <Link href={`${WWWISH_PREFIX}/${profile.slug}`} className="sand-nav-row active" aria-current="page">
                    <span className="sand-nav-row-icon" aria-hidden="true">○</span>
                    <strong>Gallery</strong>
                  </Link>
                  <Link href={`${WWWISH_PREFIX}/${profile.slug}/activity`} className="sand-nav-row">
                    <span className="sand-nav-row-icon is-activity" aria-hidden="true">∿</span>
                    <strong>Activity</strong>
                  </Link>
                </nav>
              </>
            )}
          />
          <nav aria-label={`Things made by ${sandDisplayUsername(profile.username, profile.slug)}`}>
            <div className="public-projects-label">
              <span>Things</span>
              <ProfileFilteredCount types={artifactTypes} />
            </div>
            {artifacts.map(thing => {
              const isChat = isChatFirstSlug(thing.slug)
              const postType = isArtifactPostType(thing.type)
                ? thing.type
                : isChat ? 'text' : null
              const kindLabel = postType ? ARTIFACT_TYPE_LABELS[postType] : 'Vibe'
              return (
                <ProfileFilterItem key={thing.id} type={thing.type}>
                  <FeedRow
                    href={`${WWWISH_PREFIX}/${profile.slug}/${thing.slug}?profile=1${postType !== 'text' ? '&object=1' : ''}`}
                    profileHref={`${WWWISH_PREFIX}/${profile.slug}`}
                    title={thing.title}
                    kindLabel={kindLabel}
                    postType={postType}
                    username={profile.username}
                    when={shortTimeAgo(thing.feedTimestamp)}
                    artifactId={thing.id}
                    canDelete={Boolean(viewer && (privileged || thing.userId === viewer.id))}
                    canHide={Boolean(viewer && privileged)}
                    hiddenFromHome={thing.hiddenFromHome}
                    reactions={reactionMap.get(thing.id) || EMPTY_REACTIONS}
                    avatar={(
                      <span
                        className="public-feed-avatar"
                        aria-hidden="true"
                        style={{ background: personalityAura(profile.slug || profile.username) }}
                      >
                        {profile.avatarUrl && (
                          <img
                            src={getOptimizedAvatarUrl(profile.avatarUrl, 'small') || profile.avatarUrl}
                            alt=""
                            loading="lazy"
                          />
                        )}
                      </span>
                    )}
                  />
                </ProfileFilterItem>
              )
            })}
            {artifacts.length === 0 && <p className="things-profile-empty">Nothing public yet.</p>}
          </nav>
        </div>
        <AccountNook
          username={sandDisplayUsername(profile.username, profile.slug)}
          slug={profile.slug || profile.username}
          title={sandDisplayTitle(profile.title, profile.username, profile.slug)}
          avatarUrl={profile.avatarUrl}
          switchProfiles={switchProfiles}
        >
          <MakerThemeSettings
            handle={profile.slug || profile.username}
            initialAesthetic={aesthetic}
            canEdit={canEditTheme}
            isSignedIn={Boolean(viewer?.email)}
            accountEmail={canEditTheme ? profile.user.email : null}
            avatarUrl={profile.avatarUrl}
            initialTitle={profile.title}
            initialDescription={profile.description}
            initialLocation={profile.location}
            initialWebsite={profile.website}
            showWhenLocked
            compact
          />
        </AccountNook>
      </aside>

      <section
        className="public-chat-stage sand-front-stage sand-profile-stage"
        data-theme="front"
      >
        <div className="public-chat-page">
          <header className="sand-masthead sand-masthead-front sand-masthead-profile">
            <span
              className="sand-masthead-avatar"
              aria-hidden="true"
              style={{ background: personalityAura(profile.slug || profile.username) }}
            >
              {profile.avatarUrl && (
                <img src={getOptimizedAvatarUrl(profile.avatarUrl, 'large') || profile.avatarUrl} alt="" />
              )}
            </span>
            <h1>{sandDisplayTitle(profile.title, profile.username, profile.slug)}</h1>
            <p className="sand-masthead-handle">@{sandDisplayUsername(profile.username, profile.slug)}</p>
            {(profile.description?.trim() || profile.location || profile.website) && (
              <p className="sand-masthead-bio">
                {profile.description?.trim() && <span>{profile.description.trim()}</span>}
                {profile.description?.trim() && (profile.location || profile.website) && (
                  <span aria-hidden="true"> • </span>
                )}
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
          </header>

          {/* Same stack as the site home: composer, then Prompts / Chats. */}
          <div className="sand-front-composer sand-gallery-composer">
            <div className="sand-front-composer-form">
              <ChatComposer
                variant="front"
                userAvatarUrl={postingAvatar}
                userHandle={sandDisplayUsername(
                  postingProfile?.username || profile.username,
                  postingProfile?.slug || profile.slug,
                )}
                userAura={postingAura}
                aiFacet={postingAesthetic.aiFacet}
                actingAsProfileId={privileged ? profile.id : undefined}
                accessLocked={!viewer?.email}
              />
            </div>
          </div>

          <section className="sand-profile-gallery-section" aria-label={`${sandDisplayUsername(profile.username, profile.slug)} feed`}>
            <Suspense
              fallback={(
                <div className="sand-profile-gallery-heading sand-home-feed-heading">
                  <HomeFeedSortControl />
                </div>
              )}
            >
              <div className="sand-profile-gallery-heading sand-home-feed-heading">
                <HomeFeedSortControl />
              </div>
            </Suspense>
            <div className="sand-home-feed-grid">
              <ArtifactGalleryPager>
                {promptEntries.map(({ artifact }) => {
                  const isObject = artifact.type !== 'text'
                  return (
                    <ProfileFilterItem key={artifact.id} type={artifact.type}>
                      <ArtifactGalleryCard
                        href={`${WWWISH_PREFIX}/${profile.slug}/${artifact.slug}?profile=1${isObject ? '&object=1' : ''}`}
                        artifact={artifact}
                        maker={makerProfile}
                        when={shortTimeAgo(artifact.feedTimestamp)}
                        reactions={reactionMap.get(artifact.id) || EMPTY_REACTIONS}
                        canDelete={Boolean(viewer && (privileged || artifact.userId === viewer.id))}
                        canHide={Boolean(viewer && privileged)}
                      />
                    </ProfileFilterItem>
                  )
                })}
              </ArtifactGalleryPager>
              {promptEntries.length === 0 && <p className="sand-empty">Nothing public yet.</p>}
            </div>
          </section>
        </div>
      </section>
    </main>
    </ProfileFilterProvider>
  )
}
