import { readForumEntry } from './forumEntry'

describe('readForumEntry', () => {
  it('reads an email address', () => {
    expect(readForumEntry('  Ben@Example.com ')).toEqual({ kind: 'email', email: 'ben@example.com' })
  })

  it('reads an invite link in any of its shapes', () => {
    const invite = { kind: 'invite', code: 'k7m2pqx' }
    expect(readForumEntry('https://exploders.club/i/k7m2pqx')).toEqual(invite)
    expect(readForumEntry('exploders.club/i/K7M2PQX')).toEqual(invite)
    expect(readForumEntry('https://exploders.club/?invite=k7m2pqx')).toEqual(invite)
    expect(readForumEntry('http://localhost:3001/forum?invite=k7m2pqx')).toEqual(invite)
  })

  it('reads a bare word as a name that may also be an invite code', () => {
    expect(readForumEntry('k7m2pqx')).toEqual({ kind: 'word', name: 'k7m2pqx', code: 'k7m2pqx' })
    expect(readForumEntry(' @Ben_P ')).toEqual({ kind: 'word', name: 'ben_p', code: null })
    expect(readForumEntry('abc')).toEqual({ kind: 'word', name: 'abc', code: null })
  })

  it('turns away anything else', () => {
    expect(readForumEntry('')).toBeNull()
    expect(readForumEntry('hello there')).toBeNull()
    expect(readForumEntry('https://exploders.club/')).toBeNull()
    expect(readForumEntry('ben@')).toBeNull()
  })
})
