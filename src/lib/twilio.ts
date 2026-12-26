import { createHmac, timingSafeEqual } from 'crypto'
import { CANONICAL_SITE_HOST } from '@/lib/siteHosts'

export const TWILIO_WEBHOOK_PATH = '/api/twilio/sms'

export function twilioConfigured() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID
    && process.env.TWILIO_AUTH_TOKEN
    && process.env.TWILIO_PHONE_NUMBER,
  )
}

export function twilioSignature(authToken: string, url: string, params: Record<string, string>) {
  const keys = Object.keys(params).sort()
  let data = url
  for (const key of keys) data += key + params[key]
  return createHmac('sha1', authToken).update(data, 'utf8').digest('base64')
}

function signaturesMatch(expected: string, provided: string) {
  const a = Buffer.from(expected)
  const b = Buffer.from(provided)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

/**
 * URLs Twilio may have signed. Proxies rewrite the host, so a valid
 * signature against any of these is the same request. Forging one
 * still requires the auth token.
 */
export function twilioCandidateUrls(input: { host: string; proto: string; path: string }) {
  const host = input.host.split(',')[0].trim()
  const proto = (input.proto.split(',')[0].trim() || 'https').replace(/:$/, '')
  const path = input.path.startsWith('/') ? input.path : `/${input.path}`
  return [...new Set([
    `${proto}://${host}${path}`,
    `https://${host}${path}`,
    `https://${CANONICAL_SITE_HOST}${path}`,
    `https://www.${CANONICAL_SITE_HOST}${path}`,
  ])]
}

export function twilioSignatureOk(
  authToken: string,
  signature: string,
  urls: string[],
  params: Record<string, string>,
) {
  if (!authToken || !signature) return false
  return urls.some(url => signaturesMatch(twilioSignature(authToken, url, params), signature))
}

export function urlsForTwilioRequest(request: { url: string; headers: Headers }) {
  const parsed = new URL(request.url)
  const path = `${parsed.pathname}${parsed.search}`
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || parsed.host
  const proto = request.headers.get('x-forwarded-proto') || parsed.protocol.replace(':', '')
  return twilioCandidateUrls({ host, proto, path })
}

/** Empty `<Response/>` acknowledges the webhook without sending a reply. */
export function twiml(message?: string) {
  if (!message) return '<?xml version="1.0" encoding="UTF-8"?><Response></Response>'
  const safe = message
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${safe}</Message></Response>`
}

export async function sendTwilioSms(to: string, body: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID || ''
  const token = process.env.TWILIO_AUTH_TOKEN || ''
  const from = process.env.TWILIO_PHONE_NUMBER || ''
  if (!sid || !token || !from) throw new Error('twilio_unconfigured')

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ To: to, From: from, Body: body }),
    },
  )
  if (!response.ok) {
    const detail = await response.text()
    console.error('Twilio SMS failed', response.status, detail.slice(0, 400))
    throw new Error('sms_failed')
  }
}
