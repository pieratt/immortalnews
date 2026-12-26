import {
  oldeKindFromPaste,
  oldeDeskKind,
  oldeCurrentDeskKind,
  oldePendingFolderHref,
  oldePendingTitle,
  oldePendingReadyStatus,
  oldePendingIsLinks,
  oldeConfirmationFolderHref,
  oldePostedFolderStatus,
  oldeSubmitErrorStatus,
  oldeIsProfilePath,
  oldePublicPath,
  oldeIsAllPath,
  oldeIsUsersPath,
  oldeIsAboutPath,
} from './oldePendingPost'

describe('oldeKindFromPaste', () => {
  it('files a YouTube URL on the video desk', () => {
    expect(oldeKindFromPaste('https://www.youtube.com/watch?v=abcdefghijk', false)).toBe('video')
    expect(oldeKindFromPaste('https://youtu.be/abcdefghijk', false)).toBe('video')
  })

  it('files a tweet URL on the tweets desk', () => {
    expect(oldeKindFromPaste('https://x.com/jack/status/20', false)).toBe('tweets')
    expect(oldeKindFromPaste('https://twitter.com/jack/status/20', false)).toBe('tweets')
  })

  it('files Instagram on instagram and Spotify on music', () => {
    expect(oldeKindFromPaste('https://www.instagram.com/p/abc/', false)).toBe('instagram')
    expect(oldeKindFromPaste('https://www.instagram.com/reel/abc123xyz/', false)).toBe('instagram')
    expect(oldeKindFromPaste('https://open.spotify.com/track/abc', false)).toBe('music')
  })

  it('files Kindle / Amazon on amazon', () => {
    expect(oldeKindFromPaste('https://www.amazon.com/dp/B00TEST', false)).toBe('amazon')
  })

  it('files a VVORLDWIDE station on the radio desk', () => {
    expect(oldeKindFromPaste('https://vvorldwide.com/#swu-fm', false)).toBe('radio')
    expect(oldeKindFromPaste('https://vvorldwide.com/', false)).toBe('radio')
  })

  it('files a picture-only paste as images', () => {
    expect(oldeKindFromPaste('', true)).toBe('images')
  })

  it('files a chat share on the chat desk', () => {
    expect(oldeKindFromPaste('https://chatgpt.com/share/6a9c2de1-f040-83e9-96e6-71fc92c9bf5a', false)).toBe('chat')
    expect(oldeKindFromPaste('https://claude.ai/share/abc', false)).toBe('chat')
  })

  it('files a quote with no URL as words', () => {
    expect(oldeKindFromPaste('The unexamined life is not worth living.', false)).toBe('words')
  })

  it('lets a YouTube URL win over a pasted picture', () => {
    expect(oldeKindFromPaste('https://youtu.be/abcdefghijk', true)).toBe('video')
  })
})

describe('oldePostedFolderStatus', () => {
  it('names the folder the post landed in', () => {
    expect(oldePostedFolderStatus('tumblr')).toBe('Posted to Tumblr')
    expect(oldePostedFolderStatus('music')).toBe('Posted to Spotify')
    expect(oldePostedFolderStatus('words')).toBe('Posted to Amazon')
  })
})

describe('oldeSubmitErrorStatus', () => {
  it('does not use the confirmation line for a refusal', () => {
    expect(oldeSubmitErrorStatus('empty_quote')).toBe('Nothing to post.')
    expect(oldeSubmitErrorStatus('empty_links')).toBe('That link didn’t file.')
    expect(oldeSubmitErrorStatus('')).toBe('The press jammed — try again.')
    expect(oldeSubmitErrorStatus('empty_quote')).not.toMatch(/^Posted to/)
  })
})

