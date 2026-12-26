import { randomInt } from 'crypto'
import { prisma } from '@/lib/prisma'
import {
  completeInvitationAcceptance,
  pendingInviteInclude,
  type AcceptedInvite,
} from '@/lib/acceptInvitation'
import { RESERVED_PUBLIC_HANDLES } from '@/lib/reservedHandles'
import { FORUM_KIND } from '@/lib/forumVeil'
import { pickInviteGuide, type InviteGuide } from '@/lib/forumInviteGuide'

/** No 0/o, 1/l/i: a code can be read aloud or typed from a screenshot. */
const INVITE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
export const INVITE_CODE_LENGTH = 7

/** What a member starts with. The founder's 20 are set by hand. */
export const NEW_MEMBER_INVITES = 2

export function newInviteCode() {
  let code = ''
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)]
  }
  return code
}

export function normalizeInviteCode(raw: unknown) {
  if (typeof raw !== 'string') return ''
  return raw.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 64)
}

export function normalizeInviteEmail(raw: unknown) {
  if (typeof raw !== 'string') return ''
  const email = raw.trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : ''
}

/** The name a guest asks for, as typed. Nothing is quietly rewritten. */
export function checkInviteUsername(raw: unknown):
  | { ok: true; username: string }
  | { ok: false; error: string } {
  const username = typeof raw === 'string' ? raw.trim().replace(/^@/, '').toLowerCase() : ''
  if (username.length < 2) return { ok: false, error: 'Pick a username, two letters or more.' }
  if (username.length > 24) return { ok: false, error: 'Keep the username to 24 characters.' }
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(username)) {
    return { ok: false, error: 'Usernames are letters, numbers, dashes and underscores.' }
  }
  if (RESERVED_PUBLIC_HANDLES.has(username)) {
    return { ok: false, error: 'That username is taken.' }
  }
  return { ok: true, username }
}

async function usernameTaken(username: string) {
  const existing = await prisma.userProfile.findFirst({
    where: { OR: [{ username }, { slug: username }] },
    select: { id: true },
  })
  return Boolean(existing)
}

/** Spend one invitation on a fresh link. Each link seats one person. */
export async function createForumInvite(userId: string) {
  const spent = await prisma.user.updateMany({
    where: { id: userId, inviteCredits: { gt: 0 } },
    data: { inviteCredits: { decrement: 1 } },
  })
  if (spent.count === 0) return null

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.invitation.create({
        data: { inviterUserId: userId, email: null, token: newInviteCode() },
      })
    } catch (error) {
      // A code that already exists: draw again.
      if ((error as { code?: string })?.code !== 'P2002') {
        await refundInvite(userId)
        throw error
      }
    }
  }
  await refundInvite(userId)
  return null
}

async function refundInvite(userId: string) {
  await prisma.user.update({
    where: { id: userId },
    data: { inviteCredits: { increment: 1 } },
  })
}

/**
 * Everyone gets NEW_MEMBER_INVITES in all. A member who joined when the
 * number was lower is made whole the next time they look: links already
 * made count, so this only ever fills the gap once.
 */
async function topUpForumInvites(userId: string) {
  const [user, made] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { inviteCredits: true } }),
    prisma.invitation.count({ where: { inviterUserId: userId } }),
  ])
  if (!user) return
  const owed = NEW_MEMBER_INVITES - made - user.inviteCredits
  if (owed <= 0) return
  // Matching on the count just read keeps two tabs from both paying out.
  await prisma.user.updateMany({
    where: { id: userId, inviteCredits: user.inviteCredits },
    data: { inviteCredits: { increment: owed } },
  })
}

/**
 * Every invitation a member still holds is turned into a link, so the page can
 * show them all at once, ready to copy. Nothing is left to press.
 */
export async function readyForumInvites(userId: string) {
  await topUpForumInvites(userId)
  for (let made = 0; made < 100; made++) {
    if (!(await createForumInvite(userId))) break
  }
  return listForumInvites(userId)
}

