/** @jest-environment node */

import {
  detectForumAllowlistKind,
  normalizeForumEmail,
  normalizeForumUsername,
} from './forumAllowlist'

describe('forum allowlist helpers', () => {
  it('normalizes emails and usernames', () => {
    expect(normalizeForumEmail(' person2@example.com ')).toBe('person2@example.com')
    expect(normalizeForumUsername('@Pieratt')).toBe('pieratt')
    expect(normalizeForumUsername('Cool Name!')).toBe('cool-name')
  })

  it('detects email vs username input', () => {
    expect(detectForumAllowlistKind('person2@example.com')).toBe('email')
    expect(detectForumAllowlistKind('pieratt')).toBe('username')
    expect(detectForumAllowlistKind('@cath')).toBe('username')
    expect(detectForumAllowlistKind('not-an-email@')).toBe(null)
    expect(detectForumAllowlistKind('')).toBe(null)
  })
})
