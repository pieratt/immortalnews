import {
  activityRows,
  discussionCopy,
  discussionRows,
  forumTime,
  forumTitleLine,
  hideForumSpoilers,
  splitForumTitle,
  type BoardPost,
} from './forumRows'

function post(partial: Partial<BoardPost> & Pick<BoardPost, 'id'>): BoardPost {
  return {
    comment: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    parentPostId: null,
    rootPostId: null,
    replyCount: 0,
    userProfile: {
      username: 'ada',
      slug: 'ada',
      avatarUrl: null,
      title: null,
    },
    url: null,
    ...partial,
  }
}

describe('discussionCopy', () => {
  it('keeps a typed title to one tidy line', () => {
    expect(forumTitleLine('  Hello   there \n')).toBe('Hello there')
    expect(forumTitleLine('x'.repeat(200))).toHaveLength(140)
  })

  it('takes a thread apart into its title and its post, and puts it back the same', () => {
    const stored = 'Hello there\n\nFirst paragraph.\n\nSecond.'
    const parts = splitForumTitle(stored, 'Hello there')
    expect(parts).toEqual({ title: 'Hello there', body: 'First paragraph.\n\nSecond.' })
    expect([parts.title, parts.body].join('\n\n')).toBe(stored)
    expect(discussionCopy({ comment: stored, url: null }).title).toBe('Hello there')
  })

  it('lifts no title from a thread that is named after its link', () => {
    expect(splitForumTitle('https://example.com', 'Example Domain')).toEqual({ title: '', body: 'https://example.com' })
  })

  it('uses the first line as the title and the rest as the excerpt', () => {
    expect(discussionCopy({
      comment: 'Field notes\nA longer thought about the walk.',
      url: null,
    })).toEqual({
      title: 'Field notes',
      excerpt: 'A longer thought about the walk.',
    })
  })

  it('drops a quote marker before the title', () => {
    expect(discussionCopy({
      comment: '«12»\nFollowing up on the walk.',
      url: null,
    }).title).toBe('Following up on the walk.')
  })

  it('does not use an image token as the title', () => {
    expect(discussionCopy({
      comment: '![image]()\nThe actual title\nMore.',
      url: null,
    })).toEqual({
      title: 'The actual title',
      excerpt: 'More.',
    })
  })

  it('falls back to the link title when the comment is empty', () => {
    expect(discussionCopy({
      comment: '  ',
      url: { url: 'https://example.com', title: 'Example', description: 'A page', domain: 'example.com' },
    })).toEqual({
      title: 'Example',
      excerpt: 'A page',
    })
  })
})

describe('spoilers outside the post', () => {
  it('keeps hidden words and pictures hidden in a row, and reads past bars in a sentence', () => {
    expect(hideForumSpoilers('He is ||the butler|| really')).toBe('He is [spoiler] really')
    expect(hideForumSpoilers('a || b')).toBe('a || b')
    const copy = discussionCopy({
      comment: 'The finale\n\nI think ||he\ndies|| at the end\n\n||![image](https://a.test/1.png)||',
      url: null,
    })
    expect(copy.title).toBe('The finale')
    expect(copy.excerpt).toBe('I think [spoiler] at the end [spoiler]')
  })

  it('covers a spoiler in a title, and still lifts that title out for editing as it was typed', () => {
    const comment = 'The ending ||he dies||\n\nThoughts?'
    const { title } = discussionCopy({ comment, url: null })
    expect(title).toBe('The ending [spoiler]')
    expect(splitForumTitle(comment, title)).toEqual({ title: 'The ending ||he dies||', body: 'Thoughts?' })
  })
})

describe('discussionRows', () => {
  it('keeps root discussions and uses the latest reply', () => {
    const rows = discussionRows([
      post({
        id: 2,
        parentPostId: 1,
        rootPostId: 1,
        comment: 'a reply',
        updatedAt: '2026-10-03T00:00:00.000Z',
      }),
      post({
        id: 1,
        comment: 'Started here',
        replyCount: 4,
        updatedAt: '2026-10-04T00:00:00.000Z',
        lastReply: {
          id: 9,
          createdAt: '2026-10-04T00:00:00.000Z',
          userProfile: { username: 'bea', slug: 'bea', avatarUrl: null, title: null },
        },
      }),
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id: 1,
      title: 'Started here',
      replies: 4,
      lastAuthor: { username: 'bea' },
      participants: [{ username: 'ada' }],
      participantCount: 1,
    })
  })

  it('keeps recent participants when provided', () => {
    const rows = discussionRows([
      post({
        id: 1,
        comment: 'Started here',
        participants: [
          { username: 'bea', slug: 'bea', avatarUrl: null, title: null },
          { username: 'ada', slug: 'ada', avatarUrl: null, title: null },
        ],
        participantCount: 2,
      }),
    ])
    expect(rows[0].participants.map(person => person.username)).toEqual(['bea', 'ada'])
    expect(rows[0].participantCount).toBe(2)
  })
})

