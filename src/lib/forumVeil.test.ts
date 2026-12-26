import { alienGlyphs, forumTopic, veilForumPost } from './forumVeil'

describe('forumTopic', () => {
  it('treats older untagged posts as discussions', () => {
    expect(forumTopic(null)).toBe('discussions')
    expect(forumTopic('projects')).toBe('projects')
    expect(forumTopic('nope')).toBe('discussions')
  })
})

describe('veilForumPost', () => {
  it('does not return the writing, the name, or the link', () => {
    const secret = 'the quiet password phrase'
    const veiled = veilForumPost({
      id: 42,
      comment: secret,
      userProfile: {
        id: 7,
        username: 'pieratt',
        slug: 'pieratt',
        title: 'Ben',
        avatarUrl: 'https://cdn.example/a.jpg',
      },
      url: { url: 'https://secret.example/page', title: secret, domain: 'secret.example' },
      lastReply: {
        id: 43,
        createdAt: '2026-10-01T00:00:00.000Z',
        userProfile: { id: 8, username: 'john', slug: 'john', title: null, avatarUrl: null },
      },
      parent: { id: 9, comment: 'parent secret phrase' },
    })
    const packed = JSON.stringify(veiled)
    expect(packed).not.toContain(secret)
    expect(packed).not.toContain('pieratt')
    expect(packed).not.toContain('john')
    expect(packed).not.toContain('secret.example')
    expect(packed).not.toContain('cdn.example')
    expect(packed).not.toContain('parent secret')
    expect(veiled.parent?.comment).toBe(alienGlyphs(9, 12, 28))
    expect(veiled.url).toBeNull()
    expect(veiled.userProfile?.slug).toBe('')
    expect(veiled.comment).toBe(alienGlyphs(42, 22, 64))
  })
})

describe('veilForumPost and pictures', () => {
  it('keeps a thread\'s pictures from a reader who is not signed in', () => {
    const veiled = veilForumPost({ id: 4, comment: 'x', images: ['https://a.example/1.jpg'] })
    expect(veiled.images).toEqual([])
  })
})
