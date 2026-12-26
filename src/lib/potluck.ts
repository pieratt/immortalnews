import 'server-only'
import { randomInt } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import { oldeProfileHandle } from '@/lib/oldeTechShared'
import { shelfDisplayName } from '@/lib/shelfShared'
import { readThread, potluckItemsFor, type ReadablePost } from '@/lib/potluckRead'
import {
  potluckAddress,
  potluckCards,
  potluckKindOf,
  xPostUrl,
  type PotluckItem,
  type PotluckKind,
  type PotluckView,
} from '@/lib/potluckShared'
import { XApiError, xFetchPost, xFetchThread, xFillAuthors, xFindPostWithAddress, type XAuthor, type XPost } from '@/lib/potluckX'

/**
 * Potluck's server side: start a potluck, keep it in step with its thread
 * on X, and hand a page what it needs to draw the list.
 *
 * A potluck costs money to keep current (X bills each post it returns, and
 * reading a post for books is a model call), so every look is paced:
 * one look at a time per potluck, no sooner than the gaps below, and a
 * ceiling on how many posts a potluck will ever fetch.
 */

/** How long between looks for the post while a potluck is still waiting for it. */
const WAITING_GAP_MS = 20_000
/** How long between looks for new answers once the thread is found. */
const LIVE_GAP_MS = 90_000
/** A thread this old has had its say. The potluck stays up and stops asking X. */
const LIVE_FOR_MS = 30 * 24 * 60 * 60 * 1000
/** A link not posted within this long is not looked for again (the search only reaches back a week). */
const WAITING_FOR_MS = 7 * 24 * 60 * 60 * 1000
/** The most posts one potluck will fetch: what one runaway thread can cost, at about half a cent a post. */
const MAX_POSTS = 250
/** How many posts are read for books in one go. */
const READ_BATCH = 12
/** A post claimed for reading this long ago and still unread was dropped: take it again. */
const READ_CLAIM_MS = 3 * 60 * 1000

/** No vowels, so no words; no 0/1/l, so nothing misread. */
const SLUG_LETTERS = 'bcdfghjkmnpqrstvwxz23456789'

function newSlug() {
  return Array.from({ length: 7 }, () => SLUG_LETTERS[randomInt(SLUG_LETTERS.length)]).join('')
}

type PotluckWithPosts = Prisma.PotluckGetPayload<{ include: { posts: true } }>

/** The member looking, if they may start potlucks: signed in, with a profile. */
export async function loadPotluckViewer() {
  const user = await getArtifactUser()
  if (!user?.email || !user.profile) return null
  const handle = oldeProfileHandle(user.profile)
  return {
    id: user.id,
    admin: isSiteAdmin(user),
    handle,
    name: shelfDisplayName(user.profile.title, handle),
  }
}

export type PotluckViewer = Awaited<ReturnType<typeof loadPotluckViewer>>

export async function createPotluck(userId: string, kind: PotluckKind) {
  // A clash of seven random letters is rare, and the unique column settles it.
  for (let tries = 0; ; tries++) {
    try {
      return await prisma.potluck.create({ data: { slug: newSlug(), kind, userId } })
    } catch (error) {
      const clash = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
      if (!clash || tries >= 4) throw error
    }
  }
}

export function loadPotluck(slug: string) {
  return prisma.potluck.findUnique({ where: { slug }, include: { posts: true } })
}

/** A potluck without its posts: enough to name it and draw its card. */
export function loadPotluckHead(slug: string) {
  return prisma.potluck.findUnique({ where: { slug }, select: { slug: true, kind: true, rootName: true, rootHandle: true, rootText: true } })
}

/** The potlucks a member has started, newest first, for their start page. */
export async function loadPotlucksOf(userId: string) {
  const potlucks = await prisma.potluck.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 24,
    select: { slug: true, kind: true, rootText: true, rootPostId: true, createdAt: true, _count: { select: { posts: true } } },
  })
  return potlucks.map(potluck => ({
    slug: potluck.slug,
    kind: potluckKindOf(potluck.kind),
    text: potluck.rootText,
    posted: Boolean(potluck.rootPostId),
    posts: potluck._count.posts,
    createdAt: potluck.createdAt.toISOString(),
  }))
}

function readKeysOf(potluck: { readKeys: Prisma.JsonValue | null }) {
  return Array.isArray(potluck.readKeys) ? potluck.readKeys.filter((key): key is string => typeof key === 'string') : []
}

