/**
 * Finding the post that explains invitations and anons, so the Invites page
 * can link straight to it. It is found by its name and not by a fixed id, so
 * the link follows the post if it is rewritten, and it can be a thread of its
 * own or one reply inside another thread.
 */

export type GuideCandidate = {
  id: number
  comment: string | null
  parentPostId: number | null
  rootPostId: number | null
}

export type InviteGuide = { threadId: number; postId: number }

/** "Invitations & Anon", "Invites and Anons", "Invitations + Anonymity"… */
const NAMED = /\binvit(?:es?|ations?)\s*(?:&|\+|\/|and)\s*anon/i

/** Heading marks, list marks, bold and quote marks in front of a line. */
const LEAD = /^[\s#>*_~\-–—•|]+/

/** A reply that quotes another post starts with a line naming that post. */
const QUOTE_MARK = /^«\d+»/

/**
 * How surely a post is the one: 0 when it is named that (its first line),
 * 1 when a later line starts with the name, as a heading inside a longer post
 * would, 2 when the name only comes up in passing, and null when it never does.
 */
export function inviteGuideRank(comment: string | null | undefined): 0 | 1 | 2 | null {
  if (!comment || !NAMED.test(comment)) return null
  const lines = comment
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !QUOTE_MARK.test(line))
  const starts = (line: string) => {
    const found = line.replace(LEAD, '').match(NAMED)
    return Boolean(found && found.index === 0)
  }
  if (lines.length && starts(lines[0])) return 0
  if (lines.some(starts)) return 1
  return 2
}

/** The surest match; between equals a thread before a reply, then the older post. */
export function pickInviteGuide(posts: GuideCandidate[]): InviteGuide | null {
  let best: { post: GuideCandidate; rank: number } | null = null
  for (const post of posts) {
    const rank = inviteGuideRank(post.comment)
    if (rank == null) continue
    const isThread = post.parentPostId == null
    const better =
      !best ||
      rank < best.rank ||
      (rank === best.rank &&
        (isThread !== (best.post.parentPostId == null)
          ? isThread
          : post.id < best.post.id))
    if (better) best = { post, rank }
  }
  if (!best) return null
  const { post } = best
  return { threadId: post.rootPostId ?? post.parentPostId ?? post.id, postId: post.id }
}

/** Where the link goes: the thread, and the one post inside it when it is a reply. */
export function inviteGuideHref(guide: InviteGuide) {
  return guide.postId === guide.threadId
    ? `/forum/post/${guide.threadId}`
    : `/forum/post/${guide.threadId}#post-${guide.postId}`
}
