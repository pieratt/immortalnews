/** @jest-environment node */

import {
  checkInviteUsername,
  INVITE_CODE_LENGTH,
  newInviteCode,
  normalizeInviteCode,
  normalizeInviteEmail,
} from './forumInvites'

describe('forum invite links', () => {
  it('draws short codes with no look-alike characters', () => {
    for (let i = 0; i < 200; i++) {
      const code = newInviteCode()
      expect(code).toHaveLength(INVITE_CODE_LENGTH)
      expect(code).toMatch(/^[a-hjkmnp-z2-9]+$/)
    }
  })

  it('cleans a code pasted with stray characters', () => {
    expect(normalizeInviteCode(' K7M2xqp/ ')).toBe('k7m2xqp')
    expect(normalizeInviteCode(undefined)).toBe('')
  })

  it('takes a plain username and refuses odd or reserved ones', () => {
    expect(checkInviteUsername('@Cath')).toEqual({ ok: true, username: 'cath' })
    expect(checkInviteUsername('a').ok).toBe(false)
    expect(checkInviteUsername('two words').ok).toBe(false)
    expect(checkInviteUsername('forum').ok).toBe(false)
    expect(checkInviteUsername('x'.repeat(25)).ok).toBe(false)
  })

  it('only accepts a whole email address', () => {
    expect(normalizeInviteEmail(' Ben@Example.COM ')).toBe('ben@example.com')
    expect(normalizeInviteEmail('ben@')).toBe('')
  })
})