describe('olde desk routing', () => {
  it('treats mosaic words as the amazon desk', () => {
    expect(oldeDeskKind('words', 'mosaic')).toBe('amazon')
    expect(oldeDeskKind('amazon', 'mosaic')).toBe('amazon')
    expect(oldeDeskKind('images', 'mosaic')).toBe('images')
    expect(oldeDeskKind('chat', 'mosaic')).toBe('chat')
    expect(oldeDeskKind('pdf', 'mosaic')).toBe('pdf')
    expect(oldeDeskKind('xusers', 'mosaic')).toBe('xusers')
    expect(oldeDeskKind('tumblr', 'mosaic')).toBe('tumblr')
  })

  it('reads the mosaic default as tweets when no kind is picked', () => {
    expect(oldeCurrentDeskKind('', 'mosaic')).toBe('tweets')
    expect(oldeCurrentDeskKind('?sort=recent', 'mosaic')).toBe('tweets')
    expect(oldeCurrentDeskKind('?kind=video', 'mosaic')).toBe('video')
  })

  it('sends a YouTube paste on the twitter desk to the youtube tab', () => {
    expect(
      oldePendingFolderHref({
        pathname: '/',
        search: '',
        view: 'mosaic',
        kind: 'video',
        text: 'https://youtu.be/abc123',
        hasImages: false,
      }),
    ).toBe('/youtube')
  })

  it('stays put when the paste already matches the open desk', () => {
    expect(
      oldePendingFolderHref({
        pathname: '/',
        search: '?kind=video',
        view: 'mosaic',
        kind: 'video',
        text: 'https://youtu.be/abc123',
        hasImages: false,
      }),
    ).toBeNull()
  })

  it('does not bounce a plain quote off the twitter mosaic', () => {
    expect(
      oldePendingFolderHref({
        pathname: '/',
        search: '',
        view: 'mosaic',
        kind: 'words',
        text: 'A short passage.',
        hasImages: false,
      }),
    ).toBeNull()
  })

  it('keeps a picture paste on the mosaic until it is filed', () => {
    expect(
      oldePendingFolderHref({
        pathname: '/',
        search: '',
        view: 'mosaic',
        kind: 'images',
        text: '',
        hasImages: true,
      }),
    ).toBeNull()
    expect(
      oldePendingFolderHref({
        pathname: '/pieratt',
        search: '?kind=tweets',
        view: 'feed',
        kind: 'images',
        text: '',
        hasImages: true,
      }),
    ).toBe('/pieratt/jpg')
  })

  it('sends a chat paste to the chat folder', () => {
    expect(
      oldePendingFolderHref({
        pathname: '/',
        search: '',
        view: 'mosaic',
        kind: 'chat',
        text: 'https://chatgpt.com/share/abc',
        hasImages: false,
      }),
    ).toBe('/chat')
    expect(
      oldePendingFolderHref({
        pathname: '/',
        search: '?kind=chat',
        view: 'mosaic',
        kind: 'chat',
        text: 'https://chatgpt.com/share/abc',
        hasImages: false,
      }),
    ).toBeNull()
  })

  it('sends wikipedia and other pages to their folders', () => {
    expect(oldeKindFromPaste('https://en.wikipedia.org/wiki/Wave_Rock', false)).toBe('wikipedia')
    expect(oldeKindFromPaste('https://example.com/essay', false)).toBe('websites')
    expect(
      oldePendingFolderHref({
        pathname: '/',
        search: '',
        view: 'mosaic',
        kind: 'wikipedia',
        text: 'https://en.wikipedia.org/wiki/Wave_Rock',
        hasImages: false,
      }),
    ).toBe('/wikipedia')
    expect(oldeConfirmationFolderHref('/', 'websites')).toBe('/www')
  })

  it('opens the confirmation chip on that media folder', () => {
    expect(oldeConfirmationFolderHref('/', 'instagram')).toBe('/instagram')
    expect(oldeConfirmationFolderHref('/latest', 'chat')).toBe('/chat')
    expect(oldeConfirmationFolderHref('/pieratt', 'video')).toBe('/pieratt/youtube')
    expect(oldeConfirmationFolderHref('/pieratt/jpg', 'video')).toBe('/pieratt/youtube')
    expect(oldeConfirmationFolderHref('/', 'tweets')).toBe('/')
    expect(oldeConfirmationFolderHref('/', 'words')).toBe('/amazon')
  })

  it('rewrites the public home path', () => {
    expect(oldePublicPath('/wvrld/home')).toBe('/')
    expect(oldePublicPath('/wvrld/pieratt')).toBe('/pieratt')
    expect(oldePublicPath('/')).toBe('/')
  })

  it('recognizes member profile paths', () => {
    expect(oldeIsProfilePath('/pieratt')).toBe(true)
    expect(oldeIsProfilePath('/wvrld/pieratt')).toBe(true)
    expect(oldeIsProfilePath('/wvrld/wvrld')).toBe(true)
    expect(oldeIsProfilePath('/')).toBe(false)
    expect(oldeIsProfilePath('/all')).toBe(false)
    expect(oldeIsProfilePath('/latest')).toBe(false)
    expect(oldeIsProfilePath('/users')).toBe(false)
    expect(oldeIsProfilePath('/about')).toBe(false)
    expect(oldeIsProfilePath('/library')).toBe(false)
    expect(oldeIsProfilePath('/pieratt/spotify')).toBe(true)
    expect(oldeIsProfilePath('/spotify')).toBe(false)
    expect(oldePublicPath('/wvrld/spotify')).toBe('/wvrld/spotify')
  })

  it('keeps a paste on /latest so the mash can take it top-left', () => {
    expect(oldeIsAllPath('/latest')).toBe(true)
    expect(oldeIsAllPath('/wvrld/latest')).toBe(true)
    expect(oldeIsAllPath('/all')).toBe(true)
    expect(oldeIsAllPath('/wvrld/all')).toBe(true)
    expect(oldeIsAllPath('/')).toBe(false)
    expect(oldeIsUsersPath('/users')).toBe(true)
    expect(oldeIsUsersPath('/wvrld/users')).toBe(true)
    expect(oldeIsUsersPath('/all')).toBe(false)
    expect(oldeIsAboutPath('/about')).toBe(true)
    expect(oldeIsAboutPath('/wvrld/about')).toBe(true)
    expect(oldeIsAboutPath('/users')).toBe(false)
    expect(
      oldePendingFolderHref({
        pathname: '/latest',
        search: '',
        view: 'mosaic',
        kind: 'video',
        text: 'https://youtu.be/abc123',
        hasImages: false,
      }),
    ).toBeNull()
    expect(
      oldePendingFolderHref({
        pathname: '/wvrld/all',
        search: '',
        view: 'mosaic',
        kind: 'instagram',
        text: 'https://www.instagram.com/p/abc/',
        hasImages: false,
      }),
    ).toBeNull()
  })

  it('keeps a paste on a profile All mash', () => {
    expect(
      oldePendingFolderHref({
        pathname: '/pieratt',
        search: '?all=1',
        view: 'mosaic',
        kind: 'video',
        text: 'https://youtu.be/abc123',
        hasImages: false,
      }),
    ).toBeNull()
  })
})

describe('pending chrome', () => {
  it('titles a URL paste from the note and a picture paste as a picture', () => {
    expect(oldePendingTitle('https://youtu.be/abc123', false)).toBe('https://youtu.be/abc123')
    expect(oldePendingTitle('', true)).toBe('Picture entry')
  })

  it('treats a URL-desk paste as a link dump', () => {
    expect(oldePendingIsLinks('https://youtu.be/abc123', 'video')).toBe(true)
    expect(oldePendingIsLinks('just words', 'words')).toBe(false)
  })

  it('puts the pasted URL on the ready chip', () => {
    expect(oldePendingReadyStatus('https://www.youtube.com/watch?v=abc123', false)).toBe(
      'www.youtube.com/watch?v=abc123',
    )
    expect(oldePendingReadyStatus('', true)).toBe('Picture ready and waiting')
  })
})
