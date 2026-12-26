import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { cloudinaryUploadBytes } from '@/lib/cloudinaryUpload'
import { ensureMemberProfile } from '@/lib/memberProfiles'
import { oldeBannerHistory } from '@/lib/oldeTechShared'
import { prisma } from '@/lib/prisma'

const BANNER_FOLDER = 'wvrld/forum-banners'
const MAX_BYTES = 8 * 1024 * 1024

export type ForumBannerSlide = {
  id: string
  url: string
  focusY: number
  username: string | null
}

function clampFocusY(value: unknown, fallback = 50) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(100, Math.max(0, value))
    : fallback
}

async function siteSlides(includeNames: boolean): Promise<ForumBannerSlide[]> {
  const rows = await prisma.forumBanner.findMany({
    orderBy: { createdAt: 'desc' },
    include: { userProfile: { select: { username: true } } },
  })
  return rows.map(row => ({
    id: String(row.id),
    url: row.url,
    focusY: clampFocusY(row.focusY),
    username: includeNames ? row.userProfile.username : null,
  }))
}

export async function GET(request: NextRequest) {
  const profile = request.nextUrl.searchParams.get('profile')
  if (profile) {
    const person = await prisma.userProfile.findFirst({
      where: {
        OR: [{ slug: profile }, { username: profile }],
      },
      select: { headerUrl: true, imageHistory: true },
    })
    const banners = oldeBannerHistory(person).map(url => ({
      id: url,
      url,
      focusY: 50,
      username: null,
    }))
    return NextResponse.json({ banners })
  }

  const session = await getServerSession(authOptions)
  const banners = await siteSlides(Boolean(session?.user?.email))
  return NextResponse.json({ banners })
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email.trim().toLowerCase() },
    include: { profile: true },
  })
  if (!user) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  }
  const member = await ensureMemberProfile(user)

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File) || !file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'Choose an image file' }, { status: 400 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Image must be under 8 MB' }, { status: 400 })
  }

  try {
    const bytes = Buffer.from(await file.arrayBuffer())
    const hash = crypto.createHash('sha256').update(bytes).digest('hex')
    const uploaded = await cloudinaryUploadBytes(bytes, file.type, hash, BANNER_FOLDER)
    await prisma.forumBanner.create({
      data: { url: uploaded.secureUrl, userProfileId: member.id, focusY: 50 },
    })
    const banners = await siteSlides(true)
    return NextResponse.json({ banners })
  } catch (error) {
    console.error('Forum banner upload failed', error)
    return NextResponse.json({ error: 'Upload failed' }, { status: 502 })
  }
}

/** PATCH { id, focusY } — any signed-in member can reframe a site banner. */
export async function PATCH(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  }

  const body = (await request.json().catch(() => ({}))) as {
    id?: unknown
    focusY?: unknown
  }
  const id = typeof body.id === 'string' || typeof body.id === 'number'
    ? Number(body.id)
    : NaN
  if (!Number.isInteger(id) || id < 1) {
    return NextResponse.json({ error: 'Missing banner' }, { status: 400 })
  }
  if (typeof body.focusY !== 'number' || !Number.isFinite(body.focusY)) {
    return NextResponse.json({ error: 'Missing focus' }, { status: 400 })
  }

  const focusY = clampFocusY(body.focusY)
  try {
    const updated = await prisma.forumBanner.update({
      where: { id },
      data: { focusY },
    })
    return NextResponse.json({
      id: String(updated.id),
      url: updated.url,
      focusY: clampFocusY(updated.focusY),
    })
  } catch (error) {
    // P2025 = no such row. Anything else is a real failure and must not
    // masquerade as a missing banner.
    if ((error as { code?: string } | null)?.code === 'P2025') {
      return NextResponse.json({ error: 'Banner not found' }, { status: 404 })
    }
    console.error('Forum banner reframe failed', error)
    return NextResponse.json({ error: 'Save failed' }, { status: 500 })
  }
}
