import type { NextRequest, NextResponse } from 'next/server'
import { hashValue } from '@/lib/interviews'

export const INTERVIEW_POST_GATE_COOKIE = 'wvrld_post_gate'

function splitPasswordList(value?: string) {
  return (value || '')
    .split(/[\n,]/)
    .map(password => password.trim())
    .filter(Boolean)
}

export function interviewPostPassword() {
  return interviewPostPasswords()[0] || ''
}

export function interviewPostPasswords() {
  return [
    ...splitPasswordList(process.env.WVRLD_POST_PASSWORDS),
    ...splitPasswordList(process.env.INTERVIEW_POST_PASSWORDS),
    ...splitPasswordList(process.env.WVRLD_POST_PASSWORD),
    ...splitPasswordList(process.env.INTERVIEW_POST_PASSWORD),
  ]
}

export function isInterviewPostPassword(password: string) {
  return interviewPostPasswords().includes(password.trim())
}

export function interviewPostGateEnabled() {
  return interviewPostPasswords().length > 0
}

export function interviewPostGateToken() {
  const password = interviewPostPassword()
  return password ? hashValue(`wvrld-post-gate:${password}`) : ''
}

export function hasInterviewPostGate(request: NextRequest) {
  if (!interviewPostGateEnabled()) return true
  return request.cookies.get(INTERVIEW_POST_GATE_COOKIE)?.value === interviewPostGateToken()
}

export function clearInterviewPostGateCookie(response: NextResponse) {
  response.cookies.set(INTERVIEW_POST_GATE_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
}
