/**
 * Olde follow is inverted: everyone follows everyone unless they have
 * explicitly muted the relationship. No row (or any non-muted status)
 * means Following — so a new signup is already following the room
 * without a backfill.
 */
export const OLDE_UNFOLLOW_STATUS = 'muted'

export function oldeIsFollowing(relationship?: { status: string } | null) {
  return relationship?.status !== OLDE_UNFOLLOW_STATUS
}
