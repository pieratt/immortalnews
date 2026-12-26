import { NextRequest, NextResponse } from 'next/server'
import { canEditMakerAesthetic } from '@/lib/makerSettingsAuth'
import { prisma } from '@/lib/prisma'
import { normalizePhone } from '@/lib/phone'
import { hashPhoneCode, newPhoneCode } from '@/lib/phoneCode'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'
import { twilioConfigured } from '@/lib/twilio'

const CODE_TTL_MS = 10 * 60 * 1000
const RESEND_WAIT_MS = 45 * 1000

async function authorizedTarget(handle: string) {
  const access = await requireSandCreator()
  if (!access.ok) return { ok: false as const, response: sandAccessErrorResponse(access.code) }
  const viewer = access.user
  if (!viewer.profile) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: 'Profile required' }, { status: 400 }),
    }
  }

  const target = await prisma.userProfile.findFirst({
    where: {
      OR: [{ slug: handle.toLowerCase() }, { username: handle.toLowerCase() }],
    },
    select: { id: true, userId: true },
  })
  if (!target) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: 'Maker not found' }, { status: 404 }),
    }
  }
  if (!canEditMakerAesthetic({ viewer, targetProfile: target })) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
    }
  }
  return { ok: true as const, userId: target.userId }
}

function clearedCode() {
  return {
    phonePending: null,
    phoneCodeHash: null,
    phoneCodeExpires: null,
  }
}

/** POST { phone } saves a pending cell and returns the code to text from it. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params
  const gate = await authorizedTarget(handle)
  if (!gate.ok) return gate.response

  const body = await request.json().catch(() => ({}))
  return sendCode(gate.userId, body.phone)
}

async function sendCode(userId: string, rawPhone: unknown) {
  const phone = normalizePhone(typeof rawPhone === 'string' ? rawPhone : '')
  if (!phone) {
    return NextResponse.json({ error: 'Enter a mobile number' }, { status: 400 })
  }
  if (!twilioConfigured()) {
    return NextResponse.json(
      { error: 'Add the inbox number on the server, then try again.' },
      { status: 503 },
    )
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, phone: true, phoneCodeSentAt: true },
  })
  if (!user) return NextResponse.json({ error: 'Maker not found' }, { status: 404 })
  if (user.phone === phone) {
    return NextResponse.json({ ok: true, phone, linked: true })
  }

  const taken = await prisma.user.findFirst({
    where: { phone, NOT: { id: userId } },
    select: { id: true },
  })
  if (taken) {
    return NextResponse.json(
      { error: 'That number is already linked to another account.' },
      { status: 409 },
    )
  }

  if (user.phoneCodeSentAt && Date.now() - user.phoneCodeSentAt.getTime() < RESEND_WAIT_MS) {
    return NextResponse.json({ error: 'Wait a moment, then ask for a new code.' }, { status: 429 })
  }

  const code = newPhoneCode()
  await prisma.user.update({
    where: { id: userId },
    data: {
      phonePending: phone,
      phoneCodeHash: hashPhoneCode(userId, code),
      phoneCodeExpires: new Date(Date.now() + CODE_TTL_MS),
      phoneCodeSentAt: new Date(),
    },
  })

  return NextResponse.json({ ok: true, pending: true, phone, code })
}

/** Unlink the cell. Later texts from it stop filing here. */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params
  const gate = await authorizedTarget(handle)
  if (!gate.ok) return gate.response

  await prisma.user.update({
    where: { id: gate.userId },
    data: {
      phone: null,
      phoneCodeSentAt: null,
      ...clearedCode(),
    },
  })
  return NextResponse.json({ ok: true, phone: null })
}
