import Link from 'next/link'
import { shortTimeAgo } from '@/lib/artifactFeed'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { personalityAura } from '@/lib/personalityAura'
import type { SandActivityRow } from '@/lib/sandActivity'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'

function actionLabel(type: string) {
  if (type === 'posted') return 'posted'
  if (type === 'replied') return 'replied'
  if (type === 'ai_replied') return 'summoned'
  if (type === 'liked') return 'liked'
  if (type === 'saved') return 'saved'
  return type
}

function excerptOf(row: SandActivityRow) {
  const meta = row.metadata as { excerpt?: string; artifactTitle?: string } | null
  if (meta?.excerpt) return meta.excerpt
  if (row.targetMessage?.content) {
    return row.targetMessage.content.replace(/\s+/g, ' ').trim().slice(0, 160)
  }
  return meta?.artifactTitle || row.targetArtifact?.title || ''
}

function targetHref(row: SandActivityRow) {
  const meta = row.metadata as {
    artifactSlug?: string
    ownerSlug?: string
  } | null
  const artifact = row.targetArtifact
    || row.targetMessage?.conversation.artifact
  if (!artifact) return null
  const ownerSlug = meta?.ownerSlug || artifact.userProfile.slug
  const base = `${WWWISH_PREFIX}/${ownerSlug}/${artifact.slug}`
  return row.targetMessageId ? `${base}#comment-${row.targetMessageId}` : base
}

function actorLabel(row: SandActivityRow) {
  if (row.type === 'ai_replied') {
    const meta = row.metadata as { speakerUsername?: string } | null
    const speaker = row.targetMessage?.speakerProfile
    const handle = speaker?.username || meta?.speakerUsername
    return handle ? `&${handle}` : '&ai'
  }
  const username = row.actor.profile?.username
  return username ? `@${username}` : 'someone'
}

function actorHref(row: SandActivityRow) {
  if (row.type === 'ai_replied') {
    const speaker = row.targetMessage?.speakerProfile
    if (speaker) return `${WWWISH_PREFIX}/${speaker.slug}`
  }
  const slug = row.actor.profile?.slug
  return slug ? `${WWWISH_PREFIX}/${slug}` : null
}

/**
 * Table-style activity feed: one action per row, aligned columns.
 */
export default function ActivityFeed({
  rows,
  emptyLabel = 'No activity yet.',
}: {
  rows: SandActivityRow[]
  emptyLabel?: string
}) {
  if (rows.length === 0) {
    return <p className="sand-empty sand-activity-empty">{emptyLabel}</p>
  }

  return (
    <div className="sand-activity-table" role="table" aria-label="Activity">
      <div className="sand-activity-head" role="row">
        <span role="columnheader">When</span>
        <span role="columnheader">Who</span>
        <span role="columnheader">Did</span>
        <span role="columnheader">What</span>
      </div>
      {rows.map(row => {
        const href = targetHref(row)
        const who = actorLabel(row)
        const whoLink = actorHref(row)
        const avatarUrl = row.type === 'ai_replied'
          ? row.targetMessage?.speakerProfile?.avatarUrl
          : row.actor.profile?.avatarUrl
        const handle = row.type === 'ai_replied'
          ? (row.targetMessage?.speakerProfile?.slug || row.actor.profile?.slug || 'sand')
          : (row.actor.profile?.slug || row.actor.profile?.username || 'sand')
        const aura = personalityAura(handle)
        const optimized = avatarUrl
          ? (getOptimizedAvatarUrl(avatarUrl, 'small') || avatarUrl)
          : null
        const excerpt = excerptOf(row)
        const title = row.targetArtifact?.title
          || row.targetMessage?.conversation.artifact.title
          || (row.metadata as { artifactTitle?: string } | null)?.artifactTitle
          || 'a chat'

        const whoCell = (
          <>
            <span className="sand-activity-avatar" style={{ background: aura }} aria-hidden="true">
              {optimized && <img src={optimized} alt="" loading="lazy" />}
            </span>
            <span className="sand-activity-who-text">{who}</span>
          </>
        )

        return (
          <div key={row.id} className="sand-activity-row" role="row">
            <time className="sand-activity-when" role="cell" dateTime={row.createdAt.toISOString()}>
              {href ? <Link href={href}>{shortTimeAgo(row.createdAt)}</Link> : shortTimeAgo(row.createdAt)}
            </time>
            <div className="sand-activity-who" role="cell">
              {whoLink ? <Link href={whoLink} className="sand-activity-who-link">{whoCell}</Link> : whoCell}
            </div>
            <span className="sand-activity-did" role="cell">{actionLabel(row.type)}</span>
            <div className="sand-activity-what" role="cell">
              {href ? (
                <Link href={href} className="sand-activity-target">
                  <strong>{title}</strong>
                  {excerpt && <span className="sand-activity-excerpt">{excerpt}</span>}
                </Link>
              ) : (
                <>
                  <strong>{title}</strong>
                  {excerpt && <span className="sand-activity-excerpt">{excerpt}</span>}
                </>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
