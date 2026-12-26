/** @jest-environment node */

jest.mock('@/lib/prisma', () => ({ prisma: {} }))

import { tallyForumViews, unseenForumNotes, type ForumNote } from './forumPulse'
import { forumAgo, forumUnread, forumLastSeen, forumSite } from './forumRows'

describe('forum views and unread marks', () => {
  const at = (iso: string) => new Date(iso)

  it('adds up every member\'s visits and keeps only this member\'s last one', () => {
    const out = tallyForumViews([
      { targetPostId: 7, actorUserId: 'me', _count: { _all: 2 }, _max: { createdAt: at('2026-12-10T10:00:00Z') } },
      { targetPostId: 7, actorUserId: 'you', _count: { _all: 3 }, _max: { createdAt: at('2026-12-11T10:00:00Z') } },
      { targetPostId: 9, actorUserId: 'you', _count: { _all: 1 }, _max: { createdAt: at('2026-12-11T11:00:00Z') } },
      { targetPostId: null, actorUserId: 'me', _count: { _all: 5 }, _max: { createdAt: null } },
    ], 'me')
    expect(out.views).toEqual({ 7: 5, 9: 1 })
    expect(out.seen).toEqual({ 7: '2026-12-10T10:00:00.000Z' })
  })

  it('marks a thread unread when it has moved since the last visit', () => {
    const row = { id: 7, lastAt: '2026-12-11T10:00:00Z', lastAuthor: { username: 'you', slug: 'you' } }
    const me = { username: 'me', slug: 'me' }
    expect(forumUnread(row, {}, me)).toBe(true)
    expect(forumUnread(row, { 7: '2026-12-11T09:00:00Z' }, me)).toBe(true)
    expect(forumUnread(row, { 7: '2026-12-11T10:00:05Z' }, me)).toBe(false)
  })

  it('leaves alone a never-opened thread that went quiet before read marks began', () => {
    const row = { id: 7, lastAt: '2026-12-01T10:00:00Z', lastAuthor: { username: 'you', slug: 'you' } }
    expect(forumUnread(row, {}, { username: 'me', slug: 'me' })).toBe(false)
    expect(forumUnread(row, { 7: '2026-11-30T10:00:00Z' }, { username: 'me', slug: 'me' })).toBe(true)
  })

  it('never marks a thread unread when the latest word in it is your own', () => {
    const row = { id: 7, lastAt: '2026-12-11T10:00:00Z', lastAuthor: { username: 'me', slug: 'me' } }
    expect(forumUnread(row, {}, { username: 'me', slug: 'me' })).toBe(false)
  })

  it('keeps a heart or reply as news until its thread is opened again', () => {
    const note = (kind: ForumNote['kind'], threadId: number, at: string): ForumNote =>
      ({ kind, username: 'you', slug: 'you', threadId, postId: threadId * 10, at })
    const notes = [
      note('reply', 1, '2026-12-11T10:00:00Z'),
      note('like', 1, '2026-12-11T12:00:00Z'),
      note('like', 2, '2026-12-11T11:00:00Z'),
    ]
    const out = unseenForumNotes(notes, { 1: '2026-12-11T11:00:00Z' })
    expect(out.map(n => `${n.kind}:${n.threadId}`)).toEqual(['like:1', 'like:2'])
    expect(unseenForumNotes(notes, { 1: '2026-12-11T13:00:00Z', 2: '2026-12-11T13:00:00Z' })).toEqual([])
  })

  it('says whether a member is online, or how long since they were', () => {
    const now = new Date('2026-12-11T12:00:00Z')
    expect(forumLastSeen('2026-12-11T11:58:00Z', now)).toBe('online')
    expect(forumLastSeen('2026-12-11T09:00:00Z', now)).toBe('3h ago')
    expect(forumLastSeen(null, now)).toBe('—')
  })

  it('turns a website typed on a profile into a safe link and a short name', () => {
    expect(forumSite('pieratt.com')).toEqual({ href: 'https://pieratt.com', label: 'pieratt.com' })
    expect(forumSite(' https://www.example.org/work/ ')).toEqual({ href: 'https://www.example.org/work/', label: 'example.org/work' })
    expect(forumSite('javascript:alert(1)')?.href).toBe('https://javascript:alert(1)')
    expect(forumSite('not a site')).toBeNull()
    expect(forumSite(null)).toBeNull()
  })

  it('says how long ago in a word', () => {
    const now = new Date('2026-12-11T12:00:00Z')
    expect(forumAgo('2026-12-11T11:58:00Z', now)).toBe('now')
    expect(forumAgo('2026-12-11T11:40:00Z', now)).toBe('20m')
    expect(forumAgo('2026-12-11T07:00:00Z', now)).toBe('5h')
    expect(forumAgo('2026-12-08T12:00:00Z', now)).toBe('3d')
    expect(forumAgo('2026-10-01T12:00:00Z', now)).toBe('10w')
  })
})
