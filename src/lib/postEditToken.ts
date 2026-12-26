import { createHmac, timingSafeEqual } from 'crypto'

type PostEditPayload = {
  postId: number
  email: string
  exp: number
}

const ONE_WEEK_SECONDS = 60 * 60 * 24 * 7

function secret() {
  return (
    process.env.POST_EDIT_TOKEN_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    process.env.WVRLD_POST_PASSWORD ||
    process.env.INTERVIEW_POST_PASSWORD ||
    ''
  ).trim()
}

function base64url(value: string) {
  return Buffer.from(value, 'utf8').toString('base64url')
}

function signPayload(encodedPayload: string) {
  const key = secret()
  if (!key) throw new Error('Missing edit token secret.')
  return createHmac('sha256', key).update(encodedPayload).digest('base64url')
}

function safeEqual(a: string, b: string) {
  const aBuffer = Buffer.from(a)
  const bBuffer = Buffer.from(b)
  return aBuffer.length === bBuffer.length && timingSafeEqual(aBuffer, bBuffer)
}

export function createPostEditToken(postId: number, email: string) {
  const payload: PostEditPayload = {
    postId,
    email: email.trim().toLowerCase(),
    exp: Math.floor(Date.now() / 1000) + ONE_WEEK_SECONDS,
  }
  const encodedPayload = base64url(JSON.stringify(payload))
  return `${encodedPayload}.${signPayload(encodedPayload)}`
}

export function verifyPostEditToken(token: string, postId: number) {
  if (!token) return null

  const [encodedPayload, signature] = token.split('.')
  if (!encodedPayload || !signature) return null

  let payload: PostEditPayload
  try {
    if (!safeEqual(signature, signPayload(encodedPayload))) return null
    payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as PostEditPayload
  } catch {
    return null
  }

  if (payload.postId !== postId) return null
  if (!payload.email || payload.exp < Math.floor(Date.now() / 1000)) return null
  return payload
}
