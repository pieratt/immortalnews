import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getArtifactAdminActor } from '@/lib/artifactAuth'
import {
  cleanWaitlistText,
  normalizeWaitlistEmail,
  normalizeWaitlistName,
  normalizeWaitlistWebsite,
  normalizeWaitlistXHandle,
} from '@/lib/waitlist'

type WaitlistBody = {
  name?: unknown
  email?: unknown
  xHandle?: unknown
  website?: unknown
  company?: unknown
}

export async function GET() {
  const admin = await getArtifactAdminActor()
  if (!admin) {
    return NextResponse.json({ error: 'Admin only' }, { status: 403 })
  }

  const entries = await prisma.waitlistEntry.findMany({
    orderBy: { createdAt: 'desc' },
  })

  return NextResponse.json(entries)
}

export async function POST(req: NextRequest) {
  const body = ((await req.json().catch(() => ({}))) || {}) as WaitlistBody

  // Honeypot: bots fill hidden fields. Pretend success.
  if (cleanWaitlistText(body.company)) {
    return NextResponse.json({ ok: true })
  }

  const name = normalizeWaitlistName(body.name)
  const email = normalizeWaitlistEmail(body.email)
  if (!name) {
    return NextResponse.json({ error: 'Name required' }, { status: 400 })
  }
  if (!email) {
    return NextResponse.json({ error: 'Email required' }, { status: 400 })
  }

  const xRaw = cleanWaitlistText(body.xHandle)
  const siteRaw = cleanWaitlistText(body.website)
  const xHandle = xRaw ? normalizeWaitlistXHandle(xRaw) : null
  const website = siteRaw ? normalizeWaitlistWebsite(siteRaw) : null
  if (xRaw && !xHandle) {
    return NextResponse.json({ error: 'Enter a valid X account' }, { status: 400 })
  }
  if (siteRaw && !website) {
    return NextResponse.json({ error: 'Enter a valid site' }, { status: 400 })
  }

  const existing = await prisma.waitlistEntry.findUnique({
    where: { email },
  })
  if (existing) {
    await prisma.waitlistEntry.update({
      where: { email },
      data: { name, xHandle, website },
    })
    return NextResponse.json({ ok: true })
  }

  await prisma.waitlistEntry.create({
    data: { name, email, xHandle, website },
  })

  return NextResponse.json({ ok: true })
}

export async function PATCH(req: NextRequest) {
  const admin = await getArtifactAdminActor()
  if (!admin) {
    return NextResponse.json({ error: 'Admin only' }, { status: 403 })
  }

  const body = await req.json().catch(() => ({}))
  const id = Number(body?.id)
  const status = typeof body?.status === 'string' ? body.status.trim() : ''
  if (!Number.isFinite(id) || !status) {
    return NextResponse.json({ error: 'id and status required' }, { status: 400 })
  }
  if (!['waiting', 'invited', 'joined'].includes(status)) {
    return NextResponse.json({ error: 'Unknown status' }, { status: 400 })
  }

  const updated = await prisma.waitlistEntry.update({
    where: { id },
    data: { status },
  })

  return NextResponse.json(updated)
}
