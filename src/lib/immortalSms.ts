/**
 * Texting IMMORTAL (`/api/immortal/sms`): the editor texts a link to
 * the site's Twilio number, and it is filed as a Wvrld post and put on
 * the next day's page. The parts here decide whether a message is
 * really Twilio's, whether it is from the editor's phone, and what it
 * asks to be filed. None of them touches the database or the network.
 */
import { createHmac, timingSafeEqual } from 'crypto'

/**
 * The signature Twilio puts on a request: the address it called, then
 * every field it sent, name and value run together in the order of the
 * names; signed with the account's auth token (HMAC-SHA1, base64).
 */
export function twilioSignature(token: string, url: string, fields: Record<string, string>) {
  const signed = Object.keys(fields).sort().reduce((text, name) => text + name + fields[name], url)
  return createHmac('sha1', token).update(Buffer.from(signed, 'utf-8')).digest('base64')
}

/** Whether a request carries the signature Twilio would have put on it, for any of the addresses it may have called. */
export function isTwilioSigned(token: string, urls: string[], fields: Record<string, string>, given: string | null) {
  if (!token || !given) return false
  const theirs = Buffer.from(given)
  return urls.some(url => {
    const ours = Buffer.from(twilioSignature(token, url, fields))
    return ours.length === theirs.length && timingSafeEqual(ours, theirs)
  })
}

const digits = (phone: string) => phone.replace(/[^\d+]/g, '')

/** Whether a text is from one of the phones allowed to file things (`+15551234567, +15557654321`). */
export function isSmsFrom(from: string, allowed: string) {
  const mine = digits(from)
  return mine.length > 6 && allowed.split(',').map(digits).filter(Boolean).includes(mine)
}

/**
 * What a text asks to be filed: its words as they are, and whether it
 * is nothing but links (a tweet, a film, a page), which is filed as
 * the thing it points to. Null for an empty text.
 */
export function smsNote(body: string): { text: string; links: boolean } | null {
  const text = body.trim()
  if (!text) return null
  const words = text.split(/\s+/)
  return { text, links: words.every(word => /^https?:\/\/\S+$/i.test(word)) }
}
