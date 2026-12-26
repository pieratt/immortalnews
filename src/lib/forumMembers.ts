import { prisma } from '@/lib/prisma'
import { FORUM_KIND } from '@/lib/forumVeil'
import { MEMBER_SESSION_MAX_AGE_SECONDS } from '@/lib/acceptInvitation'

export type ForumMember = {
  username: string
  slug: string
  avatarUrl: string | null
  /** A line about themselves and where to find them, as set on their profile. */
  description: string | null
  website: string | null
  joinedAt: string
  /** Last time they loaded a page here. Null until they have been back since this was first recorded. */
  lastActiveAt: string | null
}

const MEMBERS_SHOWN = 500
const ABOUT_SHOWN = 240

/** The club opened its door, by invitation, on this day. */
const CLUB_OPENED = new Date('2026-12-04T00:00:00Z')
/** Being around has been recorded from this day. */
const PRESENCE_SINCE = new Date('2026-12-11T00:00:00Z')

const DAY_MS = 24 * 60 * 60_000
/**
 * A sign-in is kept for a fixed stretch, and each visit more than a day after
 * the last pushes its end out to that stretch from now. So a sign-in that ends
 * this late or later was used, give or take a day, since the club opened.
 */
const SIGNED_IN_SINCE_OPENING = new Date(
  CLUB_OPENED.getTime() + MEMBER_SESSION_MAX_AGE_SECONDS * 1000 - DAY_MS,
)

/**
 * Everyone who is part of the club, however they got in. Some came by
 * invitation. Others already had an account from the older site and simply
 * walked in signed in, so there is no record of them joining: they are known
 * by what they have done here instead. A member is anyone who has
 *   - been seen in the club since presence began being recorded,
 *   - posted or replied here,
 *   - liked a post here,
 *   - joined on one of the club's invitations, or
 *   - signed in, or come back while signed in, since the club opened.
 * The last of these is how someone from the older site who has only looked in
 * is found. A sign-in is not kept per site, so it also counts a visit to the
 * older site in that time. An account that has been nowhere since the club
 * opened is not listed, and neither are the radios, which never sign in.
 * Most recently around first.
 */
export async function listForumMembers(): Promise<ForumMember[]> {
  const invited = await prisma.invitation.findMany({
    where: { status: 'accepted', acceptedUserId: { not: null }, acceptedAt: { gte: CLUB_OPENED } },
    select: { acceptedUserId: true },
  })
  const invitedIds = invited.map(row => row.acceptedUserId).filter((id): id is string => Boolean(id))

  const rows = await prisma.userProfile.findMany({
    where: {
      OR: [
        { lastActiveAt: { gte: PRESENCE_SINCE } },
        { posts: { some: { kind: FORUM_KIND } } },
        { user: { likes: { some: { post: { kind: FORUM_KIND } } } } },
        { userId: { in: invitedIds } },
        { user: { sessions: { some: { expires: { gte: SIGNED_IN_SINCE_OPENING } } } } },
        { user: { emailVerified: { gte: CLUB_OPENED } } },
      ],
    },
    orderBy: [{ lastActiveAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    take: MEMBERS_SHOWN,
    select: {
      username: true,
      slug: true,
      avatarUrl: true,
      description: true,
      website: true,
      createdAt: true,
      lastActiveAt: true,
    },
  })
  return rows.map(row => ({
    username: row.username,
    slug: row.slug,
    avatarUrl: row.avatarUrl,
    description: row.description?.replace(/\s+/g, ' ').trim().slice(0, ABOUT_SHOWN) || null,
    website: row.website?.trim() || null,
    joinedAt: row.createdAt.toISOString(),
    // A stamp from before the club recorded presence is the older site's, not a visit here.
    lastActiveAt: row.lastActiveAt && row.lastActiveAt >= PRESENCE_SINCE ? row.lastActiveAt.toISOString() : null,
  }))
}
