import {
  decodeEntities,
  forumEmbedTitle,
  forumEmbedUrls,
  forumLinkOnly,
  forumTweetId,
  pageCard,
  tweetFromFx,
  tweetFromSyndication,
} from './forumEmbeds'

describe('forumEmbedUrls', () => {
  it('finds the links in a post, in order, once each', () => {
    expect(forumEmbedUrls('look https://a.example/one and https://b.example/two\nagain https://a.example/one'))
      .toEqual(['https://a.example/one', 'https://b.example/two'])
  })

  it('leaves off the punctuation that follows an address', () => {
    expect(forumEmbedUrls('Could be relevant (https://x.com/someone/status/123).')).toEqual(['https://x.com/someone/status/123'])
    expect(forumEmbedUrls('see https://en.wikipedia.org/wiki/Bomb_(disambiguation), ok'))
      .toEqual(['https://en.wikipedia.org/wiki/Bomb_(disambiguation)'])
  })

  it('reads the address out of a markdown link', () => {
    expect(forumEmbedUrls('[this](https://a.example/page) is good')).toEqual(['https://a.example/page'])
  })

  it('does not draw a picture twice', () => {
    expect(forumEmbedUrls('![image](https://a.example/pic.jpg)\n\nwords')).toEqual([])
  })

  it('keeps a hidden link hidden', () => {
    expect(forumEmbedUrls('open https://a.example/a ||secret https://b.example/b||')).toEqual(['https://a.example/a'])
  })

  it('stops after a few', () => {
    const many = Array.from({ length: 9 }, (_, index) => `https://a.example/${index}`).join(' ')
    expect(forumEmbedUrls(many)).toHaveLength(4)
  })

  it('ignores what is not a web address', () => {
    expect(forumEmbedUrls('http://localhost/x https://nodots ftp://a.example/file')).toEqual([])
    expect(forumEmbedUrls(null)).toEqual([])
  })
})

describe('forumLinkOnly', () => {
  it('is the address when one address is all that was pasted', () => {
    expect(forumLinkOnly('  https://x.com/someone/status/123\n')).toBe('https://x.com/someone/status/123')
  })

  it('is nothing when there are words with it, or two of them, or none', () => {
    expect(forumLinkOnly('see https://a.example')).toBeNull()
    expect(forumLinkOnly('https://a.example https://b.example')).toBeNull()
    expect(forumLinkOnly('a.example')).toBeNull()
    expect(forumLinkOnly('javascript:alert(1)')).toBeNull()
    expect(forumLinkOnly('')).toBeNull()
  })
})

describe('forumTweetId', () => {
  it('knows a tweet on either name of the site', () => {
    expect(forumTweetId('https://x.com/someone/status/2124368035305718110')).toBe('2124368035305718110')
    expect(forumTweetId('https://twitter.com/someone/status/20?s=20')).toBe('20')
    expect(forumTweetId('https://mobile.twitter.com/someone/statuses/20')).toBe('20')
  })

  it('does not take a profile, or another site, for one', () => {
    expect(forumTweetId('https://x.com/someone')).toBeNull()
    expect(forumTweetId('https://notx.com/someone/status/20')).toBeNull()
  })
})

