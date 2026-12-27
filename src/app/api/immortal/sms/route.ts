import { NextResponse } from 'next/server'
import { isSiteAdmin } from '@/lib/artifactAuth'
import { createQuoteFromNote } from '@/lib/createQuote'
import { immortalPutOn } from '@/lib/immortal'
import { immortalDayOf, immortalDayShift } from '@/lib/immortalShared'
import { isSmsFrom, isTwilioSigned, smsNote } from '@/lib/immortalSms'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** An answer that tells Twilio to send nothing back: a reply would be a second, paid text. */
const quiet = (status = 200) => new NextResponse('<?xml version="1.0" encoding="UTF-8"?><Response/>', {
  status,
  headers: { 'Content-Type': 'text/xml; charset=utf-8' },
})

/** The addresses Twilio may have called this at: as the host names it, and as the request reads here. */
function addresses(request: Request) {
  const here = new URL(request.url)
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  const proto = (request.headers.get('x-forwarded-proto') ?? 'https').split(',')[0].trim()
  const named = host ? `${proto}://${host.split(',')[0].trim()}${here.pathname}${here.search}` : null
  return [...new Set([named, request.url].filter((url): url is string => Boolean(url)))]
}

/** The account things texted in are filed under: the site's admin. */
async function poster() {
  const users = await prisma.user.findMany({
    where: { OR: [{ role: { in: ['owner', 'admin'] } }, { profile: { slug: 'pieratt' } }] },
    include: { profile: true },
    orderBy: { createdAt: 'asc' },
  })
  const admin = users.find(user => user.profile && isSiteAdmin(user))
  return admin?.profile ? { id: admin.id, profile: { id: admin.profile.id } } : null
}

/**
 * POST /api/immortal/sms — where Twilio sends a text that arrives at
 * the site's number. A link texted from the editor's phone (a post on
 * X, a film on YouTube, a picture, a page) is filed as a Wvrld post
 * the usual way and put on the next day's page.
 *
 * It needs two things from the host, and does nothing without both:
 *
 *   TWILIO_AUTH_TOKEN   to know the request is really Twilio's
 *   IMMORTAL_SMS_FROM   the phone or phones allowed to file (`+15551234567`)
 *
 * Anyone else's text is dropped without a word. Twilio calling twice
 * with the same message files it once.
 */
export async function POST(request: Request) {
  const token = process.env.TWILIO_AUTH_TOKEN ?? ''
  const allowed = process.env.IMMORTAL_SMS_FROM ?? ''
  if (!token || !allowed) return NextResponse.json({ error: 'Texting is not set up.' }, { status: 503 })

  const fields = Object.fromEntries(new URLSearchParams(await request.text()))
  if (!isTwilioSigned(token, addresses(request), fields, request.headers.get('x-twilio-signature'))) {
    return NextResponse.json({ error: 'Not from Twilio.' }, { status: 403 })
  }
  if (!isSmsFrom(fields.From ?? '', allowed)) return quiet()
  const note = smsNote(fields.Body ?? '')
  if (!note) return quiet()

  const today = immortalDayOf(new Date())
  const day = immortalDayShift(today, 1)
  // A machine that is not the live one files nothing: it is often wired to the live database.
  if (process.env.NODE_ENV !== 'production') return NextResponse.json({ dry: true, day, ...note })

  try {
    const as = await poster()
    if (!as) throw new Error('no admin account to file under')
    const sid = (fields.MessageSid ?? '').replace(/[^a-zA-Z0-9]/g, '')
    const filed = await createQuoteFromNote(as, {
      text: note.text,
      ...(note.links ? { links: true } : {}),
      ...(sid ? { clientToken: `sms-${sid}`.slice(0, 64) } : {}),
    })
    if (!filed.ok) throw new Error(`not filed: ${filed.error}`)
    await immortalPutOn(day, filed.id, today)
  } catch (error) {
    // Answered as received all the same, or Twilio would send it again and again.
    console.error('IMMORTAL sms', error)
  }
  return quiet()
}