describe('activityRows', () => {
  it('points a reply at its thread', () => {
    const rows = activityRows([
      post({ id: 8, parentPostId: 3, rootPostId: 3, comment: 'following up' }),
    ])
    expect(rows[0].hrefId).toBe(3)
    expect(rows[0].title).toBe('following up')
    expect(rows[0].parent).toBeNull()
  })

  it('keeps a breadcrumb to the parent post', () => {
    const rows = activityRows([
      post({
        id: 8,
        parentPostId: 3,
        rootPostId: 3,
        comment: 'following up',
        parent: { id: 3, comment: 'The original thread' },
      }),
    ])
    expect(rows[0].parent).toEqual({ id: 3, title: 'The original thread' })
  })
})

describe('forumTime', () => {
  it('says how long ago a recent comment was', () => {
    const now = new Date('2026-10-28T12:00:00.000Z')
    expect(forumTime('2026-10-28T09:00:00.000Z', now)).toBe('3 hours ago')
  })
})

describe('forum pictures for the front page', () => {
  const { forumPostImages, forumThreadImages, forumThumb } = jest.requireActual('./forumRows') as typeof import('./forumRows')

  it('finds the pictures in a post, in the order written, and one attached', () => {
    expect(forumPostImages('Title\n\n![image](https://a.example/1.jpg) words ![x](https://a.example/2.png)', 'https://a.example/3.webp'))
      .toEqual(['https://a.example/1.jpg', 'https://a.example/2.png', 'https://a.example/3.webp'])
  })

  it('leaves out a picture under a spoiler, a link that is not a picture, and anything not served securely', () => {
    expect(forumPostImages('||![image](https://a.example/secret.jpg)|| ![image](http://a.example/plain.jpg)', 'https://a.example/page')).toEqual([])
    expect(forumPostImages(null)).toEqual([])
  })

  it('lists a thread newest first, each once, and stops at the limit', () => {
    const posts = [
      { comment: '![image](https://a.example/new1.jpg)\n![image](https://a.example/new2.jpg)' },
      { comment: 'no pictures', url: { url: 'https://a.example/attached.gif' } },
      { comment: 'Title\n\n![image](https://a.example/first.jpg) ![image](https://a.example/new1.jpg)' },
    ]
    expect(forumThreadImages(posts)).toEqual([
      'https://a.example/new2.jpg', 'https://a.example/new1.jpg', 'https://a.example/attached.gif', 'https://a.example/first.jpg',
    ])
    expect(forumThreadImages(posts, 2)).toHaveLength(2)
  })

  it('asks Cloudinary for a small square, and leaves any other picture alone', () => {
    expect(forumThumb('https://res.cloudinary.com/demo/image/upload/v1/forum/a.jpg', 120))
      .toBe('https://res.cloudinary.com/demo/image/upload/c_limit,w_120,h_120,q_auto,f_auto/v1/forum/a.jpg')
    expect(forumThumb(forumThumb('https://res.cloudinary.com/demo/image/upload/v1/a.jpg')))
      .toBe(forumThumb('https://res.cloudinary.com/demo/image/upload/v1/a.jpg'))
    expect(forumThumb('https://a.example/a.jpg')).toBe('https://a.example/a.jpg')
  })
})

describe('quoting some words of a post', () => {
  const { forumQuoteMark, forumQuoteWords, stripForumQuote } = jest.requireActual('./forumRows')
  const post = "I'm a Baha'i, but I married into a **jewish** family and I am enjoying learning basic [Kabbalah](https://x.com/k) and Hebrew."

  it('keeps words that are in the post, even where the page formats them', () => {
    expect(forumQuoteWords('basic Kabbalah', post)).toBe('basic Kabbalah')
    expect(forumQuoteWords('a jewish  family\n and', post)).toBe('a jewish family and')
    expect(forumQuoteWords('basic Kabbalah and Hebrew', post)).toBe('basic Kabbalah and Hebrew')
    expect(forumQuoteWords('All built with Claude, see the map for the', 'All built with *Claude*, see [the map](https://a.com/map) for the description.')).toBe('All built with Claude, see the map for the')
  })

  it('drops words that are not in it, nothing at all, and all of it', () => {
    expect(forumQuoteWords('basic Torah', post)).toBeNull()
    expect(forumQuoteWords('  ', post)).toBeNull()
    expect(forumQuoteWords(42, post)).toBeNull()
    expect(forumQuoteWords("I'm a Baha'i, but I married into a jewish family and I am enjoying learning basic Kabbalah and Hebrew.", post)).toBeNull()
  })

  it('stores the words on the quote line and reads them back', () => {
    expect(forumQuoteMark(12)).toBe('«12»')
    expect(forumQuoteMark(12, 'basic Kabbalah')).toBe('«12» basic Kabbalah')
    expect(stripForumQuote('«12» basic Kabbalah\nagreed')).toEqual({ quoteId: 12, text: 'agreed', words: 'basic Kabbalah' })
    expect(stripForumQuote('«12»\nagreed')).toEqual({ quoteId: 12, text: 'agreed', words: null })
    expect(stripForumQuote('«12»')).toEqual({ quoteId: 12, text: '', words: null })
  })
})