export function canManagePotluck(potluck: { userId: string | null }, viewer: PotluckViewer) {
  return Boolean(viewer && (viewer.admin || (potluck.userId && potluck.userId === viewer.id)))
}

/** A potluck as its page draws it. */
export async function potluckView(potluck: PotluckWithPosts, viewer: PotluckViewer): Promise<PotluckView> {
  const rootPost = potluck.posts.find(post => post.postId === potluck.rootPostId)
  const makerProfile = potluck.userId
    ? await prisma.userProfile.findUnique({ where: { userId: potluck.userId } })
    : null
  const makerHandle = makerProfile ? oldeProfileHandle(makerProfile) : null
  return {
    slug: potluck.slug,
    kind: potluckKindOf(potluck.kind),
    root: potluck.rootPostId && potluck.rootHandle
      ? {
          postId: potluck.rootPostId,
          url: xPostUrl(potluck.rootHandle, potluck.rootPostId),
          handle: potluck.rootHandle,
          name: potluck.rootName || potluck.rootHandle,
          avatar: potluck.rootAvatar,
          text: potluck.rootText || '',
        }
      : null,
    cards: potluckCards(
      potluck.posts.map(post => ({ ...post, items: post.items as PotluckItem[] | null })),
      readKeysOf(potluck),
      potluck.rootHandle ? { authorId: rootPost?.authorId ?? null, handle: potluck.rootHandle } : null,
    ),
    unread: potluck.posts.filter(post => post.items === null).length,
    syncState: potluck.syncState,
    owner: canManagePotluck(potluck, viewer),
    maker: makerHandle ? { handle: makerHandle, name: shelfDisplayName(makerProfile!.title, makerHandle) } : null,
  }
}

function postData(potluckId: string, post: XPost) {
  return {
    potluckId,
    postId: post.id,
    authorId: post.authorId,
    handle: post.handle,
    name: post.name,
    avatar: post.avatar,
    text: post.text,
    media: post.media as unknown as Prisma.InputJsonValue,
    replyToId: post.replyToId,
    postedAt: post.postedAt,
  }
}

/** Make a post the potluck's own: the one its answers are read from. */
async function setRoot(potluckId: string, root: XPost) {
  await prisma.$transaction([
    // Answers to another post belong to another thread.
    prisma.potluckPost.deleteMany({ where: { potluckId } }),
    prisma.potluck.update({
      where: { id: potluckId },
      data: {
        rootPostId: root.id,
        rootHandle: root.handle,
        rootName: root.name,
        rootAvatar: root.avatar,
        rootText: root.text,
        rootPostedAt: root.postedAt,
        newestPostId: null,
      },
    }),
    prisma.potluckPost.create({ data: postData(potluckId, root) }),
  ])
}

/** Fill a potluck from posts already in hand, with no call to X. For seeding and for tests. */
export async function fillPotluck(potluckId: string, root: XPost, replies: XPost[]) {
  await setRoot(potluckId, root)
  await prisma.potluckPost.createMany({ data: replies.map(post => postData(potluckId, post)), skipDuplicates: true })
}

/**
 * The maker points the potluck at a post themselves, by its address on X:
 * for a post the search has not found, or a thread that began before
 * the potluck did.
 */
export async function bindPotluckPost(potluckId: string, postId: string) {
  const root = await xFetchPost(postId)
  if (!root) return false
  await setRoot(potluckId, root)
  // Look for answers at once, not after the usual gap.
  await prisma.potluck.update({ where: { id: potluckId }, data: { syncedAt: null, syncState: 'ok' } })
  return true
}

export async function setPotluckRead(potluck: { id: string; readKeys: Prisma.JsonValue | null }, key: string, read: boolean) {
  const keys = new Set(readKeysOf(potluck))
  if (read) keys.add(key)
  else keys.delete(key)
  await prisma.potluck.update({ where: { id: potluck.id }, data: { readKeys: [...keys] } })
}

/**
 * The people already met in any potluck, by their id on X, so they need
 * not be looked up again. A name or picture may have changed since; a
 * thread's worth of slightly old names is a fair trade for not paying.
 */
