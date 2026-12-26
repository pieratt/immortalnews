import type { NextRequest, NextResponse } from 'next/server'

export const FORUM_GATE_COOKIE = 'exploders_gate'
export const FORUM_GATE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

function splitPasswordList(value?: string) {
  return (value || '')
    .split(/[\n,]/)
    .map(password => password.trim())
    .filter(Boolean)
}

/**
 * Site password for exploders.club. EXPLODERS_PASSWORD(S) first, then the old
 * FFFFORUM_* names, then the shared WVRLD gate passwords.
 */
export function forumGatePasswords() {
  const dedicated = [
    ...splitPasswordList(process.env.EXPLODERS_PASSWORDS),
    ...splitPasswordList(process.env.EXPLODERS_PASSWORD),
  ]
  if (dedicated.length) return dedicated
  const legacy = [
    ...splitPasswordList(process.env.FFFFORUM_PASSWORDS),
    ...splitPasswordList(process.env.FFFFORUM_PASSWORD),
  ]
  if (legacy.length) return legacy
  return [
    ...splitPasswordList(process.env.WVRLD_POST_PASSWORDS),
    ...splitPasswordList(process.env.WVRLD_POST_PASSWORD),
    ...splitPasswordList(process.env.INTERVIEW_POST_PASSWORDS),
    ...splitPasswordList(process.env.INTERVIEW_POST_PASSWORD),
  ]
}

export function forumGateEnabled() {
  return forumGatePasswords().length > 0
}

export function isForumGatePassword(password: string) {
  return forumGatePasswords().includes(password.trim())
}

async function sha256Hex(value: string) {
  const data = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('')
}

export async function forumGateToken() {
  const password = forumGatePasswords()[0]
  if (!password) return ''
  return sha256Hex(`exploders-gate:${password}`)
}

export async function hasForumGate(request: NextRequest) {
  if (!forumGateEnabled()) return true
  const expected = await forumGateToken()
  if (!expected) return true
  return request.cookies.get(FORUM_GATE_COOKIE)?.value === expected
}

export function clearForumGateCookie(response: NextResponse) {
  response.cookies.set(FORUM_GATE_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
}
