import { createHash, randomInt, timingSafeEqual } from 'crypto'

const CODE_SPAN = 1_000_000

export function newPhoneCode() {
  return randomInt(0, CODE_SPAN).toString().padStart(6, '0')
}

export function hashPhoneCode(userId: string, code: string) {
  return createHash('sha256').update(`${userId}:${code}`).digest('hex')
}

export function phoneCodeMatches(userId: string, code: string, hash: string) {
  const next = Buffer.from(hashPhoneCode(userId, code))
  const prev = Buffer.from(hash)
  if (next.length !== prev.length) return false
  return timingSafeEqual(next, prev)
}

/** A 6-digit code standing on its own, the way someone texts it to link a phone. */
export function phoneCodeInText(body: string) {
  const match = body.match(/(?:^|\s)(\d{6})(?=\s|$)/)
  return match ? match[1] : null
}
