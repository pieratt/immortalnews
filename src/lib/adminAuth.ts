import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function getOwnerOrAdminUser() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) return null

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { id: true, email: true, role: true },
  })

  if (!user || (user.role !== 'owner' && user.role !== 'admin')) return null
  return user
}

export async function requireOwnerOrAdminApi() {
  const user = await getOwnerOrAdminUser()
  if (!user) {
    return NextResponse.json({ error: 'Forbidden - owner/admin required' }, { status: 403 })
  }
  return null
}
