import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { canManageArtifact, getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import { orderArtifactsByPostTimestamp, shortTimeAgo, visibleUserPrompt } from '@/lib/artifactFeed'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { normalizeAesthetic } from '@/lib/makerAesthetic'
import { canEditMakerAesthetic } from '@/lib/makerSettingsAuth'
import { personalityAura } from '@/lib/personalityAura'
import { ARTIFACT_TYPE_LABELS, isArtifactPostType } from '@/lib/artifactTypes'
import { sandDisplayTitle, sandDisplayUsername } from '@/lib/siteProfile'
import { ensureMasterOverridesHydrated } from '@/lib/artifactMasterLive'
import { publicGenerationPrompt } from '@/lib/artifactPrompts'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'
import {
  EMPTY_REACTIONS,
  artifactReactionCounts,
  messageReactionCounts,
} from '@/lib/sandReactions'
import ChatComposer from '../../ChatComposer'
import AccountNook from '../../AccountNook'
import AiFacetAvatar from '../../AiFacetAvatar'
import BubbleFooter from '../../BubbleFooter'
import BubbleMeta from '../../BubbleMeta'
import BuildErrorMessage from '../../BuildErrorMessage'
import ChatMessageText from '../../ChatMessageText'
import ReplyFootprint from '../../ReplyFootprint'
import MakerThemeSettings from '../../MakerThemeSettings'
import ArtifactGalleryCard from '../../ArtifactGalleryCard'
import ArtifactGalleryPager from '../../ArtifactGalleryPager'
import ProfileArtifactCard from '../../ProfileArtifactCard'
import { extractArtifactPreviewImages } from '@/lib/artifactPreviewImage'
import ObjectLightboxClose from '../../ObjectLightboxClose'
import ObjectWorkspace from '../../ObjectWorkspace'
import ReactionButtons from '../../ReactionButtons'
import FeedRow from '../../FeedRow'
import NavListPager from '../../NavListPager'
import SandNavLinks, { type SandNavActive } from '../../SandNavLinks'
import { loadSandNavCounts, sandNavIdsFromCounts, typesForNavId } from '../../sandNavCounts'
import { ColumnMasthead } from '../../SandMasthead'
import ShareButton from '../../ShareButton'
import ArtifactHtmlEditor from '../../ArtifactHtmlEditor'
import {
  ArtifactCardHtmlEditor,
  ArtifactCardPreview,
  ArtifactCardPromptEditor,
} from '../../ArtifactCardEditors'
import ArtifactEditProposalCard from '../../ArtifactEditProposalCard'
import PaneHeader from '../../PaneHeader'
import SandObjectFrame from '../../SandObjectFrame'
import PostcardEditor from '../../PostcardEditor'
import { extractPostcardImagesFromMessages } from '@/lib/postcardEditor'
import { resolvePostcardSignature } from '@/lib/postcardSignature'
import ZinePromptEditor from '../../ZinePromptEditor'
import {
  artifactHasCoverMotion,
  defaultCardImageUrls,
  defaultCardPrompt,
  resolvedCardSource,
} from '@/lib/artifactCard'
import {
  ARTIFACT_EDIT_PROPOSAL_PROVIDER,
  parseArtifactEditProposal,
} from '@/lib/artifactEditProposal'
import { aiModelLabel, resolveBubbleSpeaker, speakerWhoLabel } from '@/lib/sandMessageSpeakers'
import '../../sand.css'

export const dynamic = 'force-dynamic'

/** Chat-first: link-collection Things and new chats open as conversation, not objects. */
function isChatFirstSlug(slug: string) {
  return /^from-post-\d+$/.test(slug) || /^chat-[a-z0-9-]+$/.test(slug)
}

function sourcePostNumber(slug: string) {
  const match = /^from-post-(\d+)$/.exec(slug)
  return match ? Number(match[1]) : null
}

export default async function PublicThingPage({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string; slug: string }>
  searchParams: Promise<{ profile?: string; object?: string; edit?: string; nav?: string; proposal?: string; panel?: string; card?: string }>
}) {
  const { handle, slug } = await params
  const query = await searchParams
  const profileMode = query.profile === '1'
  const cardEdit = query.card === '1'
  const objectNav: SandNavActive | null = (
    ['collections', 'scrolls', 'postcards', 'articles', 'galleries', 'apps'] as const
  ).includes(query.nav as 'collections' | 'scrolls' | 'postcards' | 'articles' | 'galleries' | 'apps')
    ? query.nav as SandNavActive
    : null
  // A card opened from a maker profile always lands in its conversation.
  // Explicit object links (and Edit card) still opt into the split workspace.
  const chatOnly = (profileMode || isChatFirstSlug(slug)) && query.object !== '1' && !cardEdit
  const viewer = await getArtifactUser()
  const profile = await prisma.userProfile.findFirst({
    where: {
      OR: [
        { slug: handle.toLowerCase() },
        { username: handle.toLowerCase() },
      ],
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
      color1: true,
      color2: true,
      makerAesthetic: true,
      user: { select: { email: true } },
    },
  })
  if (!profile) notFound()

  const postNumber = chatOnly ? sourcePostNumber(slug) : null

  const [artifact, recentThings, sourcePost, relatedPostcards] = await Promise.all([
    prisma.artifact.findFirst({
      where: {
        userProfileId: profile.id,
        slug,
        visibility: { in: ['public', 'unlisted'] },
        publishedRevisionId: { not: null },
      },
      include: {
        publishedRevision: true,
        currentRevision: true,
        revisions: {
          select: {
            id: true,
            revisionNumber: true,
            createdAt: true,
          },
          orderBy: { revisionNumber: 'desc' },
        },
        conversation: {
          include: {
            messages: {
              orderBy: { createdAt: 'asc' },
              include: {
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
    }),
    (async () => {
      const things = await prisma.artifact.findMany({
        where: {
          ...(profileMode ? { userProfileId: profile.id } : {}),
          ...(objectNav ? { type: { in: [...typesForNavId(objectNav)] } } : {}),
          visibility: 'public',
          publishedRevisionId: { not: null },
          // Site-wide nav omits admin-hidden chats; keep the open page in the list.
          ...(profileMode
            ? {}
            : {
                OR: [
                  { hiddenFromHome: false },
                  { userProfileId: profile.id, slug },
                ],
              }),
        },
        orderBy: { updatedAt: 'desc' },
        take: 120,
        select: {
          id: true,
          title: true,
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
              avatarUrl: true,
              color1: true,
              color2: true,
              makerAesthetic: true,
            },
          },
        },
      })
      return orderArtifactsByPostTimestamp(things)
    })(),
    postNumber === null
      ? Promise.resolve(null)
      : (async () => {
          const posts = await prisma.post.findMany({
            where: {
              userProfileId: profile.id,
              OR: [{ publicNumber: postNumber }, { id: postNumber }],
            },
            select: {
              id: true,
              publicNumber: true,
              comment: true,
              replies: {
                where: { urlId: { not: null } },
                orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
                select: {
                  url: {
                    select: {
                      url: true,
                      title: true,
                      description: true,
                      image1: true,
                    },
                  },
                },
              },
            },
          })
          return posts.find(post => post.publicNumber === postNumber)
            || posts.find(post => post.id === postNumber)
            || null
        })(),
    prisma.artifact.findMany({
      where: {
        userProfileId: profile.id,
        type: 'postcard',
        visibility: 'public',
        publishedRevisionId: { not: null },
        slug: { not: slug },
      },
      orderBy: { updatedAt: 'desc' },
      take: 40,
      select: {
        id: true,
        title: true,
        slug: true,
        type: true,
        updatedAt: true,
        userId: true,
        hiddenFromHome: true,
        cardSource: true,
        publishedRevision: { select: { source: true } },
      },
    }),
  ])
  if (!artifact?.publishedRevision) notFound()

  // Model labels for the version menu — read from generation attempts so this
  // page still loads when ArtifactRevision.model isn't on the Prisma client yet.
  const revisionIds = artifact.revisions.map(revision => revision.id)
  const revisionAttempts = revisionIds.length
    ? await prisma.artifactGenerationAttempt.findMany({
        where: {
          artifactId: artifact.id,
          resultRevisionId: { in: revisionIds },
          status: 'succeeded',
        },
        select: { resultRevisionId: true, model: true, provider: true },
        orderBy: { finishedAt: 'desc' },
      })
    : []
  const revisionModelById = new Map<string, { model: string; provider: string }>()
  for (const attempt of revisionAttempts) {
    if (!attempt.resultRevisionId || revisionModelById.has(attempt.resultRevisionId)) continue
    revisionModelById.set(attempt.resultRevisionId, {
      model: attempt.model,
      provider: attempt.provider,
    })
  }

  const canEditTheme = canEditMakerAesthetic({
    viewer,
    targetProfile: profile,
  })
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

  const chatLinks = (sourcePost?.replies || [])
    .map(reply => reply.url)
    .filter((url): url is NonNullable<typeof url> => Boolean(url?.url))

  // Chrome is global Sand CSS; maker aesthetic only drives AI avatar facet.
  const aesthetic = normalizeAesthetic(profile.makerAesthetic || null, profile.slug || profile.username)
  const bubbleKind = isArtifactPostType(artifact.type) ? artifact.type : null
  const allMessages = artifact.conversation?.messages || []
  const hasGeneratedObject = allMessages.some(
    message => message.role === 'assistant' && message.provider === 'artifact-generation-ai',
  )
  const visibleMessages = allMessages.filter(message => (
    message.provider === 'public-chat-user'
    || message.provider === 'public-chat-ai'
    || message.provider === 'artifact-generation-error'
    || message.provider === ARTIFACT_EDIT_PROPOSAL_PROVIDER
    || message.role === 'user'
  ))
  const displayUsername = sandDisplayUsername(profile.username, profile.slug)
  const displayTitle = sandDisplayTitle(profile.title, profile.username, profile.slug)
  const themeSettings = (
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
      showWhenLocked={profileMode}
      compact={!profileMode}
    />
  )

  const makerAvatar = (
    <Link
      className="sand-feed-avatar"
      href={`${WWWISH_PREFIX}/${profile.slug}`}
      aria-label={`View @${profile.username}'s profile`}
      style={{ background: personalityAura(profile.slug || profile.username) }}
    >
      {profile.avatarUrl && (
        <img src={getOptimizedAvatarUrl(profile.avatarUrl, 'small') || profile.avatarUrl} alt="" />
      )}
    </Link>
  )
  const aiAvatar = (
    <AiFacetAvatar
      avatarUrl={profile.avatarUrl ? (getOptimizedAvatarUrl(profile.avatarUrl, 'small') || profile.avatarUrl) : null}
      aura={personalityAura(profile.slug || profile.username)}
      rotation={aesthetic.aiFacet?.rotation}
      zoom={aesthetic.aiFacet?.zoom}
      href={`${WWWISH_PREFIX}/${profile.slug}`}
      label={`View @${profile.username}'s profile`}
    />
  )
  const lastGenerationRequestId = [...visibleMessages]
    .reverse()
    .find(message => message.role === 'user' && message.provider !== 'public-chat-user')
    ?.id
  const artifactHref = `${WWWISH_PREFIX}/${profile.slug}/${artifact.slug}`

  // Hearts and stars for every chat/object in the left nav, the open
  // artifact itself, and each comment in the thread.
  const [feedReactionMap, threadReactionMap, navCounts] = await Promise.all([
    artifactReactionCounts(
      [...recentThings.map(thing => thing.id), ...relatedPostcards.map(card => card.id)],
      viewer?.id,
    ),
    messageReactionCounts(visibleMessages.map(message => message.id), viewer?.id),
    loadSandNavCounts(profileMode ? { userProfileId: profile.id } : undefined),
  ])
  const artifactReactions = feedReactionMap.get(artifact.id) || EMPTY_REACTIONS
  const objectOpenHref = `${artifactHref}?object=1`

  // Composer posts as the signed-in viewer (admins may still act as this profile).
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

  const conversationThread = visibleMessages.flatMap(message => {
    const commentId = `comment-${message.id}`
    const commentUrl = `${artifactHref}#${commentId}`
    const bubbleFooter = (
      <BubbleFooter
        url={commentUrl}
        openHref={artifact.type !== 'text' ? objectOpenHref : commentUrl}
      />
    )
    const messageReactions = threadReactionMap.get(message.id) || EMPTY_REACTIONS
    const messageMeta = {
      target: { kind: 'message' as const, messageId: message.id },
      reactions: messageReactions,
    }
    const speaker = resolveBubbleSpeaker(message, profile)
    const speakerAesthetic = normalizeAesthetic(
      speaker.makerAesthetic || null,
      speaker.slug || speaker.username,
    )
    const speakerAvatarUrl = speaker.avatarUrl
      ? (getOptimizedAvatarUrl(speaker.avatarUrl, 'small') || speaker.avatarUrl)
      : null
    const speakerAura = personalityAura(speaker.slug || speaker.username)
    const speakerHref = `${WWWISH_PREFIX}/${speaker.slug}`
    const who = speakerWhoLabel(message.role, speaker.username)
    const model = aiModelLabel(message)
    const speakerAvatar = message.role === 'assistant' ? (
      <AiFacetAvatar
        avatarUrl={speakerAvatarUrl}
        aura={speakerAura}
        rotation={speakerAesthetic.aiFacet?.rotation}
        zoom={speakerAesthetic.aiFacet?.zoom}
        href={speakerHref}
        label={`View @${speaker.username}'s profile`}
      />
    ) : (
      <Link
        className="sand-feed-avatar"
        href={speakerHref}
        aria-label={`View @${speaker.username}'s profile`}
        style={{ background: speakerAura }}
      >
        {speakerAvatarUrl && <img src={speakerAvatarUrl} alt="" />}
      </Link>
    )
    const footprint = (
      <ReplyFootprint
        who={message.parentWho}
        excerpt={message.parentExcerpt}
        href={message.parentHref}
      />
    )
    const rendered = message.role === 'assistant'
      ? (
          <article id={commentId} key={message.id} className="public-chat-msg assistant public-chat-continuation sand-feed-msg">
            {speakerAvatar}
            <div className="public-chat-assistant">
              {footprint}
              {message.provider === 'artifact-generation-error' ? (
                <BuildErrorMessage
                  content={message.content}
                  artifactId={artifact.id}
                  href={artifactHref}
                  title={artifact.title}
                />
              ) : message.provider === ARTIFACT_EDIT_PROPOSAL_PROVIDER ? (
                <ArtifactEditProposalCard
                  content={message.content}
                  href={`${objectOpenHref}&edit=${
                    parseArtifactEditProposal(message.content)?.target === 'html' ? 'html' : '1'
                  }&proposal=${encodeURIComponent(message.id)}`}
                />
              ) : (
                <ChatMessageText
                  content={message.content}
                  clampLines={/^\s*!\[/.test(message.content) ? undefined : 16}
                />
              )}
              {bubbleFooter}
            </div>
            <BubbleMeta
              url={commentUrl}
              who={who}
              whoHref={speakerHref}
              model={model}
              when={shortTimeAgo(message.createdAt)}
              kind={bubbleKind}
              avatar={speakerAvatar}
              reply={{
                artifactId: artifact.id,
                threadHref: artifactHref,
                quoteText: message.provider === ARTIFACT_EDIT_PROPOSAL_PROVIDER
                  ? `${parseArtifactEditProposal(message.content)?.target.toUpperCase() || 'CODE'} revision`
                  : message.content,
                messageId: message.id,
              }}
              accessLocked={!viewer?.email}
              {...messageMeta}
            />
          </article>
        )
      : (
          <article
            id={commentId}
            key={message.id}
            className="public-chat-msg user sand-feed-msg sand-entry-call"
          >
            <div className="public-chat-salvo public-chat-followup sand-call-bubble">
              {footprint}
              <ChatMessageText content={visibleUserPrompt(message.content, message.provider)} clampLines={8} />
              {bubbleFooter}
            </div>
            {speakerAvatar}
            <BubbleMeta
              url={commentUrl}
              who={who}
              whoHref={speakerHref}
              when={shortTimeAgo(message.createdAt)}
              kind={bubbleKind}
              avatar={speakerAvatar}
              reply={{
                artifactId: artifact.id,
                threadHref: artifactHref,
                quoteText: visibleUserPrompt(message.content, message.provider),
                messageId: message.id,
              }}
              accessLocked={!viewer?.email}
              {...messageMeta}
            />
          </article>
        )
    const isGenerationRequest = message.role === 'user'
      && message.provider !== 'public-chat-user'
    if (
      !isGenerationRequest
      || !hasGeneratedObject
      || message.id !== lastGenerationRequestId
    ) return [rendered]
    if (artifact.type === 'text') return [rendered]
    const makerAura = personalityAura(profile.slug || profile.username)
    return [
      rendered,
      <article
        id={`comment-${message.id}-made`}
        key={`${message.id}-made`}
        className="public-chat-msg assistant public-chat-continuation sand-feed-msg sand-feed-made-msg"
      >
        {aiAvatar}
        <div className="sand-feed-made-card">
          <ProfileArtifactCard
            href={objectOpenHref}
            title={artifact.title}
            typeLabel={
              isArtifactPostType(artifact.type)
                ? ARTIFACT_TYPE_LABELS[artifact.type]
                : artifact.type
            }
            byline={`@${profile.username}`}
            imageUrls={extractArtifactPreviewImages(artifact.publishedRevision?.source)}
            cardSource={resolvedCardSource({
              cardSource: artifact.cardSource,
              title: artifact.title,
              type: artifact.type,
              animatedCover: artifactHasCoverMotion(artifact.publishedRevision?.source),
              imageUrls: defaultCardImageUrls(artifact.type, artifact.publishedRevision?.source),
              avatarUrl: getOptimizedAvatarUrl(profile.avatarUrl, 'medium') || profile.avatarUrl,
              aura: makerAura,
              aiFacet: aesthetic.aiFacet,
            })}
            when={shortTimeAgo(message.createdAt)}
            artifactId={artifact.id}
            postType={isArtifactPostType(artifact.type) ? artifact.type : null}
            profileHref={`${WWWISH_PREFIX}/${profile.slug}`}
            makerFace={{
              avatarUrl: getOptimizedAvatarUrl(profile.avatarUrl, 'medium') || profile.avatarUrl,
              aura: makerAura,
              rotation: aesthetic.aiFacet?.rotation,
              zoom: aesthetic.aiFacet?.zoom,
            }}
            avatar={(
              <span
                className="public-feed-avatar"
                aria-hidden="true"
                style={{ background: makerAura }}
              >
                {profile.avatarUrl && (
                  <img
                    src={getOptimizedAvatarUrl(profile.avatarUrl, 'small') || profile.avatarUrl}
                    alt=""
                  />
                )}
              </span>
            )}
            canDelete={Boolean(viewer && (privileged || artifact.userId === viewer.id))}
            canHide={Boolean(viewer && privileged)}
            hiddenFromHome={artifact.hiddenFromHome}
            reactions={artifactReactions}
            openObjectOnClick
            variant="thread"
          />
        </div>
        <BubbleMeta
          url={`${artifactHref}#comment-${message.id}-made`}
          who={`&${profile.username}`}
          whoHref={`${WWWISH_PREFIX}/${profile.slug}`}
          when={shortTimeAgo(message.createdAt)}
          kind={bubbleKind}
          target={{ kind: 'artifact', artifactId: artifact.id }}
          reactions={artifactReactions}
          avatar={aiAvatar}
          reply={{
            artifactId: artifact.id,
            threadHref: artifactHref,
            quoteText: artifact.title,
          }}
          accessLocked={!viewer?.email}
        />
      </article>,
    ]
  })

  // The opening message, exactly as posted: the comment plus the raw URLs.
  const opText = [
    (sourcePost?.comment || '').trim(),
    ...chatLinks.map(link => link.url),
  ].filter(Boolean).join('\n')
  const latestGenerationMessage = [...allMessages]
    .reverse()
    .find(message => message.role === 'user' && message.provider === 'artifact-generation-user')
  const originalGenerationMessage = allMessages
    .find(message => message.role === 'user' && message.provider === 'artifact-generation-user')
  const savedObjectDesignPrompt = [...allMessages]
    .reverse()
    .find(message => message.provider === 'artifact-design-prompt')
    || [...allMessages]
      .reverse()
      .find(message => message.provider === 'artifact-zine-design-prompt')
  const legacyGenerationPrompt = [...allMessages]
    .reverse()
    .find(message => message.provider === 'artifact-generation-prompt')
  const fallbackObjectPrompt = opText || [
    `Maintain and improve this ${artifact.type} object.`,
    `Title: ${artifact.title}`,
    artifact.description ? `Description: ${artifact.description}` : '',
  ].filter(Boolean).join('\n\n')
  await ensureMasterOverridesHydrated()
  const objectPrompt = publicGenerationPrompt({
    type: artifact.type,
    savedPrompt: savedObjectDesignPrompt?.content,
    attemptPrompt: legacyGenerationPrompt?.content,
    sourceComment: sourcePost?.comment,
    sourceUrls: chatLinks.map(link => link.url),
    generationMessage: latestGenerationMessage?.content,
    openingText: fallbackObjectPrompt,
  })
  // "Revert to master" rebuilds from the current factory recipe while
  // preserving maker intent on the object. Existing posts can opt into prompt
  // improvements without retyping their subject/collection.
  const originalObjectPrompt = publicGenerationPrompt({
    type: artifact.type,
    savedPrompt: savedObjectDesignPrompt?.content,
    attemptPrompt: legacyGenerationPrompt?.content,
    sourceComment: sourcePost?.comment,
    sourceUrls: chatLinks.map(link => link.url),
    generationMessage: originalGenerationMessage?.content,
    openingText: fallbackObjectPrompt,
    refreshDesign: true,
  })
  const canEditObjectPrompt = Boolean(
    viewer?.email && canManageArtifact(viewer, artifact.userId, artifact.userProfileId),
  )
  // Card faces are local maker chrome — same ownership bar as Delete /
  // Edit card in the gallery menu (not the email-gated object prompt bar).
  const canEditCard = Boolean(
    viewer && (privileged || canManageArtifact(viewer, artifact.userId, artifact.userProfileId)),
  )
  // Admins can write the open X-ray back to that type's site-wide master file.
  const canPromoteMaster = canEditObjectPrompt && isSiteAdmin(viewer)
  const canonicalHref = `${WWWISH_PREFIX}/${profile.slug}/${artifact.slug}`
  const cardImages = defaultCardImageUrls(artifact.type, artifact.publishedRevision?.source)
  const cardCover = cardImages[0]
    || extractArtifactPreviewImages(artifact.publishedRevision?.source)[0]
    || null
  const cardTypeLabel = isArtifactPostType(artifact.type)
    ? ARTIFACT_TYPE_LABELS[artifact.type]
    : undefined
  const persistedCardPrompt = artifact.cardPrompt?.trim() || ''
  const cardPromptValue = persistedCardPrompt || defaultCardPrompt({
    title: artifact.title,
    type: artifact.type,
    typeLabel: cardTypeLabel,
    coverImageUrl: cardCover,
    imageUrls: cardImages,
  })
  const cardSourceValue = resolvedCardSource({
    cardSource: artifact.cardSource,
    title: artifact.title,
    type: artifact.type,
    animatedCover: artifactHasCoverMotion(artifact.publishedRevision?.source),
    coverImageUrl: cardCover,
    imageUrls: cardImages,
    avatarUrl: getOptimizedAvatarUrl(profile.avatarUrl, 'medium') || profile.avatarUrl,
    aura: personalityAura(profile.slug || profile.username),
    aiFacet: aesthetic.aiFacet,
  })
  const requestedProposalMessage = canEditObjectPrompt && query.proposal
    ? allMessages.find(message => (
        message.id === query.proposal
        && message.provider === ARTIFACT_EDIT_PROPOSAL_PROVIDER
      ))
    : null
  const requestedProposal = requestedProposalMessage
    ? parseArtifactEditProposal(requestedProposalMessage.content)
    : null
  const requestedHtmlRevision = requestedProposal?.target === 'html'
    && requestedProposalMessage?.revisionId
    ? await prisma.artifactRevision.findFirst({
        where: {
          id: requestedProposalMessage.revisionId,
          artifactId: artifact.id,
        },
        select: { source: true },
      })
    : null
  const proposalDraft = requestedProposal
    ? {
        id: requestedProposalMessage!.id,
        source: requestedProposal.target === 'html'
          ? requestedHtmlRevision?.source || ''
          : requestedProposal.source || '',
        summary: requestedProposal.summary,
      }
    : undefined

  // A fresh element per render slot — reusing one node in several panes makes
  // React's dev overlay complain about unkeyed list children after RSC
  // serialization.
  const reactionButtonsFor = (slot: string) => (
    <ReactionButtons
      key={`reactions-${slot}`}
      target="artifact"
      artifactId={artifact.id}
      bookmarkHref={canonicalHref}
      bookmarkTitle={artifact.title}
      likes={artifactReactions.likes}
      saves={artifactReactions.saves}
      likedByMe={artifactReactions.likedByMe}
      savedByMe={artifactReactions.savedByMe}
    />
  )

  return (
    <main
      className={`public-thing-shell is-nav-collapsed${chatOnly ? ' chat-only' : ''}${
        artifact.type === 'scroll' ? ' is-scroll-object' : artifact.type === 'postcard' ? ' is-postcard-object' : ''
      }`}
    >
      {!chatOnly && <ObjectLightboxClose fallbackHref={WWWISH_PREFIX} />}
      <aside className="public-thing-projects">
        <div className="sand-projects-scroll">
          <SandNavLinks
            hideHome={profileMode}
            homeBrand="wordmark"
            active={objectNav || undefined}
            only={
              objectNav
                ? [
                    'home',
                    'bookmarks',
                    'activity',
                    'members',
                    ...sandNavIdsFromCounts(navCounts),
                  ]
                : profileMode
                  ? sandNavIdsFromCounts(navCounts)
                  : undefined
            }
            counts={navCounts}
            leading={profileMode ? (
              <ColumnMasthead
                href={`${WWWISH_PREFIX}/${profile.slug}`}
                name={displayTitle}
                subtitle={`@${displayUsername}`}
                avatarUrl={profile.avatarUrl ? (getOptimizedAvatarUrl(profile.avatarUrl, 'medium') || profile.avatarUrl) : null}
                aura={personalityAura(profile.slug || profile.username)}
              />
            ) : null}
          />
          <NavListPager
            label="Chats"
            ariaLabel={profileMode ? `Chats by ${profile.username}` : 'Latest public chats'}
          >
            {recentThings.map(thing => {
              const isChat = isChatFirstSlug(thing.slug)
              const postType = isArtifactPostType(thing.type)
                ? thing.type
                : isChat ? 'text' : null
              const kindLabel = postType ? ARTIFACT_TYPE_LABELS[postType] : 'Vibe'
              const thingHref = profileMode
                ? `${WWWISH_PREFIX}/${thing.userProfile.slug}/${thing.slug}?${[
                    'profile=1',
                    postType !== 'text' ? 'object=1' : '',
                  ].filter(Boolean).join('&')}`
                : `${WWWISH_PREFIX}/${thing.userProfile.slug}/${thing.slug}${postType !== 'text'
                  ? `?object=1${objectNav ? `&nav=${objectNav}` : ''}`
                  : ''}`
              return (
                <FeedRow
                  key={thing.id}
                  href={thingHref}
                  profileHref={`${WWWISH_PREFIX}/${thing.userProfile.slug}`}
                  title={thing.title}
                  kindLabel={kindLabel}
                  postType={postType}
                  username={thing.userProfile.username}
                  when={shortTimeAgo(thing.feedTimestamp)}
                  artifactId={thing.id}
                  active={thing.id === artifact.id}
                  canDelete={Boolean(viewer && (privileged || thing.userId === viewer.id))}
                  canHide={Boolean(viewer && privileged)}
                  hiddenFromHome={thing.hiddenFromHome}
                  reactions={feedReactionMap.get(thing.id) || EMPTY_REACTIONS}
                  avatar={(
                    <span
                      className="public-feed-avatar"
                      aria-hidden="true"
                      style={{ background: personalityAura(thing.userProfile.slug || thing.userProfile.username) }}
                    >
                      {thing.userProfile.avatarUrl && (
                        <img
                          src={getOptimizedAvatarUrl(thing.userProfile.avatarUrl, 'small') || thing.userProfile.avatarUrl}
                          alt=""
                          loading="lazy"
                        />
                      )}
                    </span>
                  )}
                />
              )
            })}
          </NavListPager>
        </div>
        <AccountNook
          username={displayUsername}
          slug={profile.slug || profile.username}
          title={displayTitle}
          avatarUrl={profile.avatarUrl}
          switchProfiles={switchProfiles}
        >
          {themeSettings}
        </AccountNook>
      </aside>

      {chatOnly ? (
        <section
          className="public-chat-stage sand-front-stage sand-profile-stage"
          data-theme="front"
        >
          <PaneHeader
            aria-label="chat panel controls"
            actions={(
              <>
                {reactionButtonsFor('window')}
                <ShareButton
                  url={canonicalHref}
                  title={artifact.title}
                  className="object-workspace-chrome-action"
                  label="Share"
                  copiedLabel="Copied"
                  sendArtifactId={artifact.id}
                />
              </>
            )}
          />
          {/* One scrolling page — a normal chat. The maker's style shapes it; nothing else. */}
          <div className="public-chat-page">
            {/* Same structural masthead as a profile page: centered avatar
                anchors who this conversation belongs to. */}
            <header className="sand-masthead sand-masthead-front sand-post-masthead">
              <Link
                className="sand-masthead-avatar"
                href={`${WWWISH_PREFIX}/${profile.slug}`}
                aria-label={`@${displayUsername}`}
                style={{ background: personalityAura(profile.slug || profile.username) }}
              >
                {profile.avatarUrl && (
                  <img
                    src={getOptimizedAvatarUrl(profile.avatarUrl, 'large') || profile.avatarUrl}
                    alt=""
                  />
                )}
              </Link>
              <h1>
                <Link href={`${WWWISH_PREFIX}/${profile.slug}`}>{displayTitle}</Link>
              </h1>
              <p className="sand-masthead-handle">
                <Link href={`${WWWISH_PREFIX}/${profile.slug}`}>@{displayUsername}</Link>
              </p>
            </header>

            {sourcePost && (
              <>
                <article id={`comment-source-${artifact.id}`} className="public-chat-msg user sand-feed-msg sand-entry-call">
                  <div className="public-chat-salvo public-chat-followup sand-call-bubble">
                    <ChatMessageText content={opText} clampLines={8} />
                    <BubbleFooter url={`${artifactHref}#comment-source-${artifact.id}`} />
                  </div>
                  {makerAvatar}
                  <BubbleMeta
                    url={`${artifactHref}#comment-source-${artifact.id}`}
                    who={`@${profile.username}`}
                    whoHref={`${WWWISH_PREFIX}/${profile.slug}`}
                    when={shortTimeAgo(artifact.createdAt)}
                    kind={bubbleKind}
                    avatar={makerAvatar}
                    reply={{
                      artifactId: artifact.id,
                      threadHref: artifactHref,
                      quoteText: opText,
                    }}
                    accessLocked={!viewer?.email}
                  />
                </article>

                {/* No mandate in the post = a generic acknowledgment, like any AI would give. */}
                <article id={`comment-source-reply-${artifact.id}`} className="public-chat-msg assistant sand-feed-msg">
                  {aiAvatar}
                  <div className="public-chat-assistant">
                    <p>
                      {chatLinks.length === 0
                        ? 'Got it.'
                        : chatLinks.length === 1
                          ? 'Got it. What would you like to know about this link?'
                          : 'Got it. What would you like to do with these links?'}
                    </p>
                    <BubbleFooter url={`${artifactHref}#comment-source-reply-${artifact.id}`} />
                  </div>
                  <BubbleMeta
                    url={`${artifactHref}#comment-source-reply-${artifact.id}`}
                    who={`&${profile.username}`}
                    whoHref={`${WWWISH_PREFIX}/${profile.slug}`}
                    when={shortTimeAgo(artifact.createdAt)}
                    kind={bubbleKind}
                    avatar={aiAvatar}
                    reply={{
                      artifactId: artifact.id,
                      threadHref: artifactHref,
                      quoteText:
                        chatLinks.length === 0
                          ? 'Got it.'
                          : chatLinks.length === 1
                            ? 'Got it. What would you like to know about this link?'
                            : 'Got it. What would you like to do with these links?',
                    }}
                    accessLocked={!viewer?.email}
                  />
                </article>
              </>
            )}

            {conversationThread}

            <div id="reply" className="sand-front-composer sand-thread-composer">
              <span
                className="sand-feed-avatar sand-front-composer-avatar"
                aria-hidden="true"
                style={{ background: postingAura }}
              >
                {postingAvatar && <img src={postingAvatar} alt="" />}
              </span>
              <div className="sand-front-composer-form">
                <ChatComposer
                  artifactId={artifact.id}
                  userAvatarUrl={postingAvatar}
                  userAura={postingAura}
                  aiFacet={postingAesthetic.aiFacet}
                  actingAsProfileId={privileged ? profile.id : undefined}
                  currentObjectType={artifact.type}
                  accessLocked={!viewer?.email}
                />
              </div>
            </div>
          </div>
        </section>
      ) : (
        <ObjectWorkspace
          allowChat={!cardEdit}
          chat={(
            <section
              key="chat-pane"
              className="public-chat-stage public-object-conversation sand-front-stage sand-profile-stage"
              data-theme="front"
            >
              <div className="public-chat-page">
                <header key="chat-masthead" className="sand-masthead sand-masthead-front sand-post-masthead">
                  <Link
                    className="sand-masthead-avatar"
                    href={`${WWWISH_PREFIX}/${profile.slug}`}
                    aria-label={`@${displayUsername}`}
                    style={{ background: personalityAura(profile.slug || profile.username) }}
                  >
                    {profile.avatarUrl && (
                      <img
                        src={getOptimizedAvatarUrl(profile.avatarUrl, 'large') || profile.avatarUrl}
                        alt=""
                      />
                    )}
                  </Link>
                  <h1>
                    <Link href={`${WWWISH_PREFIX}/${profile.slug}`}>{displayTitle}</Link>
                  </h1>
                  <p className="sand-masthead-handle">
                    <Link href={`${WWWISH_PREFIX}/${profile.slug}`}>@{displayUsername}</Link>
                  </p>
                </header>
                {conversationThread}
                <div id="reply" key="chat-composer-rail" className="sand-front-composer sand-thread-composer">
                  <span
                    className="sand-feed-avatar sand-front-composer-avatar"
                    aria-hidden="true"
                    style={{ background: postingAura }}
                  >
                    {postingAvatar && <img src={postingAvatar} alt="" />}
                  </span>
                  <div className="sand-front-composer-form">
                    <ChatComposer
                      key="chat-composer"
                      artifactId={artifact.id}
                      userAvatarUrl={postingAvatar}
                      userAura={postingAura}
                      aiFacet={postingAesthetic.aiFacet}
                      actingAsProfileId={privileged ? profile.id : undefined}
                      currentObjectType={artifact.type}
                      accessLocked={!viewer?.email}
                    />
                  </div>
                </div>
              </div>
            </section>
          )}
          object={cardEdit ? (
            <ArtifactCardPreview
              key="card-preview"
              title={artifact.title}
              source={cardSourceValue}
              href={`${canonicalHref}?object=1`}
              typeLabel={cardTypeLabel || 'Thing'}
              when={shortTimeAgo(artifact.updatedAt)}
              byline={`@${sandDisplayUsername(profile.username, profile.slug)}`}
              artifactId={artifact.id}
              postType={isArtifactPostType(artifact.type) ? artifact.type : null}
              profileHref={`${WWWISH_PREFIX}/${profile.slug}`}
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
                    />
                  )}
                </span>
              )}
              canDelete={canEditCard}
              canHide={Boolean(viewer && privileged)}
              hiddenFromHome={artifact.hiddenFromHome}
              reactions={artifactReactions}
            />
          ) : (
            <section key="object-pane" className="public-thing-stage" data-theme="front">
              {/* No title strip: the object is the whole panel, and the tools
                  overlay it from the workspace controls above. */}
              <div key="object-canvas" className="public-thing-canvas">
                <SandObjectFrame
                  artifactId={artifact.id}
                  title={artifact.title}
                  revisionId={(
                    canEditObjectPrompt
                    && artifact.currentRevision
                    && artifact.currentRevision.id !== artifact.publishedRevision.id
                  )
                    ? artifact.currentRevision.id
                    : artifact.publishedRevision.id}
                  draft={Boolean(
                    canEditObjectPrompt
                    && artifact.currentRevision
                    && artifact.currentRevision.id !== artifact.publishedRevision.id,
                  )}
                  reactions={artifactReactions}
                />
              </div>
              {artifact.type === 'postcard' && (
                <header className="sand-masthead sand-masthead-front sand-masthead-profile sand-postcard-maker">
                  <Link
                    className="sand-masthead-avatar"
                    href={`${WWWISH_PREFIX}/${profile.slug}`}
                    aria-label={`@${displayUsername}`}
                    style={{ background: personalityAura(profile.slug || profile.username) }}
                  >
                    {profile.avatarUrl && (
                      <img
                        src={getOptimizedAvatarUrl(profile.avatarUrl, 'large') || profile.avatarUrl}
                        alt=""
                      />
                    )}
                  </Link>
                  <h1>
                    <Link href={`${WWWISH_PREFIX}/${profile.slug}`}>{displayTitle}</Link>
                  </h1>
                  <p className="sand-masthead-handle">
                    <Link href={`${WWWISH_PREFIX}/${profile.slug}`}>@{displayUsername}</Link>
                  </p>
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
              )}
              {artifact.type === 'postcard' && relatedPostcards.length > 0 && (
                <div className="sand-postcard-more sand-profile-gallery-section">
                  <div className="sand-profile-gallery-heading">
                    <h2>More postcards by @{sandDisplayUsername(profile.username, profile.slug)}</h2>
                  </div>
                  <ArtifactGalleryPager>
                    {relatedPostcards.map(card => (
                      <ArtifactGalleryCard
                        key={card.id}
                        href={`${WWWISH_PREFIX}/${profile.slug}/${card.slug}?object=1`}
                        artifact={card}
                        maker={{
                          username: profile.username,
                          slug: profile.slug || profile.username,
                          avatarUrl: profile.avatarUrl,
                          makerAesthetic: profile.makerAesthetic,
                        }}
                        when={shortTimeAgo(card.updatedAt)}
                        reactions={feedReactionMap.get(card.id) || EMPTY_REACTIONS}
                        canDelete={Boolean(viewer && (privileged || card.userId === viewer.id))}
                        canHide={Boolean(viewer && privileged)}
                      />
                    ))}
                  </ArtifactGalleryPager>
                </div>
              )}
            </section>
          )}
          objectByline={(
            <Link
              key="object-byline"
              className="public-thing-byline"
              href={`${WWWISH_PREFIX}/${profile.slug}`}
              title={`Made by @${profile.username}`}
            >
              <span
                key="object-byline-avatar"
                className="public-thing-byline-avatar"
                style={{ background: personalityAura(profile.slug || profile.username) }}
              >
                {profile.avatarUrl && (
                  <img src={getOptimizedAvatarUrl(profile.avatarUrl, 'small') || profile.avatarUrl} alt="" />
                )}
              </span>
            </Link>
          )}
          editor={!cardEdit && artifact.type === 'postcard' && canEditObjectPrompt ? (
            <PostcardEditor
              key={`editor-${artifact.id}`}
              artifactId={artifact.id}
              artifactTitle={artifact.title}
              objectHref={`${canonicalHref}?object=1`}
              initialTitle={artifact.title}
              initialHtml={(
                canEditObjectPrompt && artifact.currentRevision?.source
              ) || artifact.publishedRevision.source}
              initialPrompt={objectPrompt || ''}
              defaultSignature={resolvePostcardSignature(
                aesthetic.postcardSignature,
                displayTitle,
              )}
              chatImages={extractPostcardImagesFromMessages(allMessages)}
              canEdit={canEditObjectPrompt}
            />
          ) : undefined}
          prompt={cardEdit ? (
            <ArtifactCardPromptEditor
              key={`card-prompt-${artifact.id}`}
              artifactId={artifact.id}
              initialPrompt={cardPromptValue}
              persistedPrompt={persistedCardPrompt}
              initialSource={cardSourceValue}
              canEdit={canEditCard}
              hasCustomCard={Boolean(artifact.cardSource?.trim() || artifact.cardPrompt?.trim())}
            />
          ) : objectPrompt ? (
            <ZinePromptEditor
              key={`prompt-${artifact.id}-${requestedProposal?.target === 'prompt' ? proposalDraft?.id || 'live' : 'live'}`}
              artifactId={artifact.id}
              artifactType={artifact.type}
              artifactTitle={artifact.title}
              objectHref={`${canonicalHref}?object=1`}
              initialPrompt={objectPrompt}
              proposalDraft={requestedProposal?.target === 'prompt' ? proposalDraft : undefined}
              originalPrompt={originalObjectPrompt || objectPrompt}
              canEdit={canEditObjectPrompt}
              canPromoteMaster={canPromoteMaster}
              actingAsProfileId={privileged ? profile.id : undefined}
            />
          ) : undefined}
          html={cardEdit ? (
            <ArtifactCardHtmlEditor
              key={`card-html-${artifact.id}`}
              artifactId={artifact.id}
              initialSource={cardSourceValue}
              canEdit={canEditCard}
            />
          ) : canEditObjectPrompt ? (
            <ArtifactHtmlEditor
              key={`html-${artifact.id}-${requestedProposal?.target === 'html' ? proposalDraft?.id || 'live' : 'live'}`}
              artifactId={artifact.id}
              artifactType={artifact.type}
              artifactTitle={artifact.title}
              objectHref={`${canonicalHref}?object=1`}
              initialSource={(
                canEditObjectPrompt && artifact.currentRevision?.source
              ) || artifact.publishedRevision.source}
              proposalDraft={requestedProposal?.target === 'html' ? proposalDraft : undefined}
              designPrompt={objectPrompt || ''}
              canEdit={canEditObjectPrompt}
              canPromoteMaster={canPromoteMaster}
            />
          ) : undefined}
          initialSideMode={
            cardEdit || query.panel === 'prompt'
              ? 'prompt'
              : query.panel === 'editor'
                || (!cardEdit && artifact.type === 'postcard' && query.edit === '1')
                ? 'editor'
                : query.panel === 'chat'
                  ? 'chat'
                  : query.edit === 'html' || query.panel === 'html'
                    ? 'html'
                    : query.edit === '1'
                      ? 'prompt'
                      : null
          }
          shareUrl={canonicalHref}
          shareTitle={artifact.title}
          artifactId={cardEdit ? undefined : artifact.id}
          artifactTitle={artifact.title}
          artifactType={artifact.type}
          actingAsProfileId={privileged ? profile.id : undefined}
          chatReactions={reactionButtonsFor('chat')}
          objectReactions={reactionButtonsFor('object')}
          versions={!cardEdit && canEditObjectPrompt && artifact.currentRevision ? {
            currentRevisionId: artifact.currentRevision.id,
            publishedRevisionId: artifact.publishedRevision.id,
            revisions: artifact.revisions.map(revision => {
              const meta = revisionModelById.get(revision.id)
              return {
                id: revision.id,
                revisionNumber: revision.revisionNumber,
                createdAt: revision.createdAt.toISOString(),
                model: meta?.model ?? null,
                provider: meta?.provider ?? null,
              }
            }),
          } : undefined}
        />
      )}
    </main>
  )
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string; slug: string }>
}) {
  const { handle, slug } = await params
  const artifact = await prisma.artifact.findFirst({
    where: {
      slug,
      visibility: { in: ['public', 'unlisted'] },
      userProfile: {
        OR: [{ slug: handle.toLowerCase() }, { username: handle.toLowerCase() }],
      },
    },
    select: { title: true, description: true, userProfile: { select: { username: true } } },
  })
  if (!artifact) return { title: 'Thing not found' }
  return {
    title: `${artifact.userProfile.username} • ${artifact.title}`,
    description: artifact.description || `A Thing made by ${artifact.userProfile.username}.`,
  }
}
