import {
  FORUM_CHAT_GLANCE,
  FORUM_CHAT_MAX,
  forumChatGlance,
  forumChatQuote,
  forumChatParts,
  forumChatText,
  forumChatWait,
  lastForumChatId,
  mergeForumChat,
  refreshForumChat,
  type ForumChatLine,
} from './forumChat'

const line = (id: number, extra: Partial<ForumChatLine> = {}): ForumChatLine => ({
  id, text: `line ${id}`, at: '2026-12-14T00:00:00.000Z', username: 'a', slug: 'a', ...extra,
})

describe('forumChatText', () => {
  it('trims and keeps what was said', () => {
    expect(forumChatText('  hello there \n')).toBe('hello there')
  })
  it('refuses nothing at all', () => {
    expect(forumChatText('   \n ')).toBeNull()
    expect(forumChatText(undefined)).toBeNull()
    expect(forumChatText(42)).toBeNull()
  })
  it('squeezes runs of blank lines and drops control characters', () => {
    expect(forumChatText('a\r\n\r\n\r\n\r\nb\u0000\u0007')).toBe('a\n\nb')
  })
  it('cuts at the limit without splitting an emoji', () => {
    const long = '💣'.repeat(FORUM_CHAT_MAX + 20)
    const kept = forumChatText(long) || ''
    expect(Array.from(kept)).toHaveLength(FORUM_CHAT_MAX)
    expect(kept.endsWith('💣')).toBe(true)
  })
})

describe('mergeForumChat', () => {
  it('adds new lines once, oldest first', () => {
    const merged = mergeForumChat([line(1), line(2)], [line(2), line(4), line(3)])
    expect(merged.map(item => item.id)).toEqual([1, 2, 3, 4])
  })
  it('keeps unanswered lines at the end', () => {
    const merged = mergeForumChat([line(1), line(-1, { pending: true })], [line(2)])
    expect(merged.map(item => item.id)).toEqual([1, 2, -1])
  })
})

describe('refreshForumChat', () => {
  it('shows what the server sent and nothing it did not', () => {
    const have = [line(1), line(2), line(3), line(-1, { pending: true })]
    const got = [line(3, { text: 'changed', edited: true }), line(1)]
    const now = refreshForumChat(have, got)
    expect(now.map(item => item.id)).toEqual([1, 3, -1])
    expect(now[1]).toMatchObject({ text: 'changed', edited: true })
  })
  it('empties when the room has been emptied', () => {
    expect(refreshForumChat([line(1)], [])).toEqual([])
  })
})

describe('lastForumChatId', () => {
  it('ignores lines the server has not confirmed', () => {
    expect(lastForumChatId([line(3), line(7), line(-2, { pending: true })])).toBe(7)
    expect(lastForumChatId([])).toBe(0)
  })
})

describe('forumChatWait', () => {
  it('slows down but never stops', () => {
    expect(forumChatWait(0)).toBe(4000)
    expect(forumChatWait(5 * 60_000)).toBe(15000)
    expect(forumChatWait(11 * 60_000)).toBe(600_000)
  })
})

describe('forumChatParts', () => {
  it('finds a link and leaves the full stop outside it', () => {
    expect(forumChatParts('see https://example.com/a. ok')).toEqual([
      { text: 'see ' },
      { text: 'https://example.com/a', href: 'https://example.com/a' },
      { text: '. ok' },
    ])
  })
  it('leaves plain text alone', () => {
    expect(forumChatParts('just words')).toEqual([{ text: 'just words' }])
  })
})

describe('forumChatGlance', () => {
  it('fits a line on one row', () => {
    expect(forumChatGlance('one\ntwo  three')).toBe('one two three')
  })
  it('names a picture and shortens an address', () => {
    expect(forumChatGlance('look https://example.com/a.png')).toBe('look [image]')
    expect(forumChatGlance('https://www.example.com/page')).toBe('example.com/page')
  })
  it('cuts a long one without splitting an emoji', () => {
    const cut = forumChatGlance('💣'.repeat(300))
    expect(Array.from(cut)).toHaveLength(FORUM_CHAT_GLANCE)
    expect(cut.endsWith('💣…')).toBe(true)
  })
})

describe('forumChatQuote', () => {
  it('keeps words that are in the line, with spacing evened out', () => {
    expect(forumChatQuote('  the  red\nhouse ', 'I saw the red house today')).toBe('the red house')
  })
  it('drops words that are not in the line', () => {
    expect(forumChatQuote('blue house', 'I saw the red house today')).toBeNull()
  })
  it('treats the whole line, an empty highlight or no highlight as a plain reply', () => {
    expect(forumChatQuote('I saw the red house today', 'I saw the red house today')).toBeNull()
    expect(forumChatQuote('   ', 'anything')).toBeNull()
    expect(forumChatQuote(undefined, 'anything')).toBeNull()
  })
})
