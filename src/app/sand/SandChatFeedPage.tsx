import Link from 'next/link'
import { Fragment } from 'react'
import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'
import {
  isChatFirstSlug,
  orderArtifactsByPostTimestamp,
  shortTimeAgo,
  sourcePostNumber,
  visibleUserPrompt,
} from '@/lib/artifactFeed'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { defaultAvatarDataUri } from '@/lib/defaultAvatar'
import { normalizeAesthetic } from '@/lib/makerAesthetic'
import { canEditMakerAesthetic } from '@/lib/makerSettingsAuth'
import { personalityAura } from '@/lib/personalityAura'
import {
  ARTIFACT_TYPE_LABELS,
  isArtifactPostType,
  type ArtifactPostType,
} from '@/lib/artifactTypes'
import { extractPostcardUrlsFromHtml } from '@/lib/postcardDocument'
import { asSandStateData } from '@/lib/sandState'
import { getSiteProfile, sandDisplayTitle, sandDisplayUsername } from '@/lib/siteProfile'
import { EMPTY_REACTIONS, artifactReactionCounts, messageReactionCounts } from '@/lib/sandReactions'
import AccountNook from './AccountNook'
import ChatComposer from './ChatComposer'
import MakerThemeSettings from './MakerThemeSettings'
import NavListPager from './NavListPager'
import SandNavLinks, { type SandNavActive } from './SandNavLinks'
import { loadSandNavCounts, sandNavIdsFromCounts } from './sandNavCounts'
import {
  FrontFilterNav,
  ProfileFilterItem,
  ProfileFilterProvider,
} from './ProfileTypeFilter'
import FeedRow from './FeedRow'
import SandHomeCarousel from './SandHomeCarousel'
import SandFeedChatEntries from './SandFeedChatEntries'
import { ARTIFACT_EDIT_PROPOSAL_PROVIDER } from '@/lib/artifactEditProposal'
import './sand.css'

/**
 * Site home / type feeds. Without `types` the front page is the public
 * gallery. With `types` (Surf / Primer / Moodboards / Sandboxes) it is
 * the chat view server-filtered to that object style.
 */
