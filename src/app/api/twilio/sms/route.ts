import { after, NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { createQuoteFromNote } from '@/lib/createQuote'
import { CANONICAL_SITE_ORIGIN } from '@/lib/siteHosts'
import { wvrldQuotePath } from '@/lib/wvrldRoutes'
import { inboundSmsPlan } from '@/lib/inboundSms'
import { normalizePhone } from '@/lib/phone'
import { phoneCodeInText, phoneCodeMatches } from '@/lib/phoneCode'
import {
  sendTwilioSms,
  twilioConfigured,
  twilioSignatureOk,
  twiml,
  urlsForTwilioRequest,
} from '@/lib/twilio'

export const runtime = 'nodejs'
export const maxDuration = 60

type SmsUser = { id: string; profile: { id: number } }

/**
 * A text of the code shown in Settings, from the cell they entered,
 * confirms the number. The code never leaves over SMS, so linking
 * works before the Twilio number is allowed to send.
 */
async function claimPendingPhone(from: string, body: string): Promise<SmsUser | null> {
  const code = phoneCodeInText(body)
  if (!code) return null
  const waiting = await prisma.user.findMany({
    where: {
      phonePending: from,
      phoneCodeExpires: { gt: new Date() },
      phoneCodeHash: { not: null },
    },
    include: { profile: true },
  })
  const hit = waiting.find(
    user => user.profile && user.phoneCodeHash && phoneCodeMatches(user.id, code, user.phoneCodeHash),
  )
  if (!hit?.profile) return null
  try {
    await prisma.user.update({
      where: { id: hit.id },
      data: {
        phone: from,
        phonePending: null,
        phoneCodeHash: null,
        phoneCodeExpires: null,
      },
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return null
    throw error
  }
  return { id: hit.id, profile: { id: hit.profile.id } }
}

function queueFile(user: SmsUser, text: string, messageSid: string, from: string) {
  after(async () => {
    try {
      const result = await createQuoteFromNote(
        { id: user.id, profile: { id: user.profile.id } },
        { text, ...(messageSid ? { clientToken: messageSid } : {}) },
      )
      if (!result.ok) {
        await sendTwilioSms(from, "Couldn't file that.")
        return
      }
      const url = `${CANONICAL_SITE_ORIGIN}${wvrldQuotePath(result.id)}`
      await sendTwilioSms(from, `Filed. ${url}`)
    } catch (error) {
      console.error('Inbound SMS filing failed', error)
      try {
        await sendTwilioSms(from, "Couldn't file that.")
      } catch {
        // The webhook already returned 200.
      }
    }
  })
}

/**
 * Twilio inbound SMS.
 * Point the number's "A message comes in" webhook here:
 *   https://wvrld.com/api/twilio/sms  (HTTP POST)
 *
 * Unknown senders get silence, so a public number can't be used to
 * pump outbound texts. A linked number with no link in the body gets
 * a short reply. Filing runs after the 200 — unfurling can outlast
 * Twilio's 15s webhook limit — and the result is a second text.
 */
export async function POST(request: NextRequest) {
  if (!twilioConfigured()) {
    return new NextResponse('Twilio is not configured', { status: 503 })
  }

  const form = await request.formData()
  const params: Record<string, string> = {}
  for (const [key, value] of form.entries()) {
    if (typeof value === 'string') params[key] = value
  }

  const token = process.env.TWILIO_AUTH_TOKEN || ''
  const signature = request.headers.get('x-twilio-signature') || ''
  if (!twilioSignatureOk(token, signature, urlsForTwilioRequest(request), params)) {
    return new NextResponse(null, { status: 403 })
  }

  const from = normalizePhone(params.From || '')
  const to = normalizePhone(params.To || '')
  const ours = normalizePhone(process.env.TWILIO_PHONE_NUMBER || '')
  if (!from || (ours && to && to !== ours)) {
    return xml(twiml())
  }

  const body = params.Body || ''
  const found = await prisma.user.findUnique({
    where: { phone: from },
    include: { profile: true },
  })
  let user: SmsUser | null = found?.profile ? { id: found.id, profile: { id: found.profile.id } } : null
  let justLinked = false
  if (!user) {
    user = await claimPendingPhone(from, body)
    justLinked = Boolean(user)
  }
  if (!user) return xml(twiml())

  const plan = inboundSmsPlan(body)
  if (!plan.file) {
    return xml(twiml(
      justLinked
        ? 'Linked. Text a link and it will file on your account.'
        : plan.reply,
    ))
  }

  queueFile(user, plan.text, params.MessageSid || '', from)
  return xml(twiml(justLinked ? 'Linked. The link is filing now.' : undefined))
}

function xml(body: string) {
  return new NextResponse(body, {
    status: 200,
    headers: { 'Content-Type': 'text/xml; charset=utf-8' },
  })
}