export async function listForumInvites(userId: string) {
  const [user, invitations] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { inviteCredits: true } }),
    prisma.invitation.findMany({
      where: { inviterUserId: userId },
      orderBy: { id: 'asc' },
    }),
  ])
  const acceptedIds = invitations
    .map(invite => invite.acceptedUserId)
    .filter((id): id is string => Boolean(id))
  const profiles = acceptedIds.length
    ? await prisma.userProfile.findMany({
        where: { userId: { in: acceptedIds } },
        select: { userId: true, slug: true, username: true },
      })
    : []
  const byUser = new Map(profiles.map(profile => [profile.userId, profile]))

  return {
    credits: user?.inviteCredits ?? 0,
    invites: invitations.map(invite => {
      const joined = invite.acceptedUserId ? byUser.get(invite.acceptedUserId) : null
      return {
        id: invite.id,
        // Only the member who holds the link sees this, and a used one opens nothing.
        code: invite.token,
        open: invite.status === 'pending',
        status: invite.status,
        createdAt: invite.createdAt.toISOString(),
        acceptedAt: invite.acceptedAt?.toISOString() ?? null,
        joined: joined ? { username: joined.username, slug: joined.slug } : null,
        anon: invite.anon,
      }
    }),
  }
}

let guideKept: { at: number; guide: InviteGuide | null } | null = null

/**
 * The post that explains invitations and anons, for the Invites page to link
 * to. Looked up at most once every five minutes on each server.
 */
export async function forumInviteGuide(): Promise<InviteGuide | null> {
  if (guideKept && Date.now() - guideKept.at < 5 * 60 * 1000) return guideKept.guide
  const posts = await prisma.post.findMany({
    where: { kind: FORUM_KIND, comment: { contains: 'anon', mode: 'insensitive' } },
    select: { id: true, comment: true, parentPostId: true, rootPostId: true },
    orderBy: { id: 'asc' },
    take: 500,
  })
  const guide = pickInviteGuide(posts)
  guideKept = { at: Date.now(), guide }
  return guide
}

/** The inviter decides whether a seat leaves a trace. Only their own. */
export async function setForumInviteAnon(userId: string, inviteId: number, anon: boolean) {
  const changed = await prisma.invitation.updateMany({
    where: { id: inviteId, inviterUserId: userId },
    data: { anon },
  })
  return changed.count > 0
}

type LineageName = { username: string; slug: string }

/**
 * Who brought a member in, and who they brought. Seats marked Anon are
 * left out of both, so neither bio points at the other.
 */
export async function forumLineage(handle: string): Promise<{
  invitedBy: LineageName | null
  invited: LineageName[]
  /** Every +1 the member's forum posts have been given. */
  points: number
} | null> {
  const name = handle.trim().toLowerCase()
  if (!name) return null
  const profile = await prisma.userProfile.findFirst({
    where: { OR: [{ slug: name }, { username: name }] },
    select: { userId: true, user: { select: { email: true } } },
  })
  if (!profile) return null

  const email = profile.user?.email?.trim().toLowerCase()
  const [cameBy, gave, points] = await Promise.all([
    prisma.invitation.findFirst({
      where: {
        status: 'accepted',
        OR: [{ acceptedUserId: profile.userId }, ...(email ? [{ email }] : [])],
      },
      orderBy: { acceptedAt: 'asc' },
      select: {
        anon: true,
        inviter: { select: { profile: { select: { username: true, slug: true } } } },
      },
    }),
    prisma.invitation.findMany({
      where: { inviterUserId: profile.userId, status: 'accepted', anon: false },
      orderBy: { acceptedAt: 'asc' },
      select: { acceptedUserId: true, email: true },
    }),
    // Zero until the points table exists.
    prisma.forumPoint.count({ where: { authorId: profile.userId } }).catch(() => 0),
  ])

  const ids = gave.map(row => row.acceptedUserId).filter((id): id is string => Boolean(id))
  const emails = gave
    .filter(row => !row.acceptedUserId && row.email)
    .map(row => row.email!.trim().toLowerCase())
  const guests = ids.length || emails.length
    ? await prisma.userProfile.findMany({
        where: {
          OR: [
            ...(ids.length ? [{ userId: { in: ids } }] : []),
            ...(emails.length ? [{ user: { email: { in: emails } } }] : []),
          ],
        },
        select: { userId: true, username: true, slug: true, user: { select: { email: true } } },
      })
    : []
  // Keep the order the seats were taken in.
  const seen = new Set<string>()
  const invited: LineageName[] = []
  for (const row of gave) {
    const rowEmail = row.email?.trim().toLowerCase()
    const guest = guests.find(g =>
      row.acceptedUserId ? g.userId === row.acceptedUserId : Boolean(rowEmail) && g.user?.email?.toLowerCase() === rowEmail,
    )
    if (!guest || guest.userId === profile.userId || seen.has(guest.userId)) continue
    seen.add(guest.userId)
    invited.push({ username: guest.username, slug: guest.slug })
  }

  const from = cameBy && !cameBy.anon ? cameBy.inviter.profile : null
  return {
    invitedBy: from ? { username: from.username, slug: from.slug } : null,
    invited,
    points,
  }
}

