import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'
import { isChatFirstSlug, shortTimeAgo, visibleUserPrompt } from '@/lib/artifactFeed'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { normalizeAesthetic, type MakerAesthetic } from '@/lib/makerAesthetic'
import { personalityAura } from '@/lib/personalityAura'
import { ARTIFACT_TYPE_LABELS, isArtifactPostType } from '@/lib/artifactTypes'
import { EMPTY_REACTIONS, type ReactionCounts } from '@/lib/sandReactions'
import { extractArtifactPreviewImages } from '@/lib/artifactPreviewImage'
import { artifactHasCoverMotion, defaultCardImageUrls, resolvedCardSource } from '@/lib/artifactCard'
import { aiModelLabel, resolveBubbleSpeaker, speakerWhoLabel } from '@/lib/sandMessageSpeakers'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'
import {
  ARTIFACT_EDIT_PROPOSAL_PROVIDER,
  parseArtifactEditProposal,
} from '@/lib/artifactEditProposal'
import AiFacetAvatar from './AiFacetAvatar'
import BubbleFooter from './BubbleFooter'
import BubbleMeta from './BubbleMeta'
import BuildErrorMessage from './BuildErrorMessage'
import ArtifactEditProposalCard from './ArtifactEditProposalCard'
import ChatMessageText from './ChatMessageText'
import ReplyFootprint from './ReplyFootprint'
import ProfileArtifactCard from './ProfileArtifactCard'
import { ProfileFilterItem } from './ProfileTypeFilter'

type FeedMaker = {
  username: string
  slug: string
  avatarUrl: string | null
  makerAesthetic?: unknown
}

type FeedSpeaker = {
  id: number
  username: string
  slug: string
  avatarUrl: string | null
  makerAesthetic?: unknown
}

type FeedMessage = {
  id: string
  role: string
  content: string
  provider: string | null
  model?: string | null
  createdAt: Date
  parentExcerpt?: string | null
  parentWho?: string | null
  parentHref?: string | null
  authorProfile?: FeedSpeaker | null
  speakerProfile?: FeedSpeaker | null
}

export type SandFeedChatEntry = {
  artifact: {
    id: string
    title: string
    slug: string
    type: string
    userId: string
    hiddenFromHome: boolean
    feedTimestamp: Date
    cardSource?: string | null
    publishedRevision?: { source: string | null } | null
    userProfile: FeedMaker
  }
  openingText: string
  openingResponse: string
  messages: FeedMessage[]
  aesthetic: MakerAesthetic
  hasGeneratedObject: boolean
  lastGenerationRequestId?: string
}

/**
 * Front / profile Chats tab — one running conversation of opening prompts
 * plus follow-up bubbles (same rail layout as the composer).
 */
