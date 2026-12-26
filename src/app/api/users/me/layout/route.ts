import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import type { DesktopLayout } from '@/types/api'

export async function PATCH(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json() as { layout: DesktopLayout }
  if (!body.layout || typeof body.layout !== 'object') {
    return NextResponse.json({ error: 'Invalid layout' }, { status: 400 })
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    include: { profile: { select: { id: true } } },
  })

  if (!user?.profile) {
    return NextResponse.json({ error: 'No profile' }, { status: 404 })
  }

  await prisma.userProfile.update({
    where: { id: user.profile.id },
    data: { layout: body.layout as any },
  })

  return NextResponse.json({ ok: true })
}

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    include: { profile: { select: { id: true, layout: true } } },
  })

  if (!user?.profile) {
    return NextResponse.json({ error: 'No profile' }, { status: 404 })
  }

  return NextResponse.json({ layout: user.profile.layout || null })
}