describe('tweetFromSyndication', () => {
  const photoTweet = {
    __typename: 'Tweet',
    id_str: '896',
    created_at: '2017-08-13T00:06:09.000Z',
    display_text_range: [0, 21],
    text: 'Fish &amp; chips 🐟 ok https://t.co/short https://t.co/pic',
    entities: {
      urls: [{ url: 'https://t.co/short', expanded_url: 'https://a.example/long', indices: [0, 0] }],
      media: [{ url: 'https://t.co/pic', indices: [41, 57] }],
    },
    user: { name: 'Some One', screen_name: 'someone', profile_image_url_https: 'https://pbs.twimg.com/a_normal.jpg' },
    mediaDetails: [
      { type: 'photo', media_url_https: 'https://pbs.twimg.com/media/A.jpg', original_info: { width: 1200, height: 800 } },
    ],
  }

  it('reads who, when, what and the pictures', () => {
    const tweet = tweetFromSyndication(photoTweet)
    expect(tweet).toMatchObject({
      id: '896',
      url: 'https://x.com/someone/status/896',
      name: 'Some One',
      handle: 'someone',
      avatar: 'https://pbs.twimg.com/a_bigger.jpg',
      at: '2017-08-13T00:06:09.000Z',
      photos: [{ src: 'https://pbs.twimg.com/media/A.jpg', width: 1200, height: 800 }],
      video: null,
      quote: null,
      more: false,
    })
    // Cut at the range X gives, counted in characters as a reader counts them.
    expect(tweet?.text).toBe('Fish & chips 🐟 ok')
  })

  it('writes a shortened link out in full and drops the address of its own picture', () => {
    const text = 'Read https://t.co/short now https://t.co/pic'
    const tweet = tweetFromSyndication({
      ...photoTweet,
      text,
      display_text_range: [0, 44],
      entities: {
        urls: [{ url: 'https://t.co/short', expanded_url: 'https://a.example/long', indices: [5, 23] }],
        media: [{ url: 'https://t.co/pic', indices: [28, 44] }],
      },
    })
    expect(tweet?.text).toBe('Read https://a.example/long now')
  })

  it('stops before the address of the picture when X lets the range run into it', () => {
    // Two emoji, counted twice by X: the range ends one character into the address.
    const tweet = tweetFromSyndication({
      ...photoTweet,
      text: 'You’re gonna make it! 💕💕 https://t.co/LrqdIrbIyd',
      display_text_range: [0, 27],
      entities: { media: [{ url: 'https://t.co/LrqdIrbIyd', indices: [25, 48] }] },
    })
    expect(tweet?.text).toBe('You’re gonna make it! 💕💕')
  })

  it('picks a video the browser can play, and not the largest', () => {
    const tweet = tweetFromSyndication({
      ...photoTweet,
      mediaDetails: [{
        type: 'video',
        media_url_https: 'https://pbs.twimg.com/poster.jpg',
        original_info: { width: 1280, height: 720 },
        video_info: {
          variants: [
            { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/a.m3u8' },
            { content_type: 'video/mp4', bitrate: 632000, url: 'https://video.twimg.com/small.mp4' },
            { content_type: 'video/mp4', bitrate: 2176000, url: 'https://video.twimg.com/mid.mp4' },
            { content_type: 'video/mp4', bitrate: 10368000, url: 'https://video.twimg.com/huge.mp4' },
          ],
        },
      }],
    })
    expect(tweet?.photos).toEqual([])
    expect(tweet?.video).toEqual({
      poster: 'https://pbs.twimg.com/poster.jpg',
      src: 'https://video.twimg.com/mid.mp4',
      width: 1280,
      height: 720,
      gif: false,
    })
  })

  it('carries the tweet it quotes, and says when the text was cut short', () => {
    const tweet = tweetFromSyndication({
      ...photoTweet,
      note_tweet: { id: 'x' },
      quoted_tweet: { id_str: '5', text: 'the first one', user: { name: 'Other', screen_name: 'other' } },
    })
    expect(tweet?.more).toBe(true)
    expect(tweet?.quote).toEqual({ url: 'https://x.com/other/status/5', name: 'Other', handle: 'other', text: 'the first one' })
  })

  it('is nothing for a tweet that is gone, or an answer that is not a tweet', () => {
    expect(tweetFromSyndication({ __typename: 'TweetTombstone', tombstone: { text: 'gone' } })).toBeNull()
    expect(tweetFromSyndication({})).toBeNull()
    expect(tweetFromSyndication(null)).toBeNull()
    expect(tweetFromSyndication('<html>')).toBeNull()
  })
})

describe('tweetFromFx', () => {
  it('reads the same tweet from the other source', () => {
    const tweet = tweetFromFx({
      code: 200,
      tweet: {
        id: '20',
        text: 'just setting up',
        created_timestamp: 1142974214,
        author: { name: 'Some One', screen_name: 'someone', avatar_url: 'https://pbs.twimg.com/a_200x200.jpg' },
        media: {
          photos: [{ url: 'https://pbs.twimg.com/media/A.jpg?name=orig', width: 960, height: 900 }],
          videos: [{ url: 'https://video.twimg.com/a.mp4', thumbnail_url: 'https://pbs.twimg.com/t.jpg', width: 720, height: 1280, type: 'video' }],
        },
        quote: { id: '5', text: 'earlier', author: { name: 'Other', screen_name: 'other' } },
      },
    })
    expect(tweet).toEqual({
      id: '20',
      url: 'https://x.com/someone/status/20',
      name: 'Some One',
      handle: 'someone',
      avatar: 'https://pbs.twimg.com/a_200x200.jpg',
      text: 'just setting up',
      at: '2006-03-21T20:50:14.000Z',
      photos: [{ src: 'https://pbs.twimg.com/media/A.jpg', width: 960, height: 900 }],
      video: { poster: 'https://pbs.twimg.com/t.jpg', src: 'https://video.twimg.com/a.mp4', width: 720, height: 1280, gif: false },
      quote: { url: 'https://x.com/other/status/5', name: 'Other', handle: 'other', text: 'earlier' },
      more: false,
    })
  })

  it('is nothing when the tweet was not found', () => {
    expect(tweetFromFx({ code: 404, message: 'NOT_FOUND' })).toBeNull()
    expect(tweetFromFx(null)).toBeNull()
  })
})

describe('pageCard', () => {
  it('reads what a page says about itself', () => {
    const html = `<html><head><title>Plain title</title>
      <meta property="og:title" content="Dreamless &amp; after">
      <meta content="A   long\n description" name="description">
      <meta property='og:image' content='/img/cover.png'></head><body>`
    expect(pageCard(html, 'https://a.example/posts/1')).toEqual({
      title: 'Dreamless & after',
      description: 'A long description',
      image: 'https://a.example/img/cover.png',
    })
  })

  it('falls back to the title of the page, with no picture', () => {
    expect(pageCard('<title>Only a title</title>', 'https://a.example/')).toEqual({
      title: 'Only a title',
      description: null,
      image: null,
    })
  })

  it('will not show a picture that is not served securely', () => {
    const html = '<title>T</title><meta property="og:image" content="http://a.example/x.png">'
    expect(pageCard(html, 'https://a.example/')?.image).toBeNull()
  })

  it('is nothing for a page with no name, or a wall put up for robots', () => {
    expect(pageCard('<html><head></head></html>', 'https://a.example/')).toBeNull()
    expect(pageCard('<title>Just a moment...</title>', 'https://a.example/')).toBeNull()
  })
})

describe('forumEmbedTitle', () => {
  const tweet = (text: string) => ({
    kind: 'tweet' as const,
    url: 'https://x.com/someone/status/1',
    tweet: {
      id: '1', url: 'https://x.com/someone/status/1', name: 'Some One', handle: 'someone', avatar: null,
      text, at: null, photos: [], video: null, quote: null, more: false,
    },
  })

  it('names a thread after who said what', () => {
    expect(forumEmbedTitle(tweet('have we talked\nabout this? https://a.example/x'))).toBe('@someone: have we talked about this?')
  })

  it('cuts a long one at a word', () => {
    const title = forumEmbedTitle(tweet('word '.repeat(60)))
    expect(title.length).toBeLessThanOrEqual(90)
    expect(title.endsWith('word…')).toBe(true)
  })

  it('has a name for a tweet that is only a picture', () => {
    expect(forumEmbedTitle(tweet(''))).toBe('A post by @someone')
  })

  it('uses the name of a page or a video, and nothing when nothing was found', () => {
    expect(forumEmbedTitle({ kind: 'card', url: 'u', host: 'a.example', title: 'A page', description: null, image: null })).toBe('A page')
    expect(forumEmbedTitle({ kind: 'video', url: 'u', title: 'A video', by: 'Someone' })).toBe('A video')
    expect(forumEmbedTitle({ kind: 'video', url: 'u', title: null, by: null })).toBe('')
    expect(forumEmbedTitle({ kind: 'none', url: 'u' })).toBe('')
    expect(forumEmbedTitle(null)).toBe('')
  })
})

describe('decodeEntities', () => {
  it('turns the usual ones back into characters', () => {
    expect(decodeEntities('a &amp; b &lt;3 &#39;x&#x27; &unknown;')).toBe("a & b <3 'x' &unknown;")
  })
})