export default function SandFeedChatEntries({
  entries,
  reactionMap,
  messageReactionMap,
  viewerEmail,
  viewerId,
  privileged,
  empty = <p className="sand-empty">Nothing public yet.</p>,
  wrapEntry,
}: {
  entries: SandFeedChatEntry[]
  reactionMap: Map<string, ReactionCounts>
  messageReactionMap: Map<string, ReactionCounts>
  viewerEmail?: string | null
  viewerId?: string | null
  privileged: boolean
  empty?: ReactNode
  /** When false, skip ProfileFilterItem wrapping (already filtered). */
  wrapEntry?: boolean
}) {
  const wrap = wrapEntry !== false
  if (entries.length === 0) return <>{empty}</>

  return (
    <div className="sand-entries sand-front-entries">
      {entries.map(({
        artifact,
        openingText,
        openingResponse,
        messages,
        aesthetic,
        hasGeneratedObject,
        lastGenerationRequestId,
      }) => {
        const maker = artifact.userProfile
        const thingHref = `${WWWISH_PREFIX}/${maker.slug}/${artifact.slug}`
        const objectHref = artifact.type !== 'text' && isChatFirstSlug(artifact.slug)
          ? `${thingHref}?object=1`
          : thingHref
        const ownerAvatarUrl = maker.avatarUrl
          ? (getOptimizedAvatarUrl(maker.avatarUrl, 'small') || maker.avatarUrl)
          : null
        const ownerAura = personalityAura(maker.slug || maker.username)
        const ownerUserAvatar = (
          <Link
            className="sand-feed-avatar"
            href={`${WWWISH_PREFIX}/${maker.slug}`}
            aria-label={`View @${maker.username}'s profile`}
            style={{ background: ownerAura }}
          >
            {ownerAvatarUrl && <img src={ownerAvatarUrl} alt="" loading="lazy" />}
          </Link>
        )
        const ownerAiAvatar = (
          <AiFacetAvatar
            avatarUrl={ownerAvatarUrl}
            aura={ownerAura}
            rotation={aesthetic.aiFacet?.rotation}
            zoom={aesthetic.aiFacet?.zoom}
            href={`${WWWISH_PREFIX}/${maker.slug}`}
            label={`View @${maker.username}'s profile`}
          />
        )
        const entryReactions = reactionMap.get(artifact.id) || EMPTY_REACTIONS
        const bubbleKind = isArtifactPostType(artifact.type) ? artifact.type : null
        const entry = (
          <article className="sand-entry sand-feed-entry">
            <Link className="sand-entry-when" href={thingHref}>
              <time>{shortTimeAgo(artifact.feedTimestamp)}</time>
            </Link>
            {openingText && (
              <div id={`comment-opening-${artifact.id}`} className="public-chat-msg user sand-entry-call sand-feed-msg">
                <div className="public-chat-salvo public-chat-followup sand-call-bubble">
                  <ChatMessageText content={openingText} clampLines={5} />
                  <BubbleFooter url={`${thingHref}#comment-opening-${artifact.id}`} openHref={objectHref} />
                </div>
                {ownerUserAvatar}
                <BubbleMeta
                  url={`${thingHref}#comment-opening-${artifact.id}`}
                  who={`@${maker.username}`}
                  whoHref={`${WWWISH_PREFIX}/${maker.slug}`}
                  when={shortTimeAgo(artifact.feedTimestamp)}
                  kind={bubbleKind}
                  avatar={ownerUserAvatar}
                  reply={{
                    artifactId: artifact.id,
                    threadHref: thingHref,
                    quoteText: openingText,
                  }}
                  accessLocked={!viewerEmail}
                />
              </div>
            )}

            {openingResponse && (
              <div id={`comment-opening-reply-${artifact.id}`} className="public-chat-msg assistant sand-entry-response sand-feed-msg">
                {ownerAiAvatar}
                <div className="public-chat-assistant">
                  <ChatMessageText content={openingResponse} clampLines={12} />
                  <BubbleFooter url={`${thingHref}#comment-opening-reply-${artifact.id}`} openHref={objectHref} />
                </div>
                <BubbleMeta
                  url={`${thingHref}#comment-opening-reply-${artifact.id}`}
                  who={`&${maker.username}`}
                  whoHref={`${WWWISH_PREFIX}/${maker.slug}`}
                  when={shortTimeAgo(artifact.feedTimestamp)}
                  kind={bubbleKind}
                  avatar={ownerAiAvatar}
                  reply={{
                    artifactId: artifact.id,
                    threadHref: thingHref,
                    quoteText: openingResponse,
                  }}
                  accessLocked={!viewerEmail}
                />
              </div>
            )}

            {messages.map(message => {
              if (
                message.role === 'assistant'
                && !['public-chat-ai', 'artifact-generation-error', ARTIFACT_EDIT_PROPOSAL_PROVIDER].includes(message.provider || '')
              ) return null
              const isUser = message.role === 'user'
              const madeObject = isUser
                && hasGeneratedObject
                && message.id === lastGenerationRequestId
              const commentUrl = `${thingHref}#comment-${message.id}`
              const speaker = resolveBubbleSpeaker(message, maker)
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
              const speakerAvatar = isUser ? (
                <Link
                  className="sand-feed-avatar"
                  href={speakerHref}
                  aria-label={`View @${speaker.username}'s profile`}
                  style={{ background: speakerAura }}
                >
                  {speakerAvatarUrl && <img src={speakerAvatarUrl} alt="" loading="lazy" />}
                </Link>
              ) : (
                <AiFacetAvatar
                  avatarUrl={speakerAvatarUrl}
                  aura={speakerAura}
                  rotation={speakerAesthetic.aiFacet?.rotation}
                  zoom={speakerAesthetic.aiFacet?.zoom}
                  href={speakerHref}
                  label={`View @${speaker.username}'s profile`}
                />
              )
              return (
                <Fragment key={message.id}>
                  <div
                    id={`comment-${message.id}`}
                    className={`public-chat-msg ${isUser ? 'user sand-entry-call' : 'assistant public-chat-continuation'} sand-feed-msg`}
                  >
                    {isUser ? (
                      <>
                        <div className="public-chat-salvo public-chat-followup sand-call-bubble">
                          <ReplyFootprint
                            who={message.parentWho}
                            excerpt={message.parentExcerpt}
                            href={message.parentHref}
                          />
                          <ChatMessageText content={visibleUserPrompt(message.content, message.provider)} clampLines={8} />
                          <BubbleFooter url={commentUrl} openHref={objectHref} />
                        </div>
                        {speakerAvatar}
                        <BubbleMeta
                          url={commentUrl}
                          who={who}
                          whoHref={speakerHref}
                          when={shortTimeAgo(message.createdAt)}
                          kind={bubbleKind}
                          target={{ kind: 'message', messageId: message.id }}
                          reactions={messageReactionMap.get(message.id) || EMPTY_REACTIONS}
                          avatar={speakerAvatar}
                          reply={{
                            artifactId: artifact.id,
                            threadHref: thingHref,
                            quoteText: visibleUserPrompt(message.content, message.provider),
                            messageId: message.id,
                          }}
                          accessLocked={!viewerEmail}
                        />
                      </>
                    ) : (
                      <>
                        {speakerAvatar}
                        <div className="public-chat-assistant">
                          <ReplyFootprint
                            who={message.parentWho}
                            excerpt={message.parentExcerpt}
                            href={message.parentHref}
                          />
                          {message.provider === 'artifact-generation-error' ? (
                            <BuildErrorMessage
                              content={message.content}
                              artifactId={artifact.id}
                              href={thingHref}
                              title={artifact.title}
                            />
                          ) : message.provider === ARTIFACT_EDIT_PROPOSAL_PROVIDER ? (
                            <ArtifactEditProposalCard
                              content={message.content}
                              href={`${thingHref}?object=1&edit=${
                                parseArtifactEditProposal(message.content)?.target === 'html' ? 'html' : '1'
                              }&proposal=${encodeURIComponent(message.id)}`}
                            />
                          ) : (
                            <ChatMessageText
                              content={message.content}
                              clampLines={/^\s*!\[/.test(message.content) ? undefined : 12}
                            />
                          )}
                          <BubbleFooter url={commentUrl} openHref={objectHref} />
                        </div>
                        <BubbleMeta
                          url={commentUrl}
                          who={who}
                          whoHref={speakerHref}
                          model={model}
                          when={shortTimeAgo(message.createdAt)}
                          kind={bubbleKind}
                          target={{ kind: 'message', messageId: message.id }}
                          reactions={messageReactionMap.get(message.id) || EMPTY_REACTIONS}
                          avatar={speakerAvatar}
                          reply={{
                            artifactId: artifact.id,
                            threadHref: thingHref,
                            quoteText: message.provider === ARTIFACT_EDIT_PROPOSAL_PROVIDER
                              ? `${parseArtifactEditProposal(message.content)?.target.toUpperCase() || 'CODE'} revision`
                              : message.content,
                            messageId: message.id,
                          }}
                          accessLocked={!viewerEmail}
                        />
                      </>
                    )}
                  </div>
                  {madeObject && artifact.type !== 'text' && (
                    <div
                      id={`comment-${message.id}-made`}
                      className="public-chat-msg assistant public-chat-continuation sand-feed-msg sand-feed-made-msg"
                    >
                      <div className="sand-feed-made-card">
                        <ProfileArtifactCard
                          href={objectHref}
                          title={artifact.title}
                          typeLabel={
                            isArtifactPostType(artifact.type)
                              ? ARTIFACT_TYPE_LABELS[artifact.type]
                              : artifact.type
                          }
                          byline={`@${maker.username}`}
                          imageUrls={extractArtifactPreviewImages(artifact.publishedRevision?.source)}
                          cardSource={resolvedCardSource({
                            cardSource: artifact.cardSource,
                            title: artifact.title,
                            type: artifact.type,
                            animatedCover: artifactHasCoverMotion(artifact.publishedRevision?.source),
                            imageUrls: defaultCardImageUrls(
                              artifact.type,
                              artifact.publishedRevision?.source,
                            ),
                            avatarUrl: getOptimizedAvatarUrl(maker.avatarUrl, 'medium') || maker.avatarUrl,
                            aura: ownerAura,
                            aiFacet: aesthetic.aiFacet,
                          })}
                          when={shortTimeAgo(message.createdAt)}
                          artifactId={artifact.id}
                          postType={isArtifactPostType(artifact.type) ? artifact.type : null}
                          profileHref={`${WWWISH_PREFIX}/${maker.slug}`}
                          makerFace={{
                            avatarUrl: getOptimizedAvatarUrl(maker.avatarUrl, 'medium') || maker.avatarUrl,
                            aura: ownerAura,
                            rotation: aesthetic.aiFacet?.rotation,
                            zoom: aesthetic.aiFacet?.zoom,
                          }}
                          avatar={(
                            <span
                              className="public-feed-avatar"
                              aria-hidden="true"
                              style={{ background: ownerAura }}
                            >
                              {ownerAvatarUrl && (
                                <img src={ownerAvatarUrl} alt="" loading="lazy" />
                              )}
                            </span>
                          )}
                          canDelete={Boolean(viewerId && (privileged || artifact.userId === viewerId))}
                          canHide={Boolean(viewerId && privileged)}
                          hiddenFromHome={artifact.hiddenFromHome}
                          reactions={entryReactions}
                        />
                      </div>
                    </div>
                  )}
                </Fragment>
              )
            })}
          </article>
        )
        return wrap ? (
          <ProfileFilterItem key={artifact.id} type={artifact.type}>
            {entry}
          </ProfileFilterItem>
        ) : (
          <Fragment key={artifact.id}>{entry}</Fragment>
        )
      })}
    </div>
  )
}
