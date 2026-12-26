import { prisma } from '@/lib/prisma'

/** Compact elapsed time for feed rows: "now", "5m", "3h", "1d", "2w", "3mo", "1y". */
export function shortTimeAgo(date: Date, now = Date.now()) {
  const seconds = Math.max(0, Math.floor((now - date.getTime()) / 1000))
  if (seconds < 60) return 'now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}hr`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d`
  const weeks = Math.floor(days / 7)
  if (weeks < 9) return `${weeks}w`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months}mo`
  return `${Math.floor(days / 365)}y`
}

type FeedArtifact = {
  slug: string
  userProfileId: number
  updatedAt: Date
}

export function isChatFirstSlug(slug: string) {
  return /^from-post-\d+$/.test(slug) || /^chat-[a-z0-9-]+$/.test(slug)
}

export function sourcePostNumber(slug: string) {
  const match = /^from-post-(\d+)$/.exec(slug)
  return match ? Number(match[1]) : null
}

/** Plain-text excerpt: markdown folded away, whitespace collapsed, clamped. */
export function excerptText(text: string | null | undefined, max = 220) {
  const clean = (text || '')
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)\s]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max).replace(/\s+\S*$/, '')}…`
}

/** Strip the machine preamble off generation-request messages before display. */
export function visibleUserPrompt(content: string, provider: string | null) {
  if (provider === 'public-chat-user' || provider === 'artifact-generation-user') return content
  const blocks = content.split(/\n\s*\n/)
  if (
    blocks.length > 1
    && /^(Build a gallery post|Build a zine from this link dump|Research this (question|topic)|Analyze this image through)/i.test(blocks[0])
  ) {
    return blocks.slice(1).join('\n\n').trim()
  }
  // Legacy script-built prompts are internal instructions, not something the
  // maker typed — collapse them to a plain conversational line.
  if (/Return only the finished HTML document\.?\s*$/i.test(content.trim())) {
    return 'Make this into an object.'
  }
  return content
}

/**
 * Cover / title / chrome edits must not reshuffle the home grid. Call after
 * those writes so Prisma `@updatedAt` cannot leave a bumped timestamp.
 */
export async function pinArtifactUpdatedAt(artifactId: string, updatedAt: Date) {
  await prisma.artifact.update({
    where: { id: artifactId },
    data: { updatedAt },
  })
}

export async function orderArtifactsByPostTimestamp<T extends FeedArtifact>(artifacts: T[]) {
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
          createdAt: true,
        },
      })
    : []

  const publicNumberTimestamps = new Map<string, number>()
  const idTimestamps = new Map<string, number>()
  for (const post of sourcePosts) {
    idTimestamps.set(`${post.userProfileId}:${post.id}`, post.createdAt.getTime())
    if (post.publicNumber !== null) {
      publicNumberTimestamps.set(`${post.userProfileId}:${post.publicNumber}`, post.createdAt.getTime())
    }
  }

  const timestampFor = (artifact: FeedArtifact, number: number | null) => {
    if (number === null) return artifact.updatedAt.getTime()
    const key = `${artifact.userProfileId}:${number}`
    return publicNumberTimestamps.get(key) || idTimestamps.get(key) || artifact.updatedAt.getTime()
  }

  return artifacts
    .map(artifact => ({
      ...artifact,
      feedTimestamp: new Date(timestampFor(artifact, sourcePostNumber(artifact.slug))),
    }))
    .sort((left, right) => right.feedTimestamp.getTime() - left.feedTimestamp.getTime())
}
