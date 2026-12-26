import { NextRequest, NextResponse } from 'next/server'
import { canEditMakerAesthetic } from '@/lib/makerSettingsAuth'
import { updateMagazineUser } from '@/lib/magazinePosts'
import { prisma } from '@/lib/prisma'
import { requireProfileEditor, sandAccessErrorResponse } from '@/lib/sandAccess'
import { sandDisplayTitle, sandDisplayUsername } from '@/lib/siteProfile'
import { sanitizeOldeHex } from '@/app/wvrld/oldeHighlight'

const MAX_BIO = 480
const MAX_LOCATION = 120
const MAX_WEBSITE = 240
const MAX_TITLE = 80

function cleanText(value: unknown, max: number) {
  if (typeof value !== 'string') return undefined
  const next = value.replace(/\s+/g, ' ').trim()
  return next.slice(0, max)
}

function cleanWebsite(value: unknown) {
  const next = cleanText(value, MAX_WEBSITE)
  if (next === undefined) return undefined
  if (!next) return ''
  if (/^https?:\/\//i.test(next)) return next
  if (/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(next)) return `https://${next}`
  return next
}

async function findTargetProfile(handle: string) {
  return prisma.userProfile.findFirst({
    where: {
      OR: [
        { slug: handle.toLowerCase() },
        { username: handle.toLowerCase() },
      ],
    },
    select: {
      id: true,
      userId: true,
      username: true,
      slug: true,
      title: true,
      description: true,
      website: true,
      location: true,
      user: { select: { email: true } },
    },
  })
}

/** PATCH bio / location / website / display title for a Sand profile. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params
  const access = await requireProfileEditor()
  if (!access.ok) return sandAccessErrorResponse(access.code)
  const viewer = access.user
  if (!viewer.profile) {
    return NextResponse.json({ error: 'Profile required' }, { status: 400 })
  }

  const target = await findTargetProfile(handle)
  if (!target) {
    return NextResponse.json({ error: 'Maker not found' }, { status: 404 })
  }
  if (!canEditMakerAesthetic({ viewer, targetProfile: target })) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await request.json().catch(() => ({}))
  const data: {
    title?: string | null
    description?: string | null
    website?: string | null
    location?: string | null
    highlightBg?: string | null
    highlightInk?: string | null
  } = {}

  if ('title' in body) {
    const title = cleanText(body.title, MAX_TITLE)
    if (title !== undefined) data.title = title || null
  }
  if ('description' in body) {
    const description = cleanText(body.description, MAX_BIO)
    if (description !== undefined) data.description = description || null
  }
  if ('location' in body) {
    const location = cleanText(body.location, MAX_LOCATION)
    if (location !== undefined) data.location = location || null
  }
  if ('website' in body) {
    const website = cleanWebsite(body.website)
    if (website !== undefined) data.website = website || null
  }
  if ('highlightBg' in body) {
    data.highlightBg = typeof body.highlightBg === 'string' ? sanitizeOldeHex(body.highlightBg) || null : null
  }
  if ('highlightInk' in body) {
    data.highlightInk = typeof body.highlightInk === 'string' ? sanitizeOldeHex(body.highlightInk) || null : null
  }

  let accountEmail = target.user.email || ''
  if ('email' in body || 'username' in body) {
    try {
      const identity = await updateMagazineUser(
        target.userId,
        'email' in body ? body.email : target.user.email,
        'username' in body ? body.username : target.slug || target.username,
      )
      accountEmail = identity.user.email || accountEmail
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Could not update login' },
        { status: 400 },
      )
    }
  }

  if (!Object.keys(data).length && !('email' in body) && !('username' in body)) {
    return NextResponse.json({ error: 'Nothing to update' }, { status: 400 })
  }

  const updated = Object.keys(data).length
    ? await prisma.userProfile.update({
        where: { id: target.id },
        data,
        select: {
          username: true,
          slug: true,
          title: true,
          description: true,
          website: true,
          location: true,
          highlightBg: true,
          highlightInk: true,
        },
      })
    : await prisma.userProfile.findUniqueOrThrow({
        where: { id: target.id },
        select: {
          username: true,
          slug: true,
          title: true,
          description: true,
          website: true,
          location: true,
          highlightBg: true,
          highlightInk: true,
        },
      })

  return NextResponse.json({
    handle: updated.slug || updated.username,
    username: sandDisplayUsername(updated.username, updated.slug),
    title: sandDisplayTitle(updated.title, updated.username, updated.slug),
    email: accountEmail,
    description: updated.description,
    website: updated.website,
    location: updated.location,
    highlightBg: updated.highlightBg,
    highlightInk: updated.highlightInk,
  })
}