export default async function SandChatFeedPage({
  types,
  nav = 'home',
  recentLabel = 'Recent Chats:',
}: {
  /** When set, only chats whose artifact type is in this list appear. */
  types?: readonly ArtifactPostType[]
  nav?: SandNavActive
  recentLabel?: string
}) {
  const viewer = await getArtifactUser()

  const rawArtifacts = await prisma.artifact.findMany({
    where: {
      visibility: 'public',
      publishedRevisionId: { not: null },
      hiddenFromHome: false,
      ...(types ? { type: { in: [...types] } } : {}),
    },
    orderBy: { updatedAt: 'desc' },
    take: 80,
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
      userProfile: {
        select: {
          username: true,
          slug: true,
          title: true,
          avatarUrl: true,
          makerAesthetic: true,
        },
      },
      cardSource: true,
      publishedRevision: {
        select: { id: true, source: true },
      },
      conversation: {
        select: {
          messages: {
            where: {
              OR: [
                { provider: { in: ['public-chat-user', 'public-chat-ai', 'artifact-generation-ai', 'artifact-generation-error', ARTIFACT_EDIT_PROPOSAL_PROVIDER] } },
                { role: 'user' },
              ],
            },
            orderBy: { createdAt: 'asc' },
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

  // Opening posts (comment + shared links) for from-post chats, across all makers.
  const sourceRefs = artifacts.flatMap(artifact => {
    const number = sourcePostNumber(artifact.slug)
    return number === null ? [] : [{ userProfileId: artifact.userProfileId, number }]
  })
  const sourcePosts = sourceRefs.length
    ? await prisma.post.findMany({
        where: {
          OR: sourceRefs.map(ref => ({
            userProfileId: ref.userProfileId,
            OR: [{ publicNumber: ref.number }, { id: ref.number }],
          })),
        },
        select: {
          id: true,
          publicNumber: true,
          userProfileId: true,
          comment: true,
          replies: {
            where: { urlId: { not: null } },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: { url: { select: { url: true } } },
          },
        },
      })
    : []
  const postByPublicNumber = new Map<string, (typeof sourcePosts)[number]>()
  const postById = new Map<string, (typeof sourcePosts)[number]>()
  for (const post of sourcePosts) {
    postById.set(`${post.userProfileId}:${post.id}`, post)
    if (post.publicNumber !== null) {
      postByPublicNumber.set(`${post.userProfileId}:${post.publicNumber}`, post)
    }
  }

  const entries = artifacts.map(artifact => {
    const number = sourcePostNumber(artifact.slug)
    const ref = number === null ? null : `${artifact.userProfileId}:${number}`
    const post = ref === null
      ? undefined
      : postByPublicNumber.get(ref) || postById.get(ref)
    const urls = (post?.replies || [])
      .map(reply => reply.url?.url)
      .filter((url): url is string => Boolean(url))
    const messages = artifact.conversation?.messages || []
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
    const aesthetic = normalizeAesthetic(
      artifact.userProfile.makerAesthetic || null,
      artifact.userProfile.slug || artifact.userProfile.username,
    )
    return {
      artifact,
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

  // Hearts and stars for every chat in the feed, one batched query — plus
  // per-comment counts so each bubble can carry its own footer.
  const [reactionMap, messageReactionMap, navCounts, siteProfile] = await Promise.all([
    artifactReactionCounts(artifacts.map(artifact => artifact.id), viewer?.id),
    messageReactionCounts(
      entries.flatMap(entry => entry.messages.map(message => message.id)),
      viewer?.id,
    ),
    loadSandNavCounts(),
    getSiteProfile(),
  ])

  // The front page belongs to the site profile (@wvrld, UserProfile 1):
  // its avatar is the masthead, the AI face in the feed, and the settings target.
  const siteAvatar = siteProfile?.avatarUrl
    ? (getOptimizedAvatarUrl(siteProfile.avatarUrl, 'medium') || siteProfile.avatarUrl)
    : '/sand_1.jpg'
  const siteAvatarSmall = siteProfile?.avatarUrl
    ? (getOptimizedAvatarUrl(siteProfile.avatarUrl, 'small') || siteProfile.avatarUrl)
    : siteAvatar
  const siteAesthetic = normalizeAesthetic(
    siteProfile?.makerAesthetic || null,
    siteProfile?.slug || 'wvrld',
  )
  const privileged = viewer?.role === 'owner'
    || viewer?.role === 'admin'
    || (viewer?.profile?.slug || viewer?.profile?.username || '').toLowerCase() === 'pieratt'

  // The composer posts as the signed-in maker — their avatar sits beside the
  // input so it reads as "you, about to post".
  const viewerProfile = viewer?.profile
  const viewerAvatar = viewerProfile?.avatarUrl
    ? (getOptimizedAvatarUrl(viewerProfile.avatarUrl, 'small') || viewerProfile.avatarUrl)
    : null
  const viewerAura = personalityAura(viewerProfile?.slug || viewerProfile?.username || 'sand-guest')
  const viewerAesthetic = normalizeAesthetic(
    viewerProfile?.makerAesthetic || null,
    viewerProfile?.slug || viewerProfile?.username,
  )
  const canSwitchProfiles = privileged
  const switchProfiles = canSwitchProfiles
    ? await prisma.userProfile.findMany({
        orderBy: [{ title: 'asc' }, { username: 'asc' }],
        take: 200,
        select: { username: true, slug: true, title: true, avatarUrl: true },
      })
    : []

  const filterableHome = !types

  // Every member, for the avatar grid under the front-page tagline (same
  // population as the nav's Members count).
  const members = filterableHome
    ? await prisma.userProfile.findMany({
        orderBy: { id: 'asc' },
        select: { username: true, slug: true, avatarUrl: true },
      })
    : []

  // Front-page dashboard row: every live postcard's packed links plus its
  // anonymous "sends" tally (the shared sand-state counter bumped by the
  // Send panel and the copy-link Share button).
  const homeStats = { postcards: 0, links: 0, sends: 0 }
  if (filterableHome) {
    const statCards = await prisma.artifact.findMany({
      where: {
        type: 'postcard',
        visibility: 'public',
        publishedRevisionId: { not: null },
        hiddenFromHome: false,
      },
      select: {
        publishedRevision: { select: { source: true } },
        state: { select: { data: true } },
      },
    })
    homeStats.postcards = statCards.length
    for (const card of statCards) {
      homeStats.links += extractPostcardUrlsFromHtml(card.publishedRevision?.source || '').length
      const sends = asSandStateData(card.state?.data).sends
      if (typeof sends === 'number' && Number.isFinite(sends)) homeStats.sends += sends
    }
  }

  // Featured carousel above the grid: the newest live postcards as flippable
  // render-route iframes — recent order regardless of the grid sort.
  const carouselItems = filterableHome
    ? entries
        .filter(entry => entry.artifact.type === 'postcard' && entry.artifact.publishedRevision?.id)
        .slice(0, 10)
        .map(({ artifact }) => ({
          artifactId: artifact.id,
          revisionId: artifact.publishedRevision!.id,
          href: `${WWWISH_PREFIX}/${artifact.userProfile.slug}/${artifact.slug}?object=1`,
          title: artifact.title,
          typeLabel: ARTIFACT_TYPE_LABELS.postcard,
          byline: `@${sandDisplayUsername(artifact.userProfile.username, artifact.userProfile.slug)}`,
          profileHref: `${WWWISH_PREFIX}/${artifact.userProfile.slug}`,
          avatarSrc: artifact.userProfile.avatarUrl
            ? (getOptimizedAvatarUrl(artifact.userProfile.avatarUrl, 'small') || artifact.userProfile.avatarUrl)
            : defaultAvatarDataUri(artifact.userProfile.slug || artifact.userProfile.username),
          aura: personalityAura(artifact.userProfile.slug || artifact.userProfile.username),
          when: shortTimeAgo(artifact.feedTimestamp),
          canDelete: Boolean(viewer && (privileged || artifact.userId === viewer.id)),
          canHide: Boolean(viewer && privileged),
          hiddenFromHome: artifact.hiddenFromHome,
          reactions: reactionMap.get(artifact.id) || EMPTY_REACTIONS,
        }))
    : []
  const frontComposer = (
    <div className={`sand-front-composer${filterableHome ? ' sand-gallery-composer' : ''}`}>
      <div className="sand-front-composer-form">
        <ChatComposer
          variant="front"
          userAvatarUrl={viewerAvatar || siteAvatarSmall}
          userHandle={sandDisplayUsername(
            viewerProfile?.username || siteProfile?.username || 'wvrld',
            viewerProfile?.slug || siteProfile?.slug,
          )}
          userAura={viewerAvatar ? viewerAura : personalityAura(siteProfile?.slug || 'wvrld')}
          aiFacet={viewerAvatar ? viewerAesthetic.aiFacet : undefined}
          accessLocked={!viewer?.email}
        />
      </div>
    </div>
  )
  const shell = (
    <main className="public-thing-shell chat-only is-nav-collapsed">
      <aside className="public-thing-projects">
        <div className="sand-projects-scroll">
          {filterableHome ? (
            <FrontFilterNav
              counts={navCounts}
            />
          ) : (
            <SandNavLinks
              active={nav}
              only={[
                'home',
                'bookmarks',
                'activity',
                'members',
                ...sandNavIdsFromCounts(navCounts),
              ]}
              counts={navCounts}
              homeBrand="none"
            />
          )}
          <NavListPager
            label={filterableHome ? 'Things' : 'Chats'}
            ariaLabel={filterableHome ? 'Latest public things' : 'Latest public chats'}
          >
            {artifacts.map(thing => {
              const isChat = isChatFirstSlug(thing.slug)
              const postType = isArtifactPostType(thing.type)
                ? thing.type
                : isChat ? 'text' : null
              const kindLabel = postType ? ARTIFACT_TYPE_LABELS[postType] : 'Vibe'
              const thingHref = `${WWWISH_PREFIX}/${thing.userProfile.slug}/${thing.slug}${postType !== 'text'
                ? `?object=1${nav !== 'home' ? `&nav=${nav}` : ''}`
                : ''}`
              const row = (
                <FeedRow
                  href={thingHref}
                  profileHref={`${WWWISH_PREFIX}/${thing.userProfile.slug}`}
                  title={thing.title}
                  kindLabel={kindLabel}
                  postType={postType}
                  username={thing.userProfile.username}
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
                      style={{ background: personalityAura(thing.userProfile.slug || thing.userProfile.username) }}
                    >
                      <img
                        src={thing.userProfile.avatarUrl
                          ? (getOptimizedAvatarUrl(thing.userProfile.avatarUrl, 'small') || thing.userProfile.avatarUrl)
                          : defaultAvatarDataUri(thing.userProfile.slug || thing.userProfile.username)}
                        alt=""
                        loading="lazy"
                      />
                    </span>
                  )}
                />
              )
              return filterableHome
                ? (
                    <ProfileFilterItem key={thing.id} type={thing.type}>
                      {row}
                    </ProfileFilterItem>
                  )
                : <Fragment key={thing.id}>{row}</Fragment>
            })}
          </NavListPager>
        </div>
        {siteProfile && (
          <AccountNook
            username={sandDisplayUsername(siteProfile.username, siteProfile.slug)}
            slug={siteProfile.slug || siteProfile.username}
            title={sandDisplayTitle(siteProfile.title, siteProfile.username, siteProfile.slug)}
            avatarUrl={siteProfile.avatarUrl}
            switchProfiles={switchProfiles}
          >
            <MakerThemeSettings
              handle={siteProfile.slug || siteProfile.username}
              initialAesthetic={siteAesthetic}
              canEdit={canEditMakerAesthetic({ viewer, targetProfile: siteProfile })}
              isSignedIn={Boolean(viewer?.email)}
              accountEmail={canEditMakerAesthetic({ viewer, targetProfile: siteProfile }) ? siteProfile.user?.email || null : null}
              avatarUrl={siteProfile.avatarUrl}
              initialTitle={siteProfile.title}
              initialDescription={siteProfile.description}
              initialLocation={siteProfile.location}
              initialWebsite={siteProfile.website}
              showWhenLocked
              compact
            />
          </AccountNook>
        )}
      </aside>

      {/* One running conversation of everyone's activity. Each entry wears its
          maker's palette through per-entry CSS vars — bubbles stay readable
          because both sides carry their own surface fills. */}
      <section className="public-chat-stage sand-front-stage sand-profile-stage sand-site-home" data-theme="front">
        <div className="public-chat-page">
          <header className="sand-masthead sand-masthead-front sand-masthead-wordmark">
            <div className="sand-masthead-wish">
              <h1 className="sand-masthead-stretch" aria-label="wwwish you were here">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="sand-masthead-wish-line"
                  src="/wwwish-you-were-here.svg"
                  alt="wwwish you were here"
                  width={400}
                  height={204}
                />
              </h1>
            </div>
            {/* On the front page the tagline moves below the carousel as a
                large headline; type feeds keep it here under the wordmark. */}
            {!filterableHome && siteProfile?.description?.trim() && (
              <p className="sand-masthead-bio">{siteProfile.description.trim()}</p>
            )}
          </header>

          {filterableHome ? (
            <>
              <section className="sand-profile-gallery-section" aria-label="Home feed">
                {carouselItems.length > 0 && (
                  <ProfileFilterItem type="postcard">
                    <div className="sand-home-hero">
                      <SandHomeCarousel items={carouselItems} />
                    </div>
                  </ProfileFilterItem>
                )}
                {siteProfile?.description?.trim() && (
                  <h2 className="sand-home-tagline">{siteProfile.description.trim()}</h2>
                )}
                {members.length > 0 && (
                  <div className="sand-home-members" aria-label="Members">
                    {members.map(member => {
                      const handle = member.slug || member.username
                      const name = `@${sandDisplayUsername(member.username, member.slug)}`
                      return (
                        <Link
                          key={handle}
                          className="sand-home-member"
                          href={`${WWWISH_PREFIX}/${handle}`}
                          aria-label={name}
                        >
                          <span
                            className={`sand-home-member-face${member.avatarUrl ? '' : ' is-default'}`}
                            style={{ background: personalityAura(handle) }}
                            aria-hidden="true"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={member.avatarUrl
                                ? (getOptimizedAvatarUrl(member.avatarUrl, 'small') || member.avatarUrl)
                                : defaultAvatarDataUri(handle)}
                              alt=""
                              loading="lazy"
                            />
                          </span>
                          <span className="sand-home-member-name">{name}</span>
                        </Link>
                      )
                    })}
                  </div>
                )}
                <div className="sand-home-stats" aria-label="Site stats">
                  <div className="sand-home-stat">
                    <b>{homeStats.postcards.toLocaleString('en-US')}</b>
                    <span>{homeStats.postcards === 1 ? 'postcard' : 'postcards'}</span>
                  </div>
                  <div className="sand-home-stat">
                    <b>{homeStats.links.toLocaleString('en-US')}</b>
                    <span>{homeStats.links === 1 ? 'link' : 'links'}</span>
                  </div>
                  <div className="sand-home-stat">
                    <b>{homeStats.sends.toLocaleString('en-US')}</b>
                    <span>{homeStats.sends === 1 ? 'send' : 'sends'}</span>
                  </div>
                </div>
              </section>
              {/* No composer on the front page — making happens on /new
                  (nav row + the fixed + button). */}
              <footer className="sand-home-footer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="sand-home-footer-mark"
                  src="/wvrld-chrome.svg"
                  alt=""
                  width={100}
                  height={47}
                />
                <p className="sand-home-footer-text">Beautiful internet • No © Aenternet 2029</p>
              </footer>
            </>
          ) : (
            <>
              {frontComposer}
              <p className="sand-recent-chats-label">{recentLabel}</p>
              <SandFeedChatEntries
                entries={entries}
                reactionMap={reactionMap}
                messageReactionMap={messageReactionMap}
                viewerEmail={viewer?.email}
                viewerId={viewer?.id}
                privileged={privileged}
                wrapEntry={false}
              />
            </>
          )}
        </div>
      </section>
    </main>
  )

  return filterableHome
    ? <ProfileFilterProvider>{shell}</ProfileFilterProvider>
    : shell
}
