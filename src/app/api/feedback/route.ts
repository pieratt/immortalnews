import { NextRequest, NextResponse } from 'next/server'
import { Resend } from 'resend'
import { getArtifactUser } from '@/lib/artifactAuth'
import { oldePrefixedHandle } from '@/lib/oldeTechShared'
import { PRODUCT_NAME, SAND_AUTH_EMAIL_FROM_DEFAULT } from '@/lib/siteHosts'

const FROM = process.env.SAND_AUTH_EMAIL_FROM || SAND_AUTH_EMAIL_FROM_DEFAULT
const TO = process.env.FEEDBACK_EMAIL || 'person1@example.com'
const MAX_NOTE = 4000

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** A signed-in member's note, mailed to the person who runs the site. */
export async function POST(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user?.email) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  }

  const body = await request.json().catch(() => ({}))
  const note = typeof body.note === 'string' ? body.note.trim() : ''
  if (!note) {
    return NextResponse.json({ error: 'Write a note first' }, { status: 400 })
  }
  if (note.length > MAX_NOTE) {
    return NextResponse.json({ error: 'That note is too long' }, { status: 400 })
  }

  const handle = user.profile?.slug || user.profile?.username || 'member'
  const who = oldePrefixedHandle(handle)
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    console.error('Feedback not sent: RESEND_API_KEY is missing')
    return NextResponse.json({ error: 'Mail is not configured' }, { status: 503 })
  }

  const resend = new Resend(apiKey)
  const result = await resend.emails.send({
    from: FROM,
    to: TO,
    replyTo: user.email,
    subject: `Feedback from ${who}`,
    text: `${note}\n\n— ${who}\n${user.email}`,
    html: `<p>${escapeHtml(note).replace(/\n/g, '<br>')}</p><p>— ${escapeHtml(who)}<br>${escapeHtml(user.email)}</p>`,
  })
  if (result.error) {
    console.error('Feedback email failed:', result.error)
    return NextResponse.json({ error: 'Could not send' }, { status: 502 })
  }

  return NextResponse.json({ ok: true, product: PRODUCT_NAME })
}