/** What the front page may say about a link before anyone has typed anything. */
export async function peekForumInvite(code: string) {
  if (!code) return null
  const invitation = await prisma.invitation.findUnique({
    where: { token: code },
    select: {
      status: true,
      email: true,
      inviter: { select: { profile: { select: { username: true } } } },
    },
  })
  if (!invitation) return null
  return {
    open: invitation.status === 'pending',
    inviter: invitation.inviter.profile?.username ?? null,
  }
}

/**
 * The link is the proof. A guest holding an open one names themself,
 * leaves an address for next time, and is signed in on the spot.
 */
export async function joinForumWithInvite(input: {
  code: unknown
  username: unknown
  email: unknown
}): Promise<
  | { ok: true; session: AcceptedInvite }
  | { ok: false; status: number; error: string }
> {
  const code = normalizeInviteCode(input.code)
  if (!code) return { ok: false, status: 400, error: 'This invite link is not valid.' }

  const name = checkInviteUsername(input.username)
  if (!name.ok) return { ok: false, status: 400, error: name.error }

  const email = normalizeInviteEmail(input.email)
  if (!email) return { ok: false, status: 400, error: 'Enter an email address.' }

  const invitation = await prisma.invitation.findUnique({
    where: { token: code },
    include: pendingInviteInclude,
  })
  if (!invitation) return { ok: false, status: 404, error: 'This invite link is not valid.' }
  if (invitation.status !== 'pending') {
    return { ok: false, status: 410, error: 'This invite link has already been used.' }
  }
  if (invitation.email && invitation.email.trim().toLowerCase() !== email) {
    return { ok: false, status: 403, error: 'This invite was sent to a different address.' }
  }

  const member = await prisma.user.findUnique({ where: { email }, select: { id: true } })
  if (member) {
    return { ok: false, status: 409, error: 'That email already has an account. Sign in instead.' }
  }
  if (await usernameTaken(name.username)) {
    return { ok: false, status: 409, error: 'That username is taken.' }
  }

  const result = await completeInvitationAcceptance(invitation, email)
  if (!result.ok) return result

  const { userId } = result.accepted
  await prisma.user.update({
    where: { id: userId },
    data: { inviteCredits: NEW_MEMBER_INVITES },
  })
  try {
    await prisma.userProfile.update({
      where: { userId },
      data: { username: name.username, slug: name.username, title: name.username },
    })
  } catch (error) {
    // Lost a race for the name. They are in under the handle made from
    // their email and can rename in settings.
    console.error('Invite join kept the default handle:', error)
  }

  return { ok: true, session: result.accepted }
}