async function knownAuthors(posts: XPost[]): Promise<Map<string, XAuthor>> {
  const ids = [...new Set(posts.map(post => post.authorId).filter((id): id is string => Boolean(id)))]
  if (!ids.length) return new Map()
  const rows = await prisma.potluckPost.findMany({
    where: { authorId: { in: ids }, handle: { not: 'i' } },
    distinct: ['authorId'],
    orderBy: { createdAt: 'desc' },
    select: { authorId: true, handle: true, name: true, avatar: true },
  })
  return new Map(rows.map(row => [row.authorId!, { handle: row.handle, name: row.name, avatar: row.avatar }]))
}

/** Ask X for the potluck's post if it has none yet, then for answers not yet seen. */
async function pullFromX(potluck: PotluckWithPosts) {
  let rootId = potluck.rootPostId
  let rootPostedAt = potluck.rootPostedAt
  let sinceId = potluck.newestPostId
  let have = potluck.posts.length

  if (!rootId) {
    if (Date.now() - potluck.createdAt.getTime() > WAITING_FOR_MS) return
    const root = await xFindPostWithAddress(potluckAddress(potluck.slug))
    if (!root) return
    await setRoot(potluck.id, root)
    rootId = root.id
    rootPostedAt = root.postedAt
    sinceId = null
    have = 1
  }
  if (!rootPostedAt || Date.now() - rootPostedAt.getTime() > LIVE_FOR_MS) return
  if (have >= MAX_POSTS) return

  const { posts, newestId } = await xFetchThread(rootId, { rootPostedAt, sinceId, limit: MAX_POSTS - have })
  if (posts.length) {
    const authors = await xFillAuthors(posts, await knownAuthors(posts))
    // What this look cost at X: posts at about half a cent each, and only `paid` people at a cent.
    console.info(`Potluck ${potluck.slug}: ${posts.length} new posts; authors ${authors.known} known, ${authors.free} named free, ${authors.paid} paid`)
    await prisma.potluckPost.createMany({ data: posts.map(post => postData(potluck.id, post)), skipDuplicates: true })
  }
  if (newestId && newestId !== sinceId) {
    await prisma.potluck.update({ where: { id: potluck.id }, data: { newestPostId: newestId } })
  }
}

/**
 * Read a batch of the potluck's unread posts for books. A post is claimed
 * before it is read, so two visitors arriving together do not pay for
 * the same reading twice.
 */
export async function readPotluckPosts(potluckId: string): Promise<number> {
  const potluck = await prisma.potluck.findUnique({ where: { id: potluckId }, include: { posts: { orderBy: { postedAt: 'asc' } } } })
  if (!potluck?.rootPostId) return 0
  const stale = new Date(Date.now() - READ_CLAIM_MS)
  const pending = potluck.posts
    .filter(post => post.items === null && (!post.readAt || post.readAt < stale))
    .slice(0, READ_BATCH)
  if (!pending.length) return 0

  const claimedAt = new Date()
  const claim = await prisma.potluckPost.updateMany({
    where: {
      id: { in: pending.map(post => post.id) },
      items: { equals: Prisma.DbNull },
      OR: [{ readAt: null }, { readAt: { lt: stale } }],
    },
    data: { readAt: claimedAt },
  })
  // Someone else took some of them. Leave the batch to them.
  if (claim.count !== pending.length) return 0

  const byId = new Map(potluck.posts.map(post => [post.postId, post]))
  const rootAuthor = byId.get(potluck.rootPostId)?.authorId ?? null
  const isAsker = (post: { authorId: string | null; handle: string }) =>
    rootAuthor ? post.authorId === rootAuthor : post.handle === potluck.rootHandle

  // The asker's answers to other people are talk, not picks. Their first
  // post, and any they hang directly under it themselves, are their own list.
  const askersOwn = new Set<string>([potluck.rootPostId])
  for (const post of potluck.posts) {
    if (isAsker(post) && post.replyToId && askersOwn.has(post.replyToId)) askersOwn.add(post.postId)
  }
  const worthReading = pending.filter(post => !isAsker(post) || askersOwn.has(post.postId))
  const talk = pending.filter(post => !worthReading.includes(post))

  try {
    if (talk.length) {
      await prisma.potluckPost.updateMany({ where: { id: { in: talk.map(post => post.id) } }, data: { items: [] } })
    }
    if (!worthReading.length) return talk.length

    // Shown to the reader: the first post, each post to read, and what each one answers.
    const shown = new Set<string>([potluck.rootPostId])
    for (const post of worthReading) {
      shown.add(post.postId)
      if (post.replyToId && byId.has(post.replyToId)) shown.add(post.replyToId)
    }
    const reading = new Set(worthReading.map(post => post.postId))
    const thread: ReadablePost[] = potluck.posts
      .filter(post => shown.has(post.postId))
      .map(post => ({
        postId: post.postId,
        handle: post.handle,
        name: post.name,
        text: post.text,
        media: Array.isArray(post.media) ? post.media as { url: string; alt: string }[] : [],
        replyToId: post.replyToId,
        asker: isAsker(post),
        read: reading.has(post.postId),
      }))

    const kind = potluckKindOf(potluck.kind)
    const found = await readThread(kind, thread)
    const shownById = new Map(thread.map(one => [one.postId, one]))
    for (const post of worthReading) {
      const items = await potluckItemsFor(kind, found.get(post.postId) ?? [], shownById.get(post.postId)!)
      await prisma.potluckPost.update({
        where: { id: post.id },
        data: { items: items as unknown as Prisma.InputJsonValue, readAt: new Date() },
      })
    }
  } catch (error) {
    console.error('Potluck reading failed', potluck.slug, error)
    // Let go of whatever is still unread so the next look takes it up again.
    await prisma.potluckPost.updateMany({
      where: { id: { in: pending.map(post => post.id) }, items: { equals: Prisma.DbNull }, readAt: claimedAt },
      data: { readAt: null },
    })
    return 0
  }
  return pending.length
}

