'use client'

import Link from 'next/link'
import {
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import {
  ARTIFACT_TYPE_LABELS,
  isArtifactPostType,
  type ArtifactPostType,
} from '@/lib/artifactTypes'
import type { ReactionCounts } from '@/lib/sandReactions'
import ArtifactTypeIcon from './ArtifactTypeIcon'
import ChatComposer from './ChatComposer'
import ChatMessageText from './ChatMessageText'
import ReactionButtons from './ReactionButtons'
import { replyFootprintExcerpt } from './ReplyFootprint'
import './sand-modals.css'

function quotePreview(text: string, max = 480) {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max).replace(/\s+\S*$/, '')}…`
}

function handleFromWho(who: string) {
  return who.replace(/^[@&]/, '').trim()
}

/**
 * Compact meta strip under each chat bubble.
 * DOM order is who → reply → type → like → save → when; user bubbles reverse
 * in CSS so the username stays closest to the avatar and the timestamp is
 * furthest out. Every item uses the same flex gap.
 */
export default function BubbleMeta({
  url,
  who,
  whoHref,
  model,
  when,
  kind,
  reactions,
  target,
  reply,
  avatar,
  accessLocked = false,
}: {
  /** The comment's own URL — used by reactions and the timestamp. */
  url: string
  /** "@username" for people, "&username" for the AI. */
  who: string
  /** Profile link for the who label. */
  whoHref?: string | null
  /** Optional LLM id — only for twin (&) bubbles. */
  model?: string | null
  when?: string
  /** Object type for this query/thread — omitted for plain chat. */
  kind?: ArtifactPostType | string | null
  reactions?: ReactionCounts
  target?:
    | { kind: 'message'; messageId: string }
    | { kind: 'artifact'; artifactId: string }
  /** When set, show Reply and open the composer lightbox. */
  reply?: {
    artifactId: string
    threadHref: string
    /** Body of the bubble being replied to. */
    quoteText?: string | null
    /** Real ArtifactMessage id when the target is a stored bubble. */
    messageId?: string | null
  } | null
  /** Feed avatar node — reused in the reply lightbox quote bubble. */
  avatar?: ReactNode
  accessLocked?: boolean
}) {
  const router = useRouter()
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [replyOpen, setReplyOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const postType = kind && isArtifactPostType(kind) && kind !== 'text' ? kind : null
  const kindLabel = postType ? ARTIFACT_TYPE_LABELS[postType] : null
  const empty = { likes: 0, saves: 0, likedByMe: false, savedByMe: false }
  const counts = reactions || empty
  // Model labels belong on AI twins only — never beside a human @handle.
  const modelLabel = who.startsWith('&') && model ? model : null
  const quoteText = reply?.quoteText?.trim() || ''
  const handle = handleFromWho(who)
  const isTwin = who.startsWith('&')
  const saidWho = handle ? `${handle} said...` : who
  // Clone so the feed avatar and lightbox quote can both mount.
  const quoteAvatar = isValidElement(avatar)
    ? cloneElement(avatar as ReactElement)
    : avatar

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!replyOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setReplyOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [replyOpen])

  const metaRow = (whoLabel: string, options?: { showReply?: boolean }) => (
    <div className="sand-msg-meta-row">
      {whoHref ? (
        <Link className="sand-msg-who" href={whoHref}>{whoLabel}</Link>
      ) : (
        <span className="sand-msg-who">{whoLabel}</span>
      )}
      {options?.showReply && reply && (
        <button
          type="button"
          className="sand-msg-reply"
          onClick={() => setReplyOpen(true)}
        >
          Reply
        </button>
      )}
      {modelLabel && <span className="sand-msg-model" title="Model">{modelLabel}</span>}
      {postType && kindLabel && (
        <span
          className={`sand-msg-kind is-${postType}`}
          title={kindLabel}
          aria-label={kindLabel}
        >
          <ArtifactTypeIcon type={postType} />
        </span>
      )}
      {target?.kind === 'message' ? (
        <ReactionButtons
          target="message"
          messageId={target.messageId}
          bookmarkHref={url}
          bookmarkTitle={`${who} on Wvrld`}
          likes={counts.likes}
          saves={counts.saves}
          likedByMe={counts.likedByMe}
          savedByMe={counts.savedByMe}
        />
      ) : target?.kind === 'artifact' ? (
        <ReactionButtons
          target="artifact"
          artifactId={target.artifactId}
          bookmarkHref={url}
          bookmarkTitle={`${who} on Wvrld`}
          likes={counts.likes}
          saves={counts.saves}
          likedByMe={counts.likedByMe}
          savedByMe={counts.savedByMe}
        />
      ) : (
        <ReactionButtons
          target="url"
          url={url}
          bookmarkHref={url}
          bookmarkTitle={`${who} on Wvrld`}
          likes={counts.likes}
          saves={counts.saves}
          likedByMe={counts.likedByMe}
          savedByMe={counts.savedByMe}
        />
      )}
      {when && (
        <Link className="sand-msg-when" href={url} title="Permalink">
          <time>{when}</time>
        </Link>
      )}
    </div>
  )

  // Portal the lightbox so it is NOT a sibling grid item inside .sand-feed-msg
  // (fragments put multiple children on the feed rail and squeeze the bubble).
  const lightbox = replyOpen && reply && mounted
    ? createPortal(
        <div
          className="sand-modal-backdrop sand-reply-lightbox-backdrop"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setReplyOpen(false)
          }}
        >
          <div
            className="sand-modal sand-reply-lightbox"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <div className="sand-reply-lightbox-head">
              <button
                ref={closeRef}
                type="button"
                className="sand-reply-lightbox-close"
                aria-label="Close"
                onClick={() => setReplyOpen(false)}
              >
                ×
              </button>
            </div>

            {quoteText && (
              <div
                className={`public-chat-msg ${isTwin ? 'assistant' : 'user sand-entry-call'} sand-feed-msg sand-reply-quote-msg`}
              >
                {isTwin ? (
                  <>
                    {quoteAvatar}
                    <div className="public-chat-assistant">
                      <ChatMessageText content={quotePreview(quoteText)} />
                    </div>
                    {metaRow(saidWho)}
                  </>
                ) : (
                  <>
                    <div className="public-chat-salvo public-chat-followup sand-call-bubble">
                      <ChatMessageText content={quotePreview(quoteText)} />
                    </div>
                    {quoteAvatar}
                    {metaRow(saidWho)}
                  </>
                )}
              </div>
            )}

            <h2 id={titleId} className="sand-reply-lightbox-label">
              reply
            </h2>

            <ChatComposer
              variant="reply"
              artifactId={reply.artifactId}
              replyToName={handle || undefined}
              replyToHuman={!isTwin}
              replyParent={{
                messageId: reply.messageId || null,
                excerpt: quoteText ? replyFootprintExcerpt(quoteText) : null,
                who,
                href: url,
              }}
              currentObjectType={kind}
              accessLocked={accessLocked}
              onPosted={() => {
                setReplyOpen(false)
                router.push(reply.threadHref)
              }}
            />
          </div>
        </div>,
        document.body,
      )
    : null

  return (
    <>
      {metaRow(who, { showReply: Boolean(reply) })}
      {lightbox}
    </>
  )
}
