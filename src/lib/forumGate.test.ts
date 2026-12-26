/** @jest-environment node */

import { forumGateEnabled, forumGatePasswords, isForumGatePassword } from './forumGate'

describe('forum site gate', () => {
  const previous = { ...process.env }

  afterEach(() => {
    process.env = { ...previous }
  })

  it('prefers EXPLODERS_PASSWORD over the shared WVRLD gate password', () => {
    process.env.EXPLODERS_PASSWORD = 'forum-only'
    process.env.WVRLD_POST_PASSWORD = 'wvrld-shared'
    expect(forumGatePasswords()).toEqual(['forum-only'])
    expect(isForumGatePassword('forum-only')).toBe(true)
    expect(isForumGatePassword('wvrld-shared')).toBe(false)
    expect(forumGateEnabled()).toBe(true)
  })

  it('still reads the old FFFFORUM_PASSWORD name until the env is renamed', () => {
    delete process.env.EXPLODERS_PASSWORD
    delete process.env.EXPLODERS_PASSWORDS
    process.env.FFFFORUM_PASSWORD = 'old-name'
    process.env.WVRLD_POST_PASSWORD = 'wvrld-shared'
    expect(forumGatePasswords()).toEqual(['old-name'])
  })

  it('falls back to the WVRLD posting password when no forum password is set', () => {
    delete process.env.EXPLODERS_PASSWORD
    delete process.env.EXPLODERS_PASSWORDS
    delete process.env.FFFFORUM_PASSWORD
    delete process.env.FFFFORUM_PASSWORDS
    process.env.WVRLD_POST_PASSWORD = 'wvrld-shared'
    expect(forumGatePasswords()).toEqual(['wvrld-shared'])
    expect(isForumGatePassword('wvrld-shared')).toBe(true)
  })
})
