import { inviteGuideHref, inviteGuideRank, pickInviteGuide } from './forumInviteGuide'

const post = (id: number, comment: string, parentPostId: number | null = null, rootPostId: number | null = null) => ({
  id,
  comment,
  parentPostId,
  rootPostId,
})

describe('inviteGuideRank', () => {
  it('knows a post named for it', () => {
    expect(inviteGuideRank('Invitations & Anon\n\nEvery member has two.')).toBe(0)
    expect(inviteGuideRank('Invites and Anons\n\nHow it works.')).toBe(0)
    expect(inviteGuideRank('## Invitations + Anonymity')).toBe(0)
    expect(inviteGuideRank('**Invitations & Anon**\n\nRead on.')).toBe(0)
  })

  it('looks past the line that names a quoted post', () => {
    expect(inviteGuideRank('«12»\nInvitations & Anon\n\nMore.')).toBe(0)
  })

  it('ranks a heading inside a longer post below a title', () => {
    expect(inviteGuideRank('this is a great point.\n\nInvitations & Anon: here is the plan.')).toBe(1)
  })

  it('ranks a passing mention last', () => {
    expect(inviteGuideRank('Have you read Invitations & Anon yet?')).toBe(2)
  })

  it('ignores posts about something else', () => {
    expect(inviteGuideRank('An invitation arrived. Anon, we ride.')).toBeNull()
    expect(inviteGuideRank('')).toBeNull()
    expect(inviteGuideRank(null)).toBeNull()
  })
})

describe('pickInviteGuide', () => {
  it('finds a thread named for it', () => {
    const guide = pickInviteGuide([post(1, 'Rules\n\nBe kind.'), post(7, 'Invitations & Anon\n\nTwo each.')])
    expect(guide).toEqual({ threadId: 7, postId: 7 })
    expect(inviteGuideHref(guide!)).toBe('/forum/post/7')
  })

  it('finds a reply and links to it inside its thread', () => {
    const guide = pickInviteGuide([
      post(1, 'Been thinking about clubs\n\nA lot.'),
      post(4, 'Invitations & Anon\n\nTwo each.', 3, 1),
    ])
    expect(guide).toEqual({ threadId: 1, postId: 4 })
    expect(inviteGuideHref(guide!)).toBe('/forum/post/1#post-4')
  })

  it('uses the parent when a reply has no root', () => {
    expect(pickInviteGuide([post(4, 'Invitations & Anon', 1, null)])).toEqual({ threadId: 1, postId: 4 })
  })

  it('prefers the post named for it over one that mentions it', () => {
    const guide = pickInviteGuide([
      post(2, 'see Invitations & Anon for more', 1, 1),
      post(9, 'this resonates.\n\nInvitations & Anon\n\nThe plan.', 1, 1),
    ])
    expect(guide).toEqual({ threadId: 1, postId: 9 })
  })

  it('prefers a thread to a reply, then the older post', () => {
    expect(
      pickInviteGuide([post(5, 'Invitations & Anon', 1, 1), post(8, 'Invitations & Anon')]),
    ).toEqual({ threadId: 8, postId: 8 })
    expect(
      pickInviteGuide([post(8, 'Invitations & Anon'), post(6, 'Invitations & Anon')]),
    ).toEqual({ threadId: 6, postId: 6 })
  })

  it('finds nothing when nothing is named for it', () => {
    expect(pickInviteGuide([post(1, 'Rules\n\nBe kind.')])).toBeNull()
  })
})
