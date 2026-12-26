jest.mock('server-only', () => ({}))

import { xFillAuthors, xPostsFromResponse, type XPost } from '@/lib/potluckX'

function bare(id: string, authorId: string): XPost {
  return { id, conversationId: null, authorId, handle: '', name: '', avatar: null, text: 'oats', media: [], replyToId: null, postedAt: new Date() }
}

/** Answers like X's embed endpoint for the posts in `embeds`, and like its API's user lookup for the rest. */
function fakeX(embeds: Record<string, { id_str: string; screen_name: string; name: string }>, users: { id: string; username: string; name: string }[]) {
  const calls: string[] = []
  global.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    calls.push(url)
    const embedId = url.match(/tweet-result\?id=(\d+)/)?.[1]
    if (embedId) {
      const user = embeds[embedId]
      return new Response(JSON.stringify(user ? { id_str: embedId, text: 'oats', user } : {}), { status: user ? 200 : 404 })
    }
    if (url.includes('/2/users?ids=')) return new Response(JSON.stringify({ data: users }), { status: 200 })
    return new Response('{}', { status: 404 })
  }) as unknown as typeof fetch
  return calls
}

describe('xPostsFromResponse', () => {
  it('uses the whole of a long post, puts real links back, and joins pictures on', () => {
    const [post] = xPostsFromResponse({
      data: [{
        id: '9',
        text: 'short… https://t.co/a',
        author_id: '1',
        note_tweet: { text: '@asker steel cut, see https://t.co/b', entities: { urls: [{ url: 'https://t.co/b', expanded_url: 'https://example.com/oats' }] } },
        attachments: { media_keys: ['m1'] },
        referenced_tweets: [{ type: 'replied_to', id: '8' }],
      }],
      includes: { media: [{ media_key: 'm1', type: 'photo', url: 'https://pbs.twimg.com/media/x.jpg' }] },
    })
    expect(post.text).toBe('steel cut, see https://example.com/oats')
    expect(post.media).toEqual([{ url: 'https://pbs.twimg.com/media/x.jpg', alt: '' }])
    expect(post.replyToId).toBe('8')
    // Fetched without its author: left for xFillAuthors to name.
    expect(post.handle).toBe('')
  })
})

describe('xFillAuthors', () => {
  const env = process.env.TWITTER_BEARER_TOKEN
  beforeAll(() => { process.env.TWITTER_BEARER_TOKEN = 'test' })
  afterAll(() => { process.env.TWITTER_BEARER_TOKEN = env })

  it('names people it knows for nothing, reads the rest off the embed endpoint, and pays only for whoever is left', async () => {
    const calls = fakeX(
      { '20': { id_str: 'b', screen_name: 'bee', name: 'Bee' } },
      [{ id: 'c', username: 'cee', name: 'Cee' }],
    )
    const posts = [bare('10', 'a'), bare('20', 'b'), bare('21', 'b'), bare('30', 'c')]
    const stats = await xFillAuthors(posts, new Map([['a', { handle: 'ay', name: 'Ay', avatar: null }]]))

    expect(posts.map(post => post.handle)).toEqual(['ay', 'bee', 'bee', 'cee'])
    expect(stats).toEqual({ free: 1, paid: 1, known: 1 })
    // One embed call per unknown person, not per post; one paid lookup, for the one it could not name.
    expect(calls.filter(url => url.includes('tweet-result')).length).toBe(2)
    expect(calls.filter(url => url.includes('/2/users?ids=c')).length).toBe(1)
  })

  it('still gives a post a working link when nobody can be named', async () => {
    fakeX({}, [])
    const posts = [bare('40', 'd')]
    await xFillAuthors(posts, new Map())
    expect(posts[0].handle).toBe('i')
    expect(posts[0].name).toBe('Someone')
  })
})