/**
 * Bring a potluck up to date: fetch from X if it is time to, then read a
 * batch of unread posts. Safe to call as often as a page likes; it
 * does nothing when nothing is due. Returns the potluck as it now stands.
 */
export async function syncPotluck(slug: string) {
  const potluck = await loadPotluck(slug)
  if (!potluck) return null

  const gap = potluck.rootPostId ? LIVE_GAP_MS : WAITING_GAP_MS
  const due = new Date(Date.now() - gap)
  const claim = await prisma.potluck.updateMany({
    where: { id: potluck.id, OR: [{ syncedAt: null }, { syncedAt: { lt: due } }] },
    data: { syncedAt: new Date() },
  })
  if (claim.count) {
    let state = 'ok'
    try {
      await pullFromX(potluck)
    } catch (error) {
      state = error instanceof XApiError && error.kind === 'credits' ? 'credits' : 'error'
      // Out of credits is a known state, said once a look; anything else gets the whole error.
      if (state === 'credits') console.warn('Potluck: X is out of credits', slug)
      else console.error('Potluck look at X failed', slug, error)
    }
    if (state !== potluck.syncState) {
      await prisma.potluck.update({ where: { id: potluck.id }, data: { syncState: state } })
    }
  }

  await readPotluckPosts(potluck.id)
  return loadPotluck(slug)
}

/**
 * Bring every potluck that is still listening up to date: those waiting
 * for their post, and those whose thread is young. For a timer to call,
 * so a potluck fills even while nobody has its page open. Stops when
 * `budgetMs` is spent; what is left waits for the next call.
 */
export async function syncLivePotlucks(budgetMs: number) {
  const until = Date.now() + budgetMs
  const now = Date.now()
  const live = await prisma.potluck.findMany({
    where: {
      OR: [
        { rootPostId: null, createdAt: { gt: new Date(now - WAITING_FOR_MS) } },
        { rootPostedAt: { gt: new Date(now - LIVE_FOR_MS) } },
      ],
    },
    // The ones looked at longest ago go first, so none is starved.
    orderBy: { syncedAt: { sort: 'asc', nulls: 'first' } },
    take: 200,
    select: { id: true, slug: true },
  })
  let synced = 0
  for (const potluck of live) {
    if (Date.now() > until) break
    await syncPotluck(potluck.slug)
    synced++
  }
  // Time left over goes to reading what was fetched, a batch at a time.
  // A batch that reads nothing (the model failed, or another reader has
  // it) ends that potluck's turn, so a failing one cannot eat the budget.
  let read = 0
  for (const potluck of live) {
    for (let rounds = 0; rounds < 10 && Date.now() < until; rounds++) {
      const count = await readPotluckPosts(potluck.id)
      if (!count) break
      read += count
    }
    if (Date.now() > until) break
  }
  return { live: live.length, synced, read }
}
