import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

interface ClickRequest {
  urlId: number
}

export async function POST(request: NextRequest): Promise<NextResponse<{ success: boolean } | { error: string }>> {
  try {
    const body: ClickRequest = await request.json()
    if (!body || typeof body.urlId !== 'number') {
      return NextResponse.json({ error: 'urlId required' }, { status: 400 })
    }

    // Check if URL exists
    const existing = await prisma.uRL.findUnique({ where: { id: body.urlId } })
    if (!existing) {
      return NextResponse.json({ error: 'URL not found' }, { status: 404 })
    }

    // Get current user session (if logged in)
    const session = await getServerSession(authOptions)
    
    if (session?.user?.email) {
      // User is logged in - check if they've already clicked this URL
      const user = await prisma.user.findUnique({
        where: { email: session.user.email }
      })
      
      if (user) {
        // Check if user has already clicked this URL
        const existingClick = await prisma.click.findUnique({
          where: {
            userId_urlId: {
              userId: user.id,
              urlId: body.urlId
            }
          }
        })
        
        if (!existingClick) {
          // First click from this user - create Click record and increment count
          await prisma.$transaction([
            prisma.click.create({
              data: {
                userId: user.id,
                urlId: body.urlId
              }
            }),
            prisma.uRL.update({
              where: { id: body.urlId },
              data: { clicks: { increment: 1 } }
            })
          ])
        }
        // If user already clicked, do nothing (don't increment again)
      }
    } else {
      // Anonymous user - allow click but don't enforce limit
      // We'll increment the count for anonymous users
      await prisma.uRL.update({
        where: { id: body.urlId },
        data: { clicks: { increment: 1 } }
      })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Click API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}


