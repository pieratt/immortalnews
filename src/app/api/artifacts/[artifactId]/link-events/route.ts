import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'

export const dynamic = 'force-dynamic'

type LinkKind = 'like' | 'save' | 'click'

function normalizeUrl(raw: string) {
  const url = raw.trim()
  if (!/^https?:\/\//i.test(url) || url.length > 2000) return null
  try {
    // Validate; keep the pasted string (Surf PAGE urls are exact).
    new URL(url)
    return url
  } catch {
    return null
  }
}

function parseKind(value: unknown): LinkKind | null {
  return value === 'like' || value === 'save' || value === 'click' ? value : null
}

/**
 * GET — public counts for every link reacted to in this object.
 * POST — toggle like/save or record a unique click (signed-in creators).
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const { artifactId } = await params
  const artifact = await prisma.artifact.findFirst({
    where: {
      id: artifactId,
      visibility: { in: ['public', 'unlisted'] },
      publishedRevisionId: { not: null },
    },
    select: { id: true },
  })
  if (!artifact) {
    return NextResponse.json({ error: 'Thing not found' }, { status: 404 })
  }

  const rows = await prisma.artifactLinkReaction.groupBy({
    by: ['url', 'kind'],
    where: { artifactId },
    _count: { _all: true },
  })

  const byUrl = new Map<string, {
    url: string
    likes: number
    saves: number
    clicks: number
    likedByMe: boolean
    savedByMe: boolean
  }>()
  for (const row of rows) {
    const entry = byUrl.get(row.url) || {
      url: row.url,
      likes: 0,
      saves: 0,
      clicks: 0,
      likedByMe: false,
      savedByMe: false,
    }
    if (row.kind === 'like') entry.likes = row._count._all
    if (row.kind === 'save') entry.saves = row._count._all
    if (row.kind === 'click') entry.clicks = row._count._all
    byUrl.set(row.url, entry)
  }

  const user = await getArtifactUser()
  if (user) {
    const mine = await prisma.artifactLinkReaction.findMany({
      where: { artifactId, userId: user.id, kind: { in: ['like', 'save'] } },
      select: { url: true, kind: true },
    })
    for (const row of mine) {
      const entry = byUrl.get(row.url) || {
        url: row.url,
        likes: 0,
        saves: 0,
        clicks: 0,
        likedByMe: false,
        savedByMe: false,
      }
      if (row.kind === 'like') entry.likedByMe = true
      if (row.kind === 'save') entry.savedByMe = true
      byUrl.set(row.url, entry)
    }
  }

  const links = [...byUrl.values()].sort((a, b) => (
    b.likes - a.likes
    || b.saves - a.saves
    || b.clicks - a.clicks
    || a.url.localeCompare(b.url)
  ))
  return NextResponse.json({ links })
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)
  const user = access.user
  const { artifactId } = await params

  const artifact = await prisma.artifact.findFirst({
    where: {
      id: artifactId,
      visibility: { in: ['public', 'unlisted'] },
      publishedRevisionId: { not: null },
    },
    select: { id: true },
  })
  if (!artifact) {
    return NextResponse.json({ error: 'Thing not found' }, { status: 404 })
  }

  const body = await request.json().catch(() => ({}))
  const kind = parseKind(body.kind)
  const url = typeof body.url === 'string' ? normalizeUrl(body.url) : null
  if (!kind || !url) {
    return NextResponse.json({ error: 'Invalid link event' }, { status: 400 })
  }

  if (kind === 'like' || kind === 'save') {
    const on = body.on !== false
    if (on) {
      await prisma.artifactLinkReaction.upsert({
        where: {
          userId_artifactId_url_kind: {
            userId: user.id,
            artifactId,
            url,
            kind,
          },
        },
        update: {},
        create: { userId: user.id, artifactId, url, kind },
      })
    } else {
      await prisma.artifactLinkReaction.deleteMany({
        where: { userId: user.id, artifactId, url, kind },
      })
    }
  } else {
    // Unique clickers — first open counts once per signed-in reader.
    await prisma.artifactLinkReaction.upsert({
      where: {
        userId_artifactId_url_kind: {
          userId: user.id,
          artifactId,
          url,
          kind: 'click',
        },
      },
      update: {},
      create: { userId: user.id, artifactId, url, kind: 'click' },
    })
  }

  const [likes, saves, clicks, likedByMe, savedByMe] = await Promise.all([
    prisma.artifactLinkReaction.count({ where: { artifactId, url, kind: 'like' } }),
    prisma.artifactLinkReaction.count({ where: { artifactId, url, kind: 'save' } }),
    prisma.artifactLinkReaction.count({ where: { artifactId, url, kind: 'click' } }),
    prisma.artifactLinkReaction.count({
      where: { artifactId, url, kind: 'like', userId: user.id },
    }),
    prisma.artifactLinkReaction.count({
      where: { artifactId, url, kind: 'save', userId: user.id },
    }),
  ])

  return NextResponse.json({
    url,
    likes,
    saves,
    clicks,
    likedByMe: likedByMe > 0,
    savedByMe: savedByMe > 0,
  })
}
