import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

export async function GET(): Promise<NextResponse> {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
      include: { profile: true },
    })

    if (!user || !user.profile) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const posts = await prisma.post.findMany({
      where: {
        userProfileId: user.profile.id,
        urlId: { not: null },
      },
      include: {
        url: {
          include: {
            tags: {
              include: { tag: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    const seen = new Set<number>()
    const links = posts
      .filter(p => p.url && !seen.has(p.url.id) && (seen.add(p.url.id), true))
      .map(p => ({
        id: p.url!.id,
        url: p.url!.url,
        domain: p.url!.domain,
        title: p.url!.title,
        description: p.url!.description,
        image1: p.url!.image1,
        saves: p.url!.saves,
        createdAt: p.url!.createdAt.toISOString(),
        tags: p.url!.tags.map(ut => ({
          slug: ut.tag.slug,
          label: ut.tag.label,
          category: ut.tag.category,
        })),
      }))

    return NextResponse.json({ links })
  } catch (error) {
    console.error('Error fetching user links:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
