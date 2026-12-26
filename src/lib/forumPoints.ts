/** The +1s on one post, as one reader sees them. */
export type ForumPointTally = { count: number; mine: boolean }

export const NO_FORUM_POINTS: ForumPointTally = { count: 0, mine: false }

/** Fold the rows of who gave what into a tally per post. */
export function tallyForumPoints(
  rows: { postId: number; userId: string }[],
  viewerId: string | null,
): Record<number, ForumPointTally> {
  const out: Record<number, ForumPointTally> = {}
  for (const row of rows) {
    const tally = out[row.postId] || (out[row.postId] = { count: 0, mine: false })
    tally.count += 1
    if (viewerId && row.userId === viewerId) tally.mine = true
  }
  return out
}

/** What the member's press will come to, shown before the server answers. */
export function pressedForumPoint(tally: ForumPointTally): ForumPointTally {
  return tally.mine
    ? { count: Math.max(0, tally.count - 1), mine: false }
    : { count: tally.count + 1, mine: true }
}

/** How long a thread can stay an announcement. */
export const FORUM_ANNOUNCE_SPANS = [
  { id: 'day', label: '1 day', days: 1 },
  { id: 'week', label: '1 week', days: 7 },
  { id: 'month', label: '1 month', days: 30 },
] as const

export type ForumAnnounceSpan = (typeof FORUM_ANNOUNCE_SPANS)[number]['id']

export function forumAnnounceSpan(value: unknown): ForumAnnounceSpan | null {
  return FORUM_ANNOUNCE_SPANS.find(span => span.id === value)?.id || null
}

/** When an announcement made now, for this long, stops being one. */
export function forumAnnounceUntil(span: ForumAnnounceSpan, now = new Date()): Date {
  const days = FORUM_ANNOUNCE_SPANS.find(item => item.id === span)?.days || 1
  return new Date(now.getTime() + days * 24 * 60 * 60_000)
}

/** Is this thread still an announcement? */
export function forumAnnounced(until: string | null | undefined, now = new Date()): boolean {
  return Boolean(until) && new Date(until as string).getTime() > now.getTime()
}
