import { createHash } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

type ApplicationBody = {
  built?: unknown
  building?: unknown
  contact?: unknown
}

const MIN_LONG_ANSWER_LENGTH = 10
const MAX_LONG_ANSWER_LENGTH = 5000
const MAX_CONTACT_LENGTH = 320

function cleanText(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function ipHashFor(request: NextRequest) {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  const realIp = request.headers.get('x-real-ip')?.trim()
  const ip = forwarded || realIp
  if (!ip) return null
  return createHash('sha256').update(ip).digest('hex')
}

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email.trim().toLowerCase() },
    select: { role: true },
  })

  if (!user || (user.role !== 'owner' && user.role !== 'admin')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const applications = await prisma.forumApplication.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return NextResponse.json({ applications })
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as ApplicationBody
  const built = cleanText(body.built)
  const building = cleanText(body.building)
  const contact = cleanText(body.contact)

  if (built.length < MIN_LONG_ANSWER_LENGTH) {
    return NextResponse.json({ error: 'Tell us a little more about what you have built.' }, { status: 400 })
  }
  if (building.length < MIN_LONG_ANSWER_LENGTH) {
    return NextResponse.json({ error: 'Tell us a little more about what you are building.' }, { status: 400 })
  }
  if (!contact) {
    return NextResponse.json({ error: 'Contact is required.' }, { status: 400 })
  }
  if (built.length > MAX_LONG_ANSWER_LENGTH || building.length > MAX_LONG_ANSWER_LENGTH) {
    return NextResponse.json({ error: 'Answers must be 5000 characters or fewer.' }, { status: 400 })
  }
  if (contact.length > MAX_CONTACT_LENGTH) {
    return NextResponse.json({ error: 'Contact must be 320 characters or fewer.' }, { status: 400 })
  }

  const application = await prisma.forumApplication.create({
    data: {
      built,
      building,
      contact,
      ipHash: ipHashFor(request),
      userAgent: request.headers.get('user-agent')?.slice(0, 500) || null,
    },
    select: {
      id: true,
      createdAt: true,
    },
  })

  return NextResponse.json({ success: true, application })
}
