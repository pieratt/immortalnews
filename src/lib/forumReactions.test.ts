import { FORUM_REACTIONS, firstForumEmoji, forumEmoji, forumReactionNames, tallyForumReactions } from './forumReactions'

describe('forumEmoji', () => {
  it('takes any one emoji', () => {
    for (const emoji of ['💣', '💀', '👀', '🙏', '🔥', '👍🏽', '🇯🇵', '👨‍👩‍👧', '1️⃣', '🏳️‍🌈', '🫠']) {
      expect(forumEmoji(emoji)).toBe(emoji)
    }
  })

  it('keeps every one of the house row as it is written', () => {
    for (const emoji of FORUM_REACTIONS) expect(forumEmoji(emoji)).toBe(emoji)
  })

  it('stores a bare heart and a red heart as the same thing', () => {
    expect(forumEmoji('❤')).toBe('❤️')
    expect(forumEmoji('❤️')).toBe('❤️')
  })

  it('takes nothing that is not exactly one emoji', () => {
    for (const not of ['', ' ', 'a', 'ok', '7', '#', '💣💣', '💣 x', ':bomb:', '<b>', '🔥'.repeat(30), null, 5, undefined]) {
      expect(forumEmoji(not)).toBeNull()
    }
  })
})

describe('firstForumEmoji', () => {
  it('finds the emoji in what was typed', () => {
    expect(firstForumEmoji('🔥')).toBe('🔥')
    expect(firstForumEmoji('ok 👍🏽 then 💀')).toBe('👍🏽')
    expect(firstForumEmoji('words only')).toBeNull()
  })
})

describe('tallyForumReactions', () => {
  const names: Record<string, string> = { a: 'ann', b: 'bo', c: 'cy' }
  const rows = [
    { postId: 1, userId: 'a', emoji: '💣' },
    { postId: 1, userId: 'b', emoji: '❤️' },
    { postId: 1, userId: 'b', emoji: '💣' },
    { postId: 2, userId: 'c', emoji: '💀' },
    { postId: 1, userId: 'x', emoji: '💣' },
  ]

  it('counts each emoji on each post, in the order they first appeared, with who and whether it is yours', () => {
    expect(tallyForumReactions(rows, 'b', id => names[id])).toEqual({
      1: [
        { emoji: '💣', count: 3, mine: true, names: ['ann', 'bo'] },
        { emoji: '❤️', count: 1, mine: true, names: ['bo'] },
      ],
      2: [{ emoji: '💀', count: 1, mine: false, names: ['cy'] }],
    })
  })

  it('marks nothing as yours for a reader with no name', () => {
    expect(tallyForumReactions(rows, null, id => names[id])[1].every(item => !item.mine)).toBe(true)
  })
})

describe('forumReactionNames', () => {
  it('says who, and how many more', () => {
    expect(forumReactionNames({ emoji: '💣', count: 2, mine: false, names: ['ann', 'bo'] })).toBe('ann, bo')
    expect(forumReactionNames({ emoji: '💣', count: 3, mine: false, names: ['ann', 'bo'] })).toBe('ann, bo and 1 other')
    expect(forumReactionNames({ emoji: '💣', count: 4, mine: false, names: [] })).toBe('4')
  })
})
