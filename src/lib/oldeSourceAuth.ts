import { NextResponse } from 'next/server'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'
import { prisma } from '@/lib/prisma'

export async function requireSourceMember() {
  const access = await requireSandCreator()
  if (!access.ok) return { error: sandAccessErrorResponse(access.code) }
  if (!access.user.profile) {
    return { error: NextResponse.json({ error: 'Profile required' }, { status: 400 }) }
  }
  return { user: access.user }
}

export async function findQuoteAuthor(slug: string) {
  return prisma.quoteAuthor.findUnique({
    where: { slug: slug.toLowerCase() },
    select: { id: true, slug: true, imageUrl: true, headerUrl: true, imageHistory: true },
  })
}
