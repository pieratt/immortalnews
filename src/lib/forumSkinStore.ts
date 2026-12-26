/**
 * Where a skin's reworked stylesheets are kept, and who may rework them.
 *
 * Each change made in a skin's workshop is a new row. The newest row is what
 * the author is working on, and only they see it. The row published last is
 * what members wearing the skin get. With nothing published, members get the
 * stylesheet built into the code, and the workshop starts from that.
 */
import { prisma } from '@/lib/prisma'
import { isSiteAdmin } from '@/lib/artifactAuth'
import { cleanSkinCss, scopeSkinCss } from '@/lib/forumSkinCss'
import { SKIN_SOURCES } from '@/app/forum/skins/builtSkins'
import { forumSkin, liveSkinScope, SKIN_CHANGES_A_DAY, type ForumSkin } from '@/app/forum/skins/forumSkins'

type Viewer =
  | { id: string; role?: string | null; profile?: { slug?: string | null; username?: string | null } | null }
  | null
  | undefined

/** A skin that has a workshop, or nothing. */
export function workshopSkin(id: string) {
  const skin = forumSkin(id)
  return skin?.workshop && SKIN_SOURCES[skin.id] ? skin : null
}

/** The member the skin is credited to, and the people who run the club. */
export function canReworkForumSkin(viewer: Viewer, skin: ForumSkin) {
  if (!viewer) return false
  if (isSiteAdmin(viewer)) return true
  const by = (skin.by || '').toLowerCase()
  if (!by) return false
  return [viewer.profile?.slug, viewer.profile?.username].some(name => (name || '').toLowerCase() === by)
}

/** The skin as first built, in the same tidy form every later version is kept in. */
export function builtSkinSource(skin: string) {
  return cleanSkinCss(SKIN_SOURCES[skin] || '').source
}

/** What members wearing the skin get, when something has been published. */
export async function publishedForumSkin(skin: string) {
  const row = await prisma.forumSkinVersion.findFirst({
    where: { skin, publishedAt: { not: null } },
    orderBy: { publishedAt: 'desc' },
    select: { id: true, source: true },
  })
  return row ? { version: row.id, css: scopeSkinCss(row.source, liveSkinScope(skin)) } : null
}

/** How many more times today the model may be asked to change this skin. */
export async function forumSkinChangesLeft(skin: string) {
  const used = await prisma.forumSkinVersion.count({
    where: { skin, generated: true, createdAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  })
  return Math.max(0, SKIN_CHANGES_A_DAY - used)
}

/** Everything the workshop page shows. */
export async function forumSkinWorkshop(skin: string) {
  const [head, published, rows, left] = await Promise.all([
    prisma.forumSkinVersion.findFirst({
      where: { skin },
      orderBy: { id: 'desc' },
      select: { id: true, source: true },
    }),
    prisma.forumSkinVersion.findFirst({
      where: { skin, publishedAt: { not: null } },
      orderBy: { publishedAt: 'desc' },
      select: { id: true, source: true },
    }),
    prisma.forumSkinVersion.findMany({
      where: { skin },
      orderBy: { id: 'desc' },
      take: 30,
      select: { id: true, prompt: true, summary: true, generated: true, by: true, createdAt: true },
    }),
    forumSkinChangesLeft(skin),
  ])
  const built = builtSkinSource(skin)
  const source = head?.source ?? built
  return {
    skin,
    cap: SKIN_CHANGES_A_DAY,
    left,
    /** The stylesheet being worked on, as written. */
    source,
    /** The same, ready for the page. Nothing while the skin is still as built. */
    css: head ? scopeSkinCss(head.source, liveSkinScope(skin)) : null,
    version: head?.id ?? null,
    published: published?.id ?? null,
    /** True while what the author sees is not what everyone else gets. */
    draft: source !== (published?.source ?? built),
    versions: rows.map(row => ({
      id: row.id,
      prompt: row.prompt,
      summary: row.summary,
      generated: row.generated,
      by: row.by,
      at: row.createdAt.toISOString(),
      published: row.id === published?.id,
    })),
  }
}

export type ForumSkinWorkshop = Awaited<ReturnType<typeof forumSkinWorkshop>>

/** The stylesheet being worked on: the newest version, or the skin as built. */
export async function forumSkinHeadSource(skin: string) {
  const head = await prisma.forumSkinVersion.findFirst({
    where: { skin },
    orderBy: { id: 'desc' },
    select: { source: true },
  })
  return head?.source ?? builtSkinSource(skin)
}

export async function forumSkinVersionSource(skin: string, id: number) {
  const row = await prisma.forumSkinVersion.findFirst({ where: { id, skin }, select: { source: true } })
  return row?.source ?? null
}

export async function addForumSkinVersion(args: {
  skin: string
  source: string
  prompt: string
  summary?: string
  generated?: boolean
  userId: string
  by: string
}) {
  return prisma.forumSkinVersion.create({
    data: {
      skin: args.skin,
      source: args.source,
      prompt: args.prompt.slice(0, 2000),
      summary: (args.summary || '').slice(0, 600),
      generated: Boolean(args.generated),
      userId: args.userId,
      by: args.by,
    },
    select: { id: true },
  })
}

/** Makes one version what everyone wearing the skin gets. False when it is not this skin's. */
export async function publishForumSkinVersion(skin: string, id: number) {
  const done = await prisma.forumSkinVersion.updateMany({ where: { id, skin }, data: { publishedAt: new Date() } })
  return done.count > 0
}

/** Takes down whatever was published: members are back on the skin as built. */
export async function unpublishForumSkin(skin: string) {
  await prisma.forumSkinVersion.updateMany({
    where: { skin, publishedAt: { not: null } },
    data: { publishedAt: null },
  })
}
