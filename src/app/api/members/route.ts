import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const role = searchParams.get('role') || 'editor'

    const users = await prisma.user.findMany({
      where: { role: role === 'editor' ? { in: ['editor', 'admin', 'owner'] } : 'member' },
      include: {
        profile: {
          select: {
            id: true,
            username: true,
            slug: true,
            title: true,
            avatarUrl: true,
            color1: true,
            color2: true,
            lastActiveAt: true,
          }
        },
        urls: { select: { id: true } }
      },
      orderBy: { createdAt: 'asc' }
    })

    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000)

    const members = users
      .filter(u => u.profile)
      .map(u => ({
        id: u.id,
        profileId: u.profile!.id,
        username: u.profile!.username,
        slug: u.profile!.slug,
        title: u.profile!.title,
        avatarUrl: u.profile!.avatarUrl,
        color1: u.profile!.color1,
        color2: u.profile!.color2,
        linkCount: u.urls.length,
        isOnline: u.profile!.lastActiveAt ? u.profile!.lastActiveAt > fiveMinAgo : false,
        role: u.role,
      }))

    return NextResponse.json(members)
  } catch (error) {
    console.error('Members API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
