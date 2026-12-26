import {
  extractOldeUrls,
  stripOldeUrls,
  appendMissingOldeUrls,
  parseOldeLinks,
  quoteHasLinks,
  quoteMedia,
  oldeLinkTitle,
  oldeChatWindowTitle,
  oldeFaviconSrc,
  oldeKind,
  oldeTumblrBlog,
  oldeQuoteIsVisual,
  oldeQuoteIsMosaicVisual,
  oldeQuoteHasMosaicText,
  oldeQuoteSocialSource,
  oldeQuoteSourceCredit,
  oldeQuoteInstagramHealLink,
  applyOldeInstagramExtract,
  applyOldeInstagramStill,
  oldeInstagramStillHref,
  oldeTweetId,
  oldeTweetPhotoKey,
  oldeTweetPhotoUrl,
  oldePicturesMatch,
  oldeQuoteMediaPictures,
  oldePostFeatureStills,
  dropOldeQuotePicture,
  replaceOldeTumblrPicture,
  OLDE_TUMBLR_SHEET,
  tumblrSquareRows,
  oldeTweetPhotoUrls,
  oldeTweetOutboundUrls,
  oldeTweetOutboundUrlsFromHtml,
  isOldeTweetSelfUrl,
  isOldeTweetVideoUrl,
  oldeTweetNativeVideoUrl,
  oldeEmbedFor,
  oldeInstagramMediaUrl,
  oldeInstagramPermalink,
  oldeInstagramShortcode,
  oldeInstagramSlideAt,
  oldeInstagramProfilePicFromHtml,
  oldeInstagramSlidesFromHtml,
  oldeInstagramStill,
  oldeMosaicFilterKinds,
  isOldeInstagramCdnUrl,
  isOldeInstagramHotlink,
  isOldeInstagramWidgetStill,
  isOldeImageUrl,
  isOldeExplicitRasterUrl,
  isOldeChatUrl,
  isOldePrivateChatGptUrl,
  isOldeWikipediaUrl,
  isOldeGifUrl,
  oldeDockKindOrder,
  oldeCardUrlLabel,
  oldeWikipediaTitle,
  oldeWebsiteTitle,
  isOldeAmazonUrl,
  isOldeInstagramUrl,
  oldeInstagramHandle,
  oldeInstagramUsername,
  isOldeSpotifyUrl,
  oldeSpotifyOembedUrl,
  oldeSpotifyArtwork,
  oldeSpotifyDisplayTitle,
  isOldeYoutubeUrl,
  oldeYoutubeVideoId,
  oldeYoutubePoster,
  oldeYoutubePosterFallback,
  oldeChatModelName,
  oldeMediaYearFromDescription,
  oldeYearFromText,
  oldeQuotePictures,
  oldePictureSourceUrl,
  oldeQuoteOutboundUrl,
  unwrapOldeKindleUrl,
  oldeAmazonSearchHref,
  oldeAmazonBookHref,
  oldeAmazonCatalogFromRows,
  oldeAmazonAsin,
  oldeAmazonCoverFromUrl,
  oldeAmazonCoverSrc,
  oldeAmazonProductKey,
  oldeCollapseAmazonProducts,
  oldeOpenLibraryCoverSearch,
  oldeWorkTitleKey,
  matchOldePictureSources,
  oldePictureIdentityKeys,
  mergeOldePictureLinks,
  oldeImageLink,
  oldeEmbedLink,
  oldePassageLink,
  oldeGalleryItems,
  mergeOldeEmbedLinks,
  oldeStripVideoPosters,
  oldeIsVideoPosterUrl,
  oldeTweetVideoPosterUrls,
  oldeTweetFaceStills,
  applyOldeTweetPoster,
} from './oldeLinks'

describe('oldeMediaYearFromDescription', () => {
  it('reads the trailing year from Spotify OG descriptions', () => {
    expect(oldeMediaYearFromDescription('Agnes Obel · Laymelli · Song · 2026')).toBe('2026')
    expect(oldeMediaYearFromDescription('TOTO · Africa · Song · 1982')).toBe('1982')
    expect(oldeMediaYearFromDescription('A video about the year 1982')).toBe('')
    expect(oldeMediaYearFromDescription(null)).toBe('')
  })
})

describe('oldeYearFromText', () => {
  it('reads a parenthetical or dotted year at the end of a note', () => {
    expect(oldeYearFromText('Toto, Africa (1982)')).toBe('1982')
    expect(oldeYearFromText('Paracelsus, Concerning the Nature of Things (1537)')).toBe('1537')
    expect(oldeYearFromText('Plato, The Republic (380 BC)')).toBe('380 BC')
    expect(oldeYearFromText('Africa · 1982')).toBe('1982')
    expect(oldeYearFromText('a video about the year 1982')).toBe('')
    expect(oldeYearFromText('')).toBe('')
  })
})

describe('isOldeImageUrl', () => {
  it('recognizes extensions, format queries, and image CDN hosts', () => {
    expect(isOldeImageUrl('https://example.com/photo.jpg')).toBe(true)
    expect(isOldeImageUrl('https://example.com/shot.png')).toBe(true)
    expect(isOldeImageUrl('https://example.com/clip.webp')).toBe(true)
    expect(isOldeImageUrl('https://example.com/frame.heic')).toBe(true)
    expect(isOldeImageUrl('https://pbs.twimg.com/media/HQrXYghbcAA1sQT?format=jpg&name=large')).toBe(true)
    expect(isOldeImageUrl('https://pbs.twimg.com/media/HQrXYghbcAA1sQT')).toBe(true)
    expect(isOldeImageUrl('https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/abc')).toBe(true)
    expect(isOldeImageUrl('https://64.media.tumblr.com/abc/tumblr_x_640.png')).toBe(true)
    expect(isOldeImageUrl('https://scontent-bos5-1.cdninstagram.com/v/t51/x.jpg')).toBe(true)
    expect(isOldeImageUrl('https://scontent.cdninstagram.com/v/t51/noext')).toBe(true)
    expect(isOldeImageUrl('data:image/jpeg;base64,xxx')).toBe(false)
    expect(isOldeImageUrl('https://example.com/essay')).toBe(false)
    expect(isOldeImageUrl('https://example.com/page?format=html')).toBe(false)
  })
})

describe('oldeQuotePictures', () => {
  it('returns the lead image plus image companions from links', () => {
    expect(
      oldeQuotePictures({
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/a',
        links: [
          { url: 'https://res.cloudinary.com/demo/image/upload/b', host: 'res.cloudinary.com', kind: 'card', title: null, description: null, image: null },
          { url: 'https://x.com/someone/status/1', host: 'x.com', kind: 'card', title: null, description: null, image: null },
        ],
      }),
    ).toEqual([
      'https://res.cloudinary.com/demo/image/upload/a',
      'https://res.cloudinary.com/demo/image/upload/b',
    ])
  })

  it('includes pasted image URLs even without a lead imageUrl', () => {
    expect(oldeQuotePictures({ imageUrl: null, links: [{ url: 'https://example.com/photo.png' }] })).toEqual([
      'https://example.com/photo.png',
    ])
  })

  it('is empty when the quote has no pictures', () => {
    expect(oldeQuotePictures({ imageUrl: null, links: [{ url: 'https://example.com/essay' }] })).toEqual([])
  })
})

describe('oldePostFeatureStills', () => {
  it('keeps a tweet carousel as the photo set, without the small preview duplicate', () => {
    expect(oldePostFeatureStills({
      imageUrl: 'https://pbs.twimg.com/media/AAA.jpg?name=orig',
      links: [{
        url: 'https://x.com/jack/status/20',
        host: 'x.com',
        kind: 'card' as const,
        title: null,
        description: null,
        image: 'https://pbs.twimg.com/media/AAA.jpg?name=small',
        tweet: {
          text: 'posters',
          name: 'Jack',
          handle: 'jack',
          avatar: null,
          photos: [
            'https://pbs.twimg.com/media/AAA.jpg?name=orig',
            'https://pbs.twimg.com/media/BBB.jpg?name=orig',
          ],
        },
      }],
    })).toEqual([
      'https://pbs.twimg.com/media/AAA.jpg?name=orig',
      'https://pbs.twimg.com/media/BBB.jpg?name=orig',
    ])
  })

  it('is empty for a text note', () => {
    expect(oldePostFeatureStills({
      imageUrl: null,
      text: 'just words',
      links: [],
    })).toEqual([])
  })

  it('keeps a spotify cover as a plate instead of a bare still', () => {
    expect(oldePostFeatureStills({
      imageUrl: 'https://i.scdn.co/image/abc.jpg',
      links: [{
        url: 'https://open.spotify.com/album/abc',
        host: 'open.spotify.com',
        kind: 'card' as const,
        title: 'How to Operate',
        description: null,
        image: 'https://i.scdn.co/image/abc.jpg',
      }],
    })).toEqual([])
  })
})

describe('dropOldeQuotePicture', () => {
  const tweetQuote = {
    imageUrl: 'https://pbs.twimg.com/media/AAA.jpg?name=orig',
    links: [
      {
        url: 'https://x.com/jack/status/20',
        host: 'x.com',
        kind: 'card' as const,
        title: null,
        description: null,
        image: 'https://pbs.twimg.com/media/AAA.jpg?name=small',
        tweet: {
          text: 'a painting',
          name: 'Jack',
          handle: 'jack',
          avatar: null,
          photos: [
            'https://pbs.twimg.com/media/AAA.jpg?name=orig',
            'https://pbs.twimg.com/media/BBB.jpg?name=orig',
            'https://pbs.twimg.com/media/CCC.jpg?name=orig',
            'https://pbs.twimg.com/media/DDD.jpg?name=orig',
          ],
        },
      },
    ],
  }

  it('treats name=small and name=orig as the same still', () => {
    expect(
      oldePicturesMatch(
        'https://pbs.twimg.com/media/BBB.jpg?name=orig',
        'https://pbs.twimg.com/media/BBB.jpg?name=small',
      ),
    ).toBe(true)
  })

  it('treats HTML-encoded tweet media URLs as the same still', () => {
    expect(
      oldePicturesMatch(
        'https://pbs.twimg.com/media/HSYJnr2aYAAcz3j?name=orig',
        'https://pbs.twimg.com/media/HSYJnr2aYAAcz3j?format=webp&amp;name=large',
      ),
    ).toBe(true)
  })

  it('treats the same Cloudinary bytes hash as one still', () => {
    const hash = 'c63e662a52995b9f0794e1672369bbebebdf17a32214e964bfe27a80a966d9e2'
    expect(
      oldePicturesMatch(
        `https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/${hash}.jpg`,
        `https://res.cloudinary.com/demo/image/upload/w_800/wvrld/oldetech/${hash}.webp`,
      ),
    ).toBe(true)
  })

  it('lists tweet stills that are not gallery companions', () => {
    expect(oldeQuoteMediaPictures(tweetQuote)).toEqual([
      'https://pbs.twimg.com/media/AAA.jpg?name=orig',
      'https://pbs.twimg.com/media/BBB.jpg?name=orig',
      'https://pbs.twimg.com/media/CCC.jpg?name=orig',
      'https://pbs.twimg.com/media/DDD.jpg?name=orig',
    ])
  })

  it('drops one tumblr still and keeps the blog link', () => {
    const next = dropOldeQuotePicture(
      {
        imageUrl: null,
        links: [
          {
            url: 'https://example.tumblr.com/',
            host: 'example.tumblr.com',
            kind: 'card',
            title: 'Example',
            description: null,
            image: null,
            tumblr: {
              name: 'example',
              title: 'Example',
              description: null,
              images: [
                'https://64.media.tumblr.com/aaa/tumblr_aaa_1280.jpg',
                'https://64.media.tumblr.com/bbb/tumblr_bbb_1280.jpg',
              ],
            },
          },
        ],
      },
      'https://64.media.tumblr.com/aaa/tumblr_aaa_1280.jpg',
    )
    expect(next.removed).toBe(true)
    expect(next.links[0].url).toBe('https://example.tumblr.com/')
    expect(next.links[0].tumblr?.images).toEqual([
      'https://64.media.tumblr.com/bbb/tumblr_bbb_1280.jpg',
    ])
  })

  describe('replaceOldeTumblrPicture', () => {
    const pic = (n: number) => `https://64.media.tumblr.com/p${n}/tumblr_p${n}_1280.jpg`
    const blog = (count: number) => ({
      links: [
        {
          url: 'https://example.tumblr.com/',
          host: 'example.tumblr.com',
          kind: 'card',
          title: 'Example',
          description: null,
          image: null,
          tumblr: {
            name: 'example',
            title: 'Example',
            description: null,
            images: Array.from({ length: count }, (_, i) => pic(i)),
          },
        },
      ],
    })

    it('swaps the square in place and sends the old picture to the back', () => {
      const next = replaceOldeTumblrPicture(blog(OLDE_TUMBLR_SHEET + 3), pic(4))
      expect(next.replaced).toBe(true)
      expect(next.incoming).toBe(pic(OLDE_TUMBLR_SHEET))
      const images = next.links[0].tumblr?.images ?? []
      expect(images).toHaveLength(OLDE_TUMBLR_SHEET + 3)
      expect(images[4]).toBe(pic(OLDE_TUMBLR_SHEET))
      expect(images[images.length - 1]).toBe(pic(4))
      expect(images.slice(0, OLDE_TUMBLR_SHEET)).not.toContain(pic(4))
      expect(images.slice(OLDE_TUMBLR_SHEET)).toEqual([
        pic(OLDE_TUMBLR_SHEET + 1),
        pic(OLDE_TUMBLR_SHEET + 2),
        pic(4),
      ])
    })

    it('does nothing when the reserve is empty', () => {
      const next = replaceOldeTumblrPicture(blog(OLDE_TUMBLR_SHEET), pic(0))
      expect(next.replaced).toBe(false)
      expect(next.incoming).toBeNull()
    })

    it('ignores a picture that is already in reserve', () => {
      const next = replaceOldeTumblrPicture(blog(OLDE_TUMBLR_SHEET + 2), pic(OLDE_TUMBLR_SHEET + 1))
      expect(next.replaced).toBe(false)
    })
  })

  describe('tumblrSquareRows', () => {
    const height = (rows: string[][], ratios: Record<string, number>) =>
      rows.reduce((total, row) => {
        const sum = row.reduce((span, src) => span + ratios[src], 0)
        return total + 1 / sum
      }, 0)

    it('keeps six squares in two rows of three, in posting order', () => {
      const sources = Array.from({ length: 6 }, (_, i) => `p${i}`)
      const ratios = Object.fromEntries(sources.map(src => [src, 1]))
      expect(tumblrSquareRows(sources, ratios)).toEqual([
        ['p0', 'p1', 'p2'],
        ['p3', 'p4', 'p5'],
      ])
    })

    it('regroups a mixed set so the two rows sit closer to 3:2', () => {
      const sources = ['w0', 'w1', 't0', 't1', 't2', 't3']
      const ratios: Record<string, number> = {}
      for (const src of sources.slice(0, 2)) ratios[src] = 3
      for (const src of sources.slice(2)) ratios[src] = 0.5
      const naive = [
        ['w0', 'w1', 't0'],
        ['t1', 't2', 't3'],
      ]
      const rows = tumblrSquareRows(sources, ratios)
      expect(rows).toHaveLength(2)
      expect(rows.flat().sort()).toEqual([...sources].sort())
      expect(Math.abs(height(rows, ratios) - 2 / 3)).toBeLessThan(Math.abs(height(naive, ratios) - 2 / 3))
      expect(Math.abs(height(rows, ratios) - 2 / 3)).toBeLessThan(0.1)
    })
  })

  it('drops one tweet still and keeps the others', () => {
    const next = dropOldeQuotePicture(
      tweetQuote,
      'https://pbs.twimg.com/media/BBB.jpg?name=small',
    )
    expect(next.removed).toBe(true)
    expect(next.imageUrl).toBe('https://pbs.twimg.com/media/AAA.jpg?name=orig')
    expect(next.links[0].url).toBe('https://x.com/jack/status/20')
    expect(next.links[0].tweet?.photos).toEqual([
      'https://pbs.twimg.com/media/AAA.jpg?name=orig',
      'https://pbs.twimg.com/media/CCC.jpg?name=orig',
      'https://pbs.twimg.com/media/DDD.jpg?name=orig',
    ])
  })

  it('promotes the next still when the lead photo is dropped', () => {
    const next = dropOldeQuotePicture(
      tweetQuote,
      'https://pbs.twimg.com/media/AAA.jpg?name=orig',
    )
    expect(next.removed).toBe(true)
    expect(next.imageUrl).toBe('https://pbs.twimg.com/media/BBB.jpg?name=orig')
    expect(next.links[0].tweet?.photos).toEqual([
      'https://pbs.twimg.com/media/BBB.jpg?name=orig',
      'https://pbs.twimg.com/media/CCC.jpg?name=orig',
      'https://pbs.twimg.com/media/DDD.jpg?name=orig',
    ])
  })

  it('replaces a leftover OG still with the remaining tweet photo', () => {
    const keep =
      'https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg'
    const drop =
      'https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg'
    const next = dropOldeQuotePicture(
      {
        imageUrl: keep,
        links: [
          {
            url: 'https://x.com/jack/status/20',
            host: 'x.com',
            kind: 'card',
            title: null,
            description: null,
            image: 'https://pbs.twimg.com/media/HSYJnr2aYAAcz3j?format=webp&amp;name=large',
            tweet: {
              text: 'a painting',
              name: 'Jack',
              handle: 'jack',
              avatar: null,
              photos: [keep, drop],
            },
          },
        ],
      },
      drop,
    )
    expect(next.removed).toBe(true)
    expect(next.imageUrl).toBe(keep)
    expect(next.links[0].tweet?.photos).toEqual([keep])
    expect(next.links[0].image).toBe(keep)
  })

  it('keeps the tweet when the last still is dropped', () => {
    const last = dropOldeQuotePicture(
      {
        imageUrl: 'https://pbs.twimg.com/media/AAA.jpg?name=orig',
        links: [
          {
            url: 'https://x.com/jack/status/20',
            host: 'x.com',
            kind: 'card' as const,
            title: null,
            description: null,
            image: 'https://pbs.twimg.com/media/AAA.jpg?name=orig',
            tweet: {
              text: 'a painting',
              name: 'Jack',
              handle: 'jack',
              avatar: null,
              photos: ['https://pbs.twimg.com/media/AAA.jpg?name=orig'],
            },
          },
        ],
      },
      'https://pbs.twimg.com/media/AAA.jpg?name=orig',
    )
    expect(last.removed).toBe(true)
    expect(last.links[0].tweet?.photos).toBeUndefined()
    expect(last.links[0].url).toBe('https://x.com/jack/status/20')
    expect(last.imageUrl).toBeNull()
  })
})

describe('oldePictureSourceUrl', () => {
  it('prefers the page that carried the picture over a mirrored still', () => {
    expect(
      oldePictureSourceUrl({
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/a',
        links: [
          { url: 'https://blog.pieratt.com/post/1', host: 'blog.pieratt.com', kind: 'card' },
          { url: 'https://en.wikipedia.org/wiki/Wave_Rock', host: 'en.wikipedia.org', kind: 'card' },
        ],
      }),
    ).toBe('https://blog.pieratt.com/post/1')
  })

  it('falls back to an original image URL when there is no page', () => {
    expect(
      oldePictureSourceUrl({
        imageUrl: null,
        links: [{ url: 'https://example.com/photo.png' }],
      }),
    ).toBe('https://example.com/photo.png')
  })

  it('does not send a Cloudinary mirror as the source', () => {
    expect(
      oldePictureSourceUrl({
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/a',
        links: [],
      }),
    ).toBeNull()
  })

  it('opens a YouTube permalink instead of skipping it as a player', () => {
    expect(
      oldePictureSourceUrl({
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/thumb',
        links: [{ url: 'https://www.youtube.com/watch?v=TZ827lkktYs', host: 'youtube.com', kind: 'embed' }],
      }),
    ).toBe('https://www.youtube.com/watch?v=TZ827lkktYs')
  })

  it('uses a per-picture source stamp so a grid keeps distinct pages', () => {
    expect(
      oldePictureSourceUrl(
        {
          imageUrl: 'https://res.cloudinary.com/demo/image/upload/a',
          links: [
            {
              url: 'https://res.cloudinary.com/demo/image/upload/a',
              host: 'res.cloudinary.com',
              kind: 'card',
              source: 'https://gimmickbook.com/post/1',
            },
            {
              url: 'https://res.cloudinary.com/demo/image/upload/b',
              host: 'res.cloudinary.com',
              kind: 'card',
              source: 'https://gimmickbook.com/post/2',
            },
          ],
        },
        'https://res.cloudinary.com/demo/image/upload/b',
      ),
    ).toBe('https://gimmickbook.com/post/2')
  })

  it('does not hand a grid leftover page to every picture', () => {
    expect(
      oldePictureSourceUrl(
        {
          imageUrl: 'https://res.cloudinary.com/demo/image/upload/a',
          links: [
            { url: 'https://gimmickbook.com/post/1', host: 'gimmickbook.com', kind: 'card' },
            { url: 'https://res.cloudinary.com/demo/image/upload/b', host: 'res.cloudinary.com', kind: 'card' },
          ],
        },
        'https://res.cloudinary.com/demo/image/upload/b',
      ),
    ).toBeNull()
  })
})

describe('kindle amazon hrefs', () => {
  it('unwraps kindle:// product pages and strips the highlight fragment', () => {
    expect(unwrapOldeKindleUrl('kindle://https%3A%2F%2Fwww.amazon.com%2Fdp%2FB01DWVB44E#hl-3')).toBe(
      'https://www.amazon.com/dp/B01DWVB44E',
    )
    expect(unwrapOldeKindleUrl('https://www.amazon.com/dp/B01DWVB44E#hl-0')).toBe(
      'https://www.amazon.com/dp/B01DWVB44E',
    )
    expect(unwrapOldeKindleUrl('kindle://book')).toBeNull()
  })

  it('prefers a stored amazon link, then the kindle catalog, then a search', () => {
    expect(
      oldeAmazonBookHref({
        links: [{ url: 'https://www.amazon.com/dp/B00TEST', host: 'amazon.com', kind: 'card' }],
        author: 'Hofstadter',
        work: 'Metamagical Themas',
      }),
    ).toBe('https://www.amazon.com/dp/B00TEST')

    const catalog = oldeAmazonCatalogFromRows([
      { title: 'Metamagical Themas: Questing For The Essence Of Mind And Pattern', url: 'kindle://https%3A%2F%2Fwww.amazon.com%2Fdp%2FB01DWVB44E#hl-0' },
    ])
    expect(oldeWorkTitleKey('Metamagical Themas')).toBe('metamagical themas')
    expect(
      oldeAmazonBookHref({
        author: 'Douglas R. Hofstadter',
        work: 'Metamagical Themas: Questing for the Essence of Mind and Pattern',
        catalog,
      }),
    ).toBe('https://www.amazon.com/dp/B01DWVB44E')
    expect(
      oldeAmazonBookHref({
        author: 'Annie Dillard',
        work: 'The Writing Life',
      }),
    ).toBe(oldeAmazonSearchHref('Annie Dillard', 'The Writing Life'))
  })

  it('builds a cover from a stored image or an ASIN still', () => {
    expect(oldeAmazonAsin('https://www.amazon.com/dp/B01DWVB44E#hl-0')).toBe('B01DWVB44E')
    expect(oldeAmazonAsin('kindle://https%3A%2F%2Fwww.amazon.com%2Fdp%2FB01DWVB44E#hl-3')).toBe(
      'B01DWVB44E',
    )
    expect(oldeAmazonCoverFromUrl('https://www.amazon.com/dp/B01DWVB44E')).toBe(
      'https://images-na.ssl-images-amazon.com/images/P/B01DWVB44E.01.LZZZZZZZ.jpg',
    )
    expect(oldeAmazonCoverSrc({ image: 'https://covers.example/book.jpg' })).toBe(
      'https://covers.example/book.jpg',
    )
    expect(oldeAmazonCoverSrc({
      links: [{ url: 'kindle://https%3A%2F%2Fwww.amazon.com%2Fdp%2FB00TEST123#hl-0' }],
    })).toBe('https://images-na.ssl-images-amazon.com/images/P/B00TEST123.01.LZZZZZZZ.jpg')
    expect(oldeOpenLibraryCoverSearch('The Writing Life', 'Annie Dillard')).toContain(
      'openlibrary.org/search.json',
    )
  })

  it('treats repeated highlights of one book as a single product', () => {
    const hl = (n: number) => ({
      url: `kindle://https%3A%2F%2Fwww.amazon.com%2Fdp%2FB01DWVB44E#hl-${n}`,
    })
    expect(oldeAmazonProductKey({ links: [hl(0)] })).toBe('asin:B01DWVB44E')
    expect(oldeAmazonProductKey({ links: [hl(3)] })).toBe(
      oldeAmazonProductKey({ links: [{ url: 'https://www.amazon.com/dp/B01DWVB44E' }] }),
    )
    expect(oldeAmazonProductKey({ links: [{ url: 'https://example.com/note' }] })).toBeNull()

    const folded = oldeCollapseAmazonProducts([
      { id: 3, userId: 'a', createdAt: '2020-03-01', links: [hl(2)], work: { id: 9 } },
      { id: 1, userId: 'a', createdAt: '2020-01-01', links: [hl(0)], work: { id: 9 } },
      { id: 2, userId: 'a', createdAt: '2020-02-01', links: [], work: { id: 9 } },
      { id: 4, userId: 'b', createdAt: '2019-01-01', links: [hl(1)], work: { id: 9 } },
      { id: 5, userId: 'a', createdAt: '2020-04-01', links: [{ url: 'https://example.com/note' }] },
      { id: 6, userId: 'a', createdAt: '2020-05-01', links: null, text: 'a loose highlight' },
    ])
    expect(folded.map(row => row.id)).toEqual([1, 4, 5])

    const bare = oldeCollapseAmazonProducts([
      { id: 10, userId: 'a', createdAt: '2020-02-01', links: null, work: { id: 3 }, kind: null },
      { id: 8, userId: 'a', createdAt: '2020-01-01', links: null, work: { id: 3 }, kind: null },
      { id: 9, userId: 'b', createdAt: '2020-01-01', links: null, work: { id: 3 }, kind: null },
      { id: 11, userId: 'a', createdAt: '2020-03-01', links: null, kind: null },
    ])
    expect(bare.map(row => row.id)).toEqual([8, 9])
  })
})

describe('oldeQuoteOutboundUrl', () => {
  it('opens a tweet permalink, not an internal quote path', () => {
    expect(
      oldeQuoteOutboundUrl({
        links: [{ url: 'https://x.com/jack/status/20', host: 'x.com', kind: 'card' }],
      }),
    ).toBe('https://x.com/jack/status/20')
  })

  it('opens spotify and youtube permalinks', () => {
    expect(
      oldeQuoteOutboundUrl({
        links: [{ url: 'https://open.spotify.com/track/abc', host: 'open.spotify.com', kind: 'embed' }],
      }),
    ).toBe('https://open.spotify.com/track/abc')
    expect(
      oldeQuoteOutboundUrl({
        links: [{ url: 'https://www.youtube.com/watch?v=TZ827lkktYs', host: 'youtube.com', kind: 'embed' }],
      }),
    ).toBe('https://www.youtube.com/watch?v=TZ827lkktYs')
  })

  it('prefers a tweet when a youtube link rode along', () => {
    expect(
      oldeQuoteOutboundUrl({
        links: [
          { url: 'https://www.youtube.com/watch?v=abc123', host: 'youtube.com', kind: 'card' },
          { url: 'https://twitter.com/jack/status/20', host: 'twitter.com', kind: 'card' },
        ],
      }),
    ).toBe('https://twitter.com/jack/status/20')
  })

  it('keeps a per-picture stamp when one is passed', () => {
    expect(
      oldeQuoteOutboundUrl(
        {
          imageUrl: 'https://res.cloudinary.com/demo/image/upload/a',
          links: [
            {
              url: 'https://res.cloudinary.com/demo/image/upload/b',
              host: 'res.cloudinary.com',
              kind: 'card',
              source: 'https://gimmickbook.com/post/2',
            },
          ],
        },
        'https://res.cloudinary.com/demo/image/upload/b',
      ),
    ).toBe('https://gimmickbook.com/post/2')
  })
})

describe('matchOldePictureSources', () => {
  it('pairs by tumblr id, not by leftover claim order', () => {
    const gallery = [
      'https://64.media.tumblr.com/aaa/tumblr_second_1280.jpg',
      'https://64.media.tumblr.com/bbb/tumblr_first_1280.jpg',
    ]
    const seeds = [
      {
        page: 'https://gimmickbook.com/post/1',
        images: ['https://64.media.tumblr.com/bbb/tumblr_first_500.jpg'],
      },
      {
        page: 'https://gimmickbook.com/post/2',
        images: ['https://64.media.tumblr.com/aaa/tumblr_second_640.jpg'],
      },
      {
        page: 'https://gimmickbook.com/post/gone',
        images: ['https://64.media.tumblr.com/ccc/tumblr_removed_1280.jpg'],
      },
    ]
    expect(matchOldePictureSources(gallery, seeds)).toEqual([
      'https://gimmickbook.com/post/2',
      'https://gimmickbook.com/post/1',
    ])
  })

  it('pairs a Cloudinary mirror via sha256 of the original bytes', () => {
    const hash = '7ac528c865b6565533f565b8af237dea5902c8fe29ddba3bbe7664637deedc50'
    expect(
      matchOldePictureSources(
        [`https://res.cloudinary.com/demo/image/upload/v1/wvrld/oldetech/${hash}.png`],
        [{ page: 'https://x.com/i/status/1', images: ['https://pbs.twimg.com/media/Gxhe.jpg'] }],
        new Map([['https://pbs.twimg.com/media/Gxhe.jpg', hash]]),
      ),
    ).toEqual(['https://x.com/i/status/1'])
  })

  it('does not assign a removed picture\'s page to a neighbor', () => {
    expect(
      matchOldePictureSources(
        ['https://64.media.tumblr.com/aaa/tumblr_keep_1280.jpg'],
        [
          {
            page: 'https://gimmickbook.com/post/keep',
            images: ['https://64.media.tumblr.com/aaa/tumblr_keep_1280.jpg'],
          },
          {
            page: 'https://gimmickbook.com/post/gone',
            images: ['https://64.media.tumblr.com/bbb/tumblr_gone_1280.jpg'],
          },
        ],
      ),
    ).toEqual(['https://gimmickbook.com/post/keep'])
  })
})

describe('oldePictureIdentityKeys', () => {
  it('collapses tumblr size variants to one id', () => {
    expect(oldePictureIdentityKeys('https://64.media.tumblr.com/x/tumblr_abc123_640.jpg')).toContain(
      'tumblr:tumblr_abc123',
    )
    expect(oldePictureIdentityKeys('https://64.media.tumblr.com/x/tumblr_abc123_1280.jpg')).toContain(
      'tumblr:tumblr_abc123',
    )
  })
})

describe('mergeOldePictureLinks', () => {
  const tweet = {
    url: 'https://x.com/someone/status/1',
    host: 'x.com',
    kind: 'card' as const,
    title: null,
    description: null,
    image: null,
  }
  const extraA = oldeImageLink('https://res.cloudinary.com/demo/image/upload/a')
  const extraB = oldeImageLink('https://res.cloudinary.com/demo/image/upload/b')
  const previous = [
    'https://res.cloudinary.com/demo/image/upload/lead',
    extraA.url,
    extraB.url,
  ]

  it('drops removed companions and appends new ones', () => {
    const lead = 'https://res.cloudinary.com/demo/image/upload/lead'
    const next = mergeOldePictureLinks(
      [tweet, extraA, extraB],
      [lead, extraB.url, 'https://res.cloudinary.com/demo/image/upload/c'],
      previous,
    )
    expect(next.map(link => link.url)).toEqual([
      tweet.url,
      lead,
      extraB.url,
      'https://res.cloudinary.com/demo/image/upload/c',
    ])
  })

  it('clears companions when the gallery is only a lead', () => {
    const lead = 'https://res.cloudinary.com/demo/image/upload/lead'
    const next = mergeOldePictureLinks([tweet, extraA], [lead], previous)
    expect(next.map(link => link.url)).toEqual([tweet.url, lead])
  })

  it('keeps a stamped source on the surviving pictures', () => {
    const lead = 'https://res.cloudinary.com/demo/image/upload/lead'
    const stamped = { ...extraB, source: 'https://gimmickbook.com/post/b' }
    const next = mergeOldePictureLinks([tweet, extraA, stamped], [lead, extraB.url], previous)
    expect(next.find(link => link.url === extraB.url)?.source).toBe('https://gimmickbook.com/post/b')
  })
})

describe('extractOldeUrls', () => {
  it('lifts unique http(s) urls and caps at 32', () => {
    expect(extractOldeUrls('see https://a.com and https://b.com/x plus https://a.com')).toEqual([
      'https://a.com',
      'https://b.com/x',
    ])
  })

  it('returns empty when there are no urls', () => {
    expect(extractOldeUrls('just a note')).toEqual([])
  })
})

describe('stripOldeUrls', () => {
  it('leaves the prose around the urls', () => {
    expect(stripOldeUrls('things I keep  https://a.com\nhttps://b.com  returning to')).toBe(
      'things I keep returning to',
    )
  })
})

describe('appendMissingOldeUrls', () => {
  it('puts lifted urls back into the prose', () => {
    expect(
      appendMissingOldeUrls('linocuts for an ex-libris', [
        { url: 'https://grapheine.com/x', host: 'grapheine.com', kind: 'card', title: null, description: null, image: null },
      ]),
    ).toBe('linocuts for an ex-libris\nhttps://grapheine.com/x')
  })

  it('does not duplicate a url already in the prose', () => {
    expect(
      appendMissingOldeUrls('see https://a.com', [
        { url: 'https://a.com', host: 'a.com', kind: 'card', title: null, description: null, image: null },
      ]),
    ).toBe('see https://a.com')
  })
})

describe('parseOldeLinks', () => {
  it('keeps well-formed rows and drops junk', () => {
    const links = parseOldeLinks([
      {
        url: 'https://example.com/essay',
        host: 'example.com',
        kind: 'card',
        title: 'An Essay',
        description: 'Words.',
        image: 'https://img.example.com/og.jpg',
      },
      { url: 'not-a-url', title: 'Nope' },
      { url: 'https://ok.com', kind: 'weird' },
    ])
    expect(links).toEqual([
      {
        url: 'https://example.com/essay',
        host: 'example.com',
        kind: 'card',
        title: 'An Essay',
        description: 'Words.',
        image: 'https://img.example.com/og.jpg',
      },
      {
        url: 'https://ok.com',
        host: 'ok.com',
        kind: 'card',
        title: null,
        description: null,
        image: null,
      },
    ])
  })

  it('returns empty for non-arrays', () => {
    expect(parseOldeLinks(null)).toEqual([])
    expect(parseOldeLinks({ url: 'https://a.com' })).toEqual([])
  })

  it('keeps a tweet extract and drops malformed ones', () => {
    const links = parseOldeLinks([
      {
        url: 'https://x.com/jack/status/20',
        tweet: { text: 'just setting up my twttr', name: 'jack', handle: '@jack', avatar: 'https://img.example.com/a.jpg' },
      },
      { url: 'https://x.com/sad/status/21', tweet: { text: '', handle: 'sad' } },
    ])
    expect(links[0].tweet).toEqual({
      text: 'just setting up my twttr',
      name: 'jack',
      handle: 'jack',
      avatar: 'https://img.example.com/a.jpg',
    })
    expect(links[1].tweet).toBeUndefined()
  })

  it('keeps an instagram account extract', () => {
    const links = parseOldeLinks([
      {
        url: 'https://www.instagram.com/p/abc123xyz/',
        instagram: {
          handle: '@nigo',
          name: 'NIGO',
          avatar: 'https://res.cloudinary.com/wvrld/image/upload/wvrld/oldetech/face.jpg',
        },
      },
      { url: 'https://www.instagram.com/p/nope/', instagram: { handle: '', avatar: '' } },
    ])
    expect(links[0].instagram).toEqual({
      handle: 'nigo',
      name: 'NIGO',
      avatar: 'https://res.cloudinary.com/wvrld/image/upload/wvrld/oldetech/face.jpg',
    })
    expect(links[1].instagram).toBeUndefined()
  })

  it('keeps a native tweet video on the extract', () => {
    const links = parseOldeLinks([
      {
        url: 'https://x.com/jack/status/20',
        tweet: {
          text: 'clip',
          handle: 'jack',
          video: 'https://video.twimg.com/amplify_video/1/vid/1280x720/hi.mp4',
        },
      },
      {
        url: 'https://x.com/jack/status/21',
        tweet: {
          text: 'nope',
          handle: 'jack',
          video: 'https://example.com/evil.mp4',
        },
      },
    ])
    expect(links[0].tweet?.video).toBe(
      'https://video.twimg.com/amplify_video/1/vid/1280x720/hi.mp4',
    )
    expect(links[1].tweet?.video).toBeUndefined()
  })

  it('keeps tweet stills on the extract', () => {
    const links = parseOldeLinks([
      {
        url: 'https://x.com/jack/status/20',
        tweet: {
          text: 'a painting',
          handle: 'jack',
          photos: [
            'https://pbs.twimg.com/media/HSM8uTCXgAASDAH.jpg?name=orig',
            'not-a-url',
          ],
        },
      },
    ])
    expect(links[0].tweet?.photos).toEqual([
      'https://pbs.twimg.com/media/HSM8uTCXgAASDAH.jpg?name=orig',
    ])
  })

  it('keeps a native tweet poster on the extract', () => {
    const links = parseOldeLinks([
      {
        url: 'https://x.com/jack/status/20',
        tweet: {
          text: 'clip',
          handle: 'jack',
          video: 'https://video.twimg.com/amplify_video/1/vid/1280x720/hi.mp4',
          poster: 'https://pbs.twimg.com/amplify_video_thumb/1/img/x.jpg',
        },
      },
    ])
    expect(links[0].tweet?.poster).toBe('https://pbs.twimg.com/amplify_video_thumb/1/img/x.jpg')
  })

  it('keeps a page caption extract and drops empty ones', () => {
    const links = parseOldeLinks([
      {
        url: 'https://blog.pieratt.com/post/34710185590',
        page: { text: 'In honor of Sandy, two waves that are not waves.' },
      },
      { url: 'https://blog.example.com/post/1', page: { text: '  ' } },
    ])
    expect(links[0].page).toEqual({ text: 'In honor of Sandy, two waves that are not waves.' })
    expect(links[1].page).toBeUndefined()
  })

  it('keeps a chat extract and drops malformed ones', () => {
    const links = parseOldeLinks([
      {
        url: 'https://chatgpt.com/share/abc',
        chat: {
          question: 'What did Leibniz believe?',
          answer: 'Leibniz was a sincere Christian.',
          model: 'ChatGPT',
          title: 'Leibniz Religious Beliefs',
        },
      },
      { url: 'https://claude.ai/share/def', chat: { question: 'Hi', answer: '' } },
    ])
    expect(links[0].chat).toEqual({
      question: 'What did Leibniz believe?',
      answer: 'Leibniz was a sincere Christian.',
      model: 'ChatGPT',
      title: 'Leibniz Religious Beliefs',
    })
    expect(links[1].chat).toBeUndefined()
  })

  it('keeps a long picture gallery instead of clipping at 32', () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({
      url: `https://res.cloudinary.com/demo/image/upload/pic-${i}.jpg`,
      host: 'res.cloudinary.com',
      kind: 'card',
    }))
    expect(parseOldeLinks(rows)).toHaveLength(40)
  })
})

describe('kind sniff', () => {
  it('files a tweet that carries a youtube embed under video', () => {
    const links = [
      { url: 'https://youtube.com/watch?v=abcdefghijk', host: 'youtube.com', kind: 'card' },
      { url: 'https://twitter.com/jack/status/20', host: 'twitter.com', kind: 'card' },
    ]
    expect(oldeKind({ links })).toBe('video')
  })

  it('keeps a tweet that carries other media on x', () => {
    const links = [
      { url: 'https://open.spotify.com/track/abc', host: 'open.spotify.com', kind: 'card' },
      { url: 'https://twitter.com/jack/status/20', host: 'twitter.com', kind: 'card' },
    ]
    expect(oldeKind({ links })).toBe('tweets')
  })

  it('files a bare x profile under x users and keeps statuses on tweets', () => {
    expect(oldeKind({ links: [{ url: 'https://x.com/Plinz', host: 'x.com', kind: 'card' }] })).toBe('xusers')
    expect(oldeKind({ links: [{ url: 'https://twitter.com/GENIC0N', host: 'twitter.com', kind: 'card' }] })).toBe('xusers')
    expect(oldeKind({ links: [{ url: 'https://x.com/gptbrooke?s=20', host: 'x.com', kind: 'card' }] })).toBe('xusers')
    expect(oldeKind({ links: [{ url: 'https://x.com/jack/status/20', host: 'x.com', kind: 'card' }] })).toBe('tweets')
    expect(oldeKind({ links: [{ url: 'https://x.com/home', host: 'x.com', kind: 'card' }] })).toBe('tweets')
    expect(oldeKind({ links: [{ url: 'https://x.com/search', host: 'x.com', kind: 'card' }] })).toBe('tweets')
  })

  it('files a tumblr blog under tumblr and leaves a post alone', () => {
    expect(oldeTumblrBlog('https://fuckyeahanarchistposters.tumblr.com/')).toBe('fuckyeahanarchistposters')
    expect(oldeTumblrBlog('https://thefugitivesaint.tumblr.com/archive')).toBe('thefugitivesaint')
    expect(oldeTumblrBlog('https://pinktwinklebear.tumblr.com/post/12345678901')).toBeNull()
    expect(oldeKind({
      links: [{ url: 'https://pinktwinklebear.tumblr.com/archive', host: 'pinktwinklebear.tumblr.com', kind: 'card' }],
    })).toBe('tumblr')
  })

  it('files a chatgpt or claude share under chat, ahead of words', () => {
    expect(
      oldeKind({
        links: [{ url: 'https://chatgpt.com/share/6a9c2de1-f040-83e9-96e6-71fc92c9bf5a', host: 'chatgpt.com', kind: 'card' }],
      }),
    ).toBe('chat')
    expect(
      oldeKind({
        links: [{ url: 'https://claude.ai/share/abc', host: 'claude.ai', kind: 'card' }],
      }),
    ).toBe('chat')
    expect(
      oldeKind({
        links: [{ url: 'https://chat.com/share/abc', host: 'chat.com', kind: 'card' }],
      }),
    ).toBe('chat')
  })

  it('files a .pdf or arxiv link under pdf', () => {
    expect(oldeKind({ links: [{ url: 'https://example.com/paper.pdf', host: 'example.com', kind: 'card' }] })).toBe(
      'pdf',
    )
    expect(oldeKind({ links: [{ url: 'https://arxiv.org/pdf/1706.03762', host: 'arxiv.org', kind: 'card' }] })).toBe(
      'pdf',
    )
  })

  it('builds the spotify oembed cover url', () => {
    expect(oldeSpotifyOembedUrl('https://open.spotify.com/track/abc')).toBe(
      'https://open.spotify.com/oembed?url=https%3A%2F%2Fopen.spotify.com%2Ftrack%2Fabc',
    )
    expect(oldeSpotifyOembedUrl('https://example.com/x')).toBeNull()
    expect(oldeSpotifyArtwork({ image: ' https://i.scdn.co/image/ab ' })).toBe(
      'https://i.scdn.co/image/ab',
    )
    expect(oldeSpotifyArtwork({ image: null })).toBeNull()
    expect(oldeSpotifyDisplayTitle('Spotify')).toBe('')
    expect(oldeSpotifyDisplayTitle('Spotify - Web Player')).toBe('')
    expect(oldeSpotifyDisplayTitle('How to Operate With a Blown Mind | Spotify')).toBe(
      'How to Operate With a Blown Mind',
    )
    expect(oldeSpotifyDisplayTitle('Flecks')).toBe('Flecks')
  })

  it('prefers a stored YouTube still, then maxres, then hq', () => {
    const watch = 'https://www.youtube.com/watch?v=abcdefghijk'
    expect(oldeYoutubeVideoId(watch)).toBe('abcdefghijk')
    expect(oldeYoutubeVideoId('https://youtu.be/abcdefghijk')).toBe('abcdefghijk')
    expect(oldeYoutubePoster(watch, { image: ' https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg ' })).toBe(
      'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg',
    )
    expect(oldeYoutubePoster(watch, { image: null })).toBe(
      'https://i.ytimg.com/vi/abcdefghijk/maxresdefault.jpg',
    )
    expect(oldeYoutubePosterFallback(watch)).toBe(
      'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg',
    )
    expect(oldeYoutubePoster('https://example.com/x', { image: null })).toBeNull()
  })

  it('files spotify under music and youtube under video', () => {
    expect(isOldeSpotifyUrl('https://open.spotify.com/track/abc')).toBe(true)
    expect(oldeKind({ links: [{ url: 'https://open.spotify.com/track/abc', host: 'open.spotify.com', kind: 'card' }] })).toBe(
      'music',
    )
    expect(isOldeYoutubeUrl('https://www.youtube.com/watch?v=abc123')).toBe(true)
    expect(oldeKind({ links: [{ url: 'https://youtu.be/abcdefghijk', host: 'youtu.be', kind: 'card' }] })).toBe('video')
    expect(oldeYoutubeVideoId('https://youtube.com/watch?v=ik-yqu…')).toBeNull()
    expect(oldeKind({ links: [{ url: 'https://youtube.com/watch?v=ik-yqu…', host: 'youtube.com', kind: 'embed' }] })).toBe('websites')
  })

  it('files amazon and instagram under their own desks', () => {
    expect(isOldeAmazonUrl('https://www.amazon.com/dp/B00TEST')).toBe(true)
    expect(isOldeAmazonUrl('https://amzn.to/abc')).toBe(true)
    expect(isOldeAmazonUrl('https://www.amazon.co.uk/dp/B00TEST')).toBe(true)
    expect(oldeKind({ links: [{ url: 'https://www.amazon.com/dp/B00TEST', host: 'amazon.com', kind: 'card' }] })).toBe(
      'amazon',
    )
    expect(isOldeInstagramUrl('https://www.instagram.com/p/abc/')).toBe(true)
    expect(oldeInstagramHandle('https://www.instagram.com/nigo/p/abc123xyz/')).toBe('nigo')
    expect(oldeInstagramHandle('https://www.instagram.com/p/abc123xyz/')).toBe('')
    expect(oldeInstagramUsername('nigo.world')).toBe('nigo.world')
    expect(oldeKind({ links: [{ url: 'https://www.instagram.com/p/abc/', host: 'instagram.com', kind: 'card' }] })).toBe(
      'instagram',
    )
    expect(oldeKind({
      imageUrl: 'https://res.cloudinary.com/x/pic.webp',
      links: [{ url: 'https://www.instagram.com/p/DB2TedeNvJA/?img_index=1', host: 'instagram.com', kind: 'card' }],
    })).toBe('instagram')
  })

  it('keeps native tweet video on x and instagram reels on instagram', () => {
    expect(oldeKind({
      links: [{
        url: 'https://x.com/a/status/9',
        host: 'x.com',
        kind: 'card',
        tweet: {
          text: 'clip',
          name: 'A',
          handle: 'a',
          avatar: null,
          video: 'https://video.twimg.com/ext_tw_video/1/pu/vid/720x720/x.mp4',
        },
      }],
    })).toBe('tweets')
    expect(oldeKind({
      links: [{ url: 'https://www.instagram.com/reel/abc123xyz/', host: 'instagram.com', kind: 'card' }],
    })).toBe('instagram')
    expect(oldeKind({
      kind: 'video',
      links: [{ url: 'https://www.instagram.com/reel/abc123xyz/', host: 'instagram.com', kind: 'card' }],
    })).toBe('instagram')
    expect(oldeKind({
      links: [{ url: 'https://www.instagram.com/p/abc/', host: 'instagram.com', kind: 'card' }],
    })).toBe('instagram')
  })

  it('keeps a stored video kind on a native tweet on x', () => {
    expect(oldeKind({
      kind: 'video',
      links: [{
        url: 'https://x.com/a/status/9',
        host: 'x.com',
        kind: 'card',
        tweet: {
          text: 'clip',
          name: 'A',
          handle: 'a',
          avatar: null,
          video: 'https://video.twimg.com/ext_tw_video/1/pu/vid/720x720/x.mp4',
        },
      }],
    })).toBe('tweets')
  })

  it('keeps mixed tweet photo+video on x, not youtube', () => {
    expect(oldeKind({
      links: [{
        url: 'https://x.com/a/status/9',
        host: 'x.com',
        kind: 'card',
        tweet: {
          text: 'clip',
          name: 'A',
          handle: 'a',
          avatar: null,
          photos: ['https://pbs.twimg.com/media/abc.jpg'],
          video: 'https://video.twimg.com/ext_tw_video/1/pu/vid/720x720/x.mp4',
        },
      }],
    })).toBe('tweets')
  })

  it('files wikipedia on its own desk and every other page under websites', () => {
    expect(isOldeWikipediaUrl('https://en.wikipedia.org/wiki/Folder')).toBe(true)
    expect(isOldeWikipediaUrl('https://fr.wikipedia.org/wiki/Dossier')).toBe(true)
    expect(isOldeWikipediaUrl('https://en.wikipedia.org/wiki/Special:Search')).toBe(true)
    expect(isOldeWikipediaUrl('https://en.wiktionary.org/wiki/Folder')).toBe(false)
    expect(oldeKind({ links: [{ url: 'https://en.wikipedia.org/wiki/Folder', host: 'en.wikipedia.org', kind: 'card' }] })).toBe(
      'wikipedia',
    )
    expect(oldeWikipediaTitle({
      url: 'https://en.wikipedia.org/wiki/Wave_Rock',
      title: 'Wave Rock - Wikipedia',
    })).toBe('Wave Rock')
    expect(oldeWikipediaTitle({ url: 'https://en.wikipedia.org/wiki/Wave_Rock' })).toBe('Wave Rock')
    expect(oldeWebsiteTitle({
      url: 'https://example.com/essay',
      title: 'A long essay',
    })).toBe('A long essay')
    expect(oldeWebsiteTitle({ url: 'https://example.com/essay' })).toBe('example.com')
    expect(oldeCardUrlLabel('https://www.chat.com/share/aefasfe-long-id')).toBe('chat.com/share/aefasfe-l…')
    expect(oldeCardUrlLabel('https://en.wikipedia.org/wiki/Aphex_Twin')).toBe('en.wikipedia.org/wiki/Ap…')
    expect(oldeCardUrlLabel('https://chatgpt.com/share/abc')).toBe('chatgpt.com/share/abc')
    expect(oldeKind({ links: [{ url: 'https://artist.bandcamp.com/album/x', host: 'artist.bandcamp.com', kind: 'card' }] })).toBe(
      'websites',
    )
    expect(oldeKind({ links: [{ url: 'https://vimeo.com/123', host: 'vimeo.com', kind: 'card' }] })).toBe('websites')
    expect(oldeKind({ links: [{ url: 'https://example.com/essay', host: 'example.com', kind: 'card' }] })).toBe('websites')
    expect(oldeKind({ links: [{ url: 'https://vvorldwide.com/#swu-fm', host: 'vvorldwide.com', kind: 'card' }] })).toBe('radio')
    expect(oldeKind({
      imageUrl: 'https://res.cloudinary.com/x/cover.jpg',
      links: [{ url: 'https://example.com/essay', host: 'example.com', kind: 'card' }],
    })).toBe('websites')
    expect(isOldeGifUrl('https://cdn.example/loop.gif')).toBe(true)
    expect(oldeKind({ links: [{ url: 'https://cdn.example/loop.gif', host: 'cdn.example', kind: 'card' }] })).toBe('gif')
    expect(oldeKind({ imageUrl: 'https://cdn.example/photo.jpg' })).toBe('images')
    expect(oldeDockKindOrder({ tweets: 2, pdf: 0, gif: 0, websites: 0, wikipedia: 0, images: 3 })).toEqual([
      'tweets',
      'instagram',
      'music',
      'video',
      'amazon',
      'tumblr',
      'xusers',
      'chat',
      'wikipedia',
      'images',
      'websites',
      'radio',
      'pdf',
      'gif',
    ])
    expect(oldeDockKindOrder({ radio: 4, tweets: 0 })).toEqual(oldeDockKindOrder({}))
    expect(oldeDockKindOrder({}, { music: 30, tweets: 10, amazon: 40 })).toEqual([
      'amazon',
      'music',
      'tweets',
      'instagram',
      'video',
      'tumblr',
      'xusers',
      'chat',
      'wikipedia',
      'images',
      'websites',
      'radio',
      'pdf',
      'gif',
    ])
    expect(oldeDockKindOrder({}, { gif: 5, tweets: 5 })).toEqual([
      'tweets',
      'gif',
      'instagram',
      'music',
      'video',
      'amazon',
      'tumblr',
      'xusers',
      'chat',
      'wikipedia',
      'images',
      'websites',
      'radio',
      'pdf',
    ])
  })

  it('files only explicit jpg, jpeg, png, and gif file URLs on the picture desks', () => {
    expect(isOldeExplicitRasterUrl('https://example.com/photo.jpg')).toBe(true)
    expect(isOldeExplicitRasterUrl('https://example.com/photo.jpeg?w=800')).toBe(true)
    expect(isOldeExplicitRasterUrl('https://example.com/shot.PNG')).toBe(true)
    expect(isOldeExplicitRasterUrl('https://cdn.example/loop.gif')).toBe(true)
    expect(isOldeExplicitRasterUrl('https://res.cloudinary.com/x/pic.webp')).toBe(false)
    expect(isOldeExplicitRasterUrl('https://pbs.twimg.com/media/abc?format=jpg&name=large')).toBe(false)
    expect(isOldeExplicitRasterUrl('https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/abc')).toBe(false)
    expect(isOldeExplicitRasterUrl('https://res.cloudinary.com/dtccopacz/image/upload/v1/wvrld/oldetech/abc.jpg')).toBe(false)
    expect(isOldeExplicitRasterUrl('https://64.media.tumblr.com/abc/tumblr_x_1280.jpg')).toBe(false)
    expect(oldeKind({ imageUrl: 'https://cdn.example/photo.jpg' })).toBe('images')
    expect(oldeKind({
      imageUrl: 'https://res.cloudinary.com/dtccopacz/image/upload/v1/wvrld/oldetech/abc.jpg',
    })).toBe('words')
    expect(oldeKind({
      imageUrl: 'https://res.cloudinary.com/dtccopacz/image/upload/v1/wvrld/oldetech/abc.jpg',
      links: [{
        url: 'https://res.cloudinary.com/dtccopacz/image/upload/v1/wvrld/oldetech/abc.jpg',
        host: 'res.cloudinary.com',
        kind: 'card',
        source: 'https://www.domain.com/imagename.jpg',
      }],
    })).toBe('images')
    expect(oldeKind({ links: [{ url: 'https://example.com/photo.png', host: 'example.com', kind: 'card' }] })).toBe(
      'images',
    )
    expect(oldeKind({ imageUrl: 'https://res.cloudinary.com/x/pic.webp' })).toBe('words')
    expect(oldeKind({
      kind: 'images',
      imageUrl: 'https://res.cloudinary.com/x/pic.webp',
    })).toBe('words')
    expect(oldeKind({
      links: [{ url: 'https://pbs.twimg.com/media/abc?format=jpg', host: 'pbs.twimg.com', kind: 'card' }],
    })).toBe('words')
    expect(oldeKind({
      links: [{ url: 'https://pbs.twimg.com/media/abc?format=gif', host: 'pbs.twimg.com', kind: 'card' }],
    })).toBe('words')
  })

  it('keeps a text-only note under words', () => {
    expect(oldeKind({ links: [] })).toBe('words')
    expect(oldeKind({})).toBe('words')
  })
})

describe('oldeQuoteIsVisual', () => {
  it('keeps pictures, players, and tweet stills; drops quotes and text tweets', () => {
    expect(oldeQuoteIsVisual({ text: 'A quoted passage.' })).toBe(false)
    expect(oldeQuoteIsVisual({
      links: [{
        url: 'https://x.com/a/status/1',
        host: 'x.com',
        kind: 'card',
        tweet: { text: 'just words', name: 'A', handle: 'a', avatar: null },
      }],
    })).toBe(false)
    expect(oldeQuoteIsVisual({ imageUrl: 'https://example.com/photo.jpg' })).toBe(true)
    expect(oldeQuoteIsVisual({
      links: [{ url: 'https://youtu.be/abcdefghijk', host: 'youtu.be', kind: 'embed' }],
    })).toBe(true)
    expect(oldeQuoteIsVisual({
      links: [{
        url: 'https://x.com/a/status/2',
        host: 'x.com',
        kind: 'card',
        tweet: {
          text: 'art',
          name: 'A',
          handle: 'a',
          avatar: null,
          photos: ['https://pbs.twimg.com/media/ABC.jpg'],
        },
      }],
    })).toBe(true)
  })
})

describe('oldeQuoteIsMosaicVisual', () => {
  it('keeps platform media and drops standalone jpg / tumblr pictures', () => {
    expect(oldeQuoteIsMosaicVisual({ imageUrl: 'https://64.media.tumblr.com/abc/tumblr_x_640.png' })).toBe(false)
    expect(oldeQuoteIsMosaicVisual({ imageUrl: 'https://example.com/photo.jpg' })).toBe(false)
    expect(oldeQuoteIsMosaicVisual({
      links: [{ url: 'https://youtu.be/abcdefghijk', host: 'youtu.be', kind: 'embed' }],
    })).toBe(true)
    expect(oldeQuoteIsMosaicVisual({
      links: [{ url: 'https://www.instagram.com/p/abc/', host: 'instagram.com', kind: 'card' }],
    })).toBe(true)
    expect(oldeQuoteIsMosaicVisual({
      links: [{ url: 'https://open.spotify.com/track/abc', host: 'open.spotify.com', kind: 'embed' }],
    })).toBe(true)
    expect(oldeQuoteIsMosaicVisual({
      links: [{
        url: 'https://x.com/a/status/2',
        host: 'x.com',
        kind: 'card',
        tweet: {
          text: 'art',
          name: 'A',
          handle: 'a',
          avatar: null,
          photos: ['https://pbs.twimg.com/media/ABC.jpg'],
        },
      }],
    })).toBe(true)
  })
})

describe('oldeQuoteSocialSource', () => {
  it('reads the twitter, instagram, spotify, or youtube account, not a derived author', () => {
    expect(oldeQuoteSocialSource({
      links: [{
        url: 'https://x.com/meodai/status/1',
        host: 'x.com',
        kind: 'card',
        tweet: {
          text: 'art',
          name: 'David Aerne',
          handle: 'meodai',
          avatar: 'https://img.example/meodai.jpg',
        },
      }],
    })).toEqual({
      slug: 'meodai',
      name: '@meodai',
      face: 'https://img.example/meodai.jpg',
      alias: 'David Aerne',
    })
    expect(oldeQuoteSocialSource({
      links: [{
        url: 'https://x.com/meodai/status/1',
        host: 'x.com',
        kind: 'card',
        tweet: {
          text: 'art',
          name: 'David Aerne',
          handle: 'meodai',
        },
      }],
    })).toEqual({
      slug: 'meodai',
      name: '@meodai',
      face: '',
      alias: 'David Aerne',
    })
    expect(oldeQuoteSocialSource({
      links: [{
        url: 'https://open.spotify.com/track/abc',
        host: 'open.spotify.com',
        kind: 'embed',
        title: 'Come To Daddy',
        creator: 'Aphex Twin',
      }],
    })).toMatchObject({ slug: 'aphex-twin', name: 'Aphex Twin' })
    expect(oldeQuoteSocialSource({
      links: [{
        url: 'https://open.spotify.com/track/abc',
        host: 'open.spotify.com',
        kind: 'embed',
        title: 'Spotify',
      }],
    })).toBeNull()
    expect(oldeQuoteSocialSource({
      links: [{ url: 'https://www.instagram.com/nigo/p/abc123xyz/', host: 'instagram.com', kind: 'card' }],
    })).toMatchObject({ slug: 'nigo', name: '@nigo', face: '' })
    expect(oldeQuoteSocialSource({
      links: [{
        url: 'https://www.instagram.com/p/abc123xyz/',
        host: 'instagram.com',
        kind: 'card',
        instagram: {
          handle: 'nigo',
          name: 'NIGO',
          avatar: 'https://res.cloudinary.com/wvrld/image/upload/wvrld/oldetech/face.jpg',
        },
      }],
    })).toEqual({
      slug: 'nigo',
      name: '@nigo',
      face: 'https://res.cloudinary.com/wvrld/image/upload/wvrld/oldetech/face.jpg',
    })
    expect(oldeQuoteSocialSource({
      links: [{ url: 'https://www.instagram.com/p/abc123xyz/', host: 'instagram.com', kind: 'card' }],
    })).toMatchObject({ slug: 'instagram', name: 'instagram', face: '' })
    expect(oldeQuoteSocialSource({ imageUrl: 'https://example.com/photo.jpg' })).toBeNull()
    expect(oldeQuoteSocialSource({
      links: [{
        url: 'https://www.youtube.com/watch?v=abc',
        host: 'youtube.com',
        kind: 'embed',
        title: 'Come To Daddy',
        creator: 'Aphex Twin',
        image: 'https://i.ytimg.com/vi/abc/hqdefault.jpg',
      }],
    })).toEqual({
      slug: 'aphex-twin',
      name: 'Aphex Twin',
      face: oldeFaviconSrc('https://www.youtube.com', 64),
    })
  })

  it('does not treat the permalink still as an instagram face', () => {
    expect(oldeQuoteSocialSource({
      links: [{
        url: 'https://www.instagram.com/p/abc123xyz/',
        host: 'instagram.com',
        kind: 'card',
        image: 'https://res.cloudinary.com/wvrld/image/upload/wvrld/oldetech/still.jpg',
      }],
    })).toMatchObject({ face: '' })
  })
})

describe('oldeQuoteSourceCredit', () => {
  it('credits a kindle highlight to its author on the amazon desk', () => {
    expect(oldeQuoteSourceCredit({
      kind: 'words',
      author: { name: 'Annie Dillard', slug: 'annie-dillard', imageUrl: 'https://img.example/a.jpg' },
    })).toEqual({
      slug: 'annie-dillard',
      name: 'Annie Dillard',
      face: 'https://img.example/a.jpg',
      desk: 'amazon',
    })
  })

  it('credits a page to its author, and leaves an unauthored page alone', () => {
    expect(oldeQuoteSourceCredit({
      kind: 'websites',
      author: { name: 'Albert Bierstadt', slug: 'albert-bierstadt', imageUrl: '' },
      links: [{ url: 'https://blog.pieratt.com/a', host: 'blog.pieratt.com', kind: 'card', title: 'Study' }],
    })).toMatchObject({ slug: 'albert-bierstadt', desk: 'websites' })
    expect(oldeQuoteSourceCredit({
      kind: 'wikipedia',
      links: [{ url: 'https://en.wikipedia.org/wiki/Aphex_Twin', host: 'en.wikipedia.org', kind: 'card', title: 'Aphex Twin' }],
    })).toBeNull()
  })

  it('credits a shared YouTube clip to the channel, not the X account', () => {
    expect(oldeQuoteSourceCredit({
      links: [{
        url: 'https://x.com/Allan/status/1',
        host: 'x.com',
        kind: 'card',
        title: 'Allan (@Allan) on X',
        tweet: { text: 'watch', name: 'Allan', handle: 'Allan', avatar: '' },
      }, {
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        host: 'youtube.com',
        kind: 'embed',
        title: 'Human Behaviour',
        creator: 'björk',
      }],
    })).toMatchObject({ name: 'björk', desk: 'video' })
  })

  it('credits a tweet to the account, not a derived author', () => {
    expect(oldeQuoteSourceCredit({
      kind: 'tweets',
      author: { name: 'Annie Dillard', slug: 'annie-dillard' },
      links: [{
        url: 'https://x.com/meodai/status/1',
        host: 'x.com',
        kind: 'card',
        tweet: { text: 'art', name: 'David', handle: 'meodai', avatar: 'https://img.example/m.jpg' },
      }],
    })).toMatchObject({ slug: 'meodai', desk: 'tweets' })
  })
})

describe('applyOldeInstagramStill', () => {
  it('stamps a mirrored still onto the matching permalink', () => {
    const links = parseOldeLinks([{
      url: 'https://www.instagram.com/p/abc123xyz/',
      host: 'instagram.com',
      kind: 'card',
    }])
    const next = applyOldeInstagramStill(
      links,
      'https://www.instagram.com/p/abc123xyz/',
      'https://res.cloudinary.com/wvrld/image/upload/wvrld/oldetech/still.jpg',
    )
    expect(next[0].image).toBe(
      'https://res.cloudinary.com/wvrld/image/upload/wvrld/oldetech/still.jpg',
    )
    expect(applyOldeInstagramStill(
      next,
      'https://www.instagram.com/p/abc123xyz/',
      'https://res.cloudinary.com/wvrld/image/upload/wvrld/oldetech/other.jpg',
    )).toBe(next)
  })
})

describe('oldeInstagramStillHref', () => {
  it('builds the remirror path for a quote id', () => {
    expect(oldeInstagramStillHref(333)).toBe('/api/quotes/instagram-still?id=333')
    expect(oldeInstagramStillHref('12')).toBe('/api/quotes/instagram-still?id=12')
    expect(oldeInstagramStillHref(0)).toBeNull()
  })
})

describe('applyOldeInstagramExtract', () => {
  it('stamps a fetched account face onto the matching permalink', () => {
    const links = parseOldeLinks([{
      url: 'https://www.instagram.com/p/abc123xyz/',
      host: 'instagram.com',
      kind: 'card',
    }])
    const next = applyOldeInstagramExtract(links, 'https://www.instagram.com/p/abc123xyz/', {
      handle: 'nigo',
      name: 'NIGO',
      avatar: 'https://res.cloudinary.com/wvrld/image/upload/wvrld/oldetech/face.jpg',
    })
    expect(next[0].instagram).toEqual({
      handle: 'nigo',
      name: 'NIGO',
      avatar: 'https://res.cloudinary.com/wvrld/image/upload/wvrld/oldetech/face.jpg',
    })
    expect(applyOldeInstagramExtract(next, 'https://www.instagram.com/p/abc123xyz/', {
      handle: 'other',
      name: 'Other',
      avatar: 'https://res.cloudinary.com/wvrld/image/upload/wvrld/oldetech/other.jpg',
    })).toBe(next)
  })
})

describe('oldeQuoteInstagramHealLink', () => {
  it('returns the permalink that still needs an account face', () => {
    expect(oldeQuoteInstagramHealLink({
      links: [{ url: 'https://www.instagram.com/p/abc123xyz/', host: 'instagram.com', kind: 'card' }],
    })?.url).toBe('https://www.instagram.com/p/abc123xyz/')
    expect(oldeQuoteInstagramHealLink({
      links: [{
        url: 'https://www.instagram.com/p/abc123xyz/',
        host: 'instagram.com',
        kind: 'card',
        instagram: {
          handle: 'nigo',
          name: 'NIGO',
          avatar: 'https://res.cloudinary.com/wvrld/image/upload/wvrld/oldetech/face.jpg',
        },
      }],
    })).toBeNull()
  })
})

describe('oldeTweetId', () => {
  it('pulls the status id from x.com and twitter.com urls', () => {
    expect(oldeTweetId('https://x.com/jack/status/20')).toBe('20')
    expect(oldeTweetId('https://twitter.com/jack/statuses/20?s=46')).toBe('20')
    expect(oldeTweetId('https://x.com/jack')).toBeNull()
    expect(oldeTweetId('https://example.com/status/20')).toBeNull()
  })
})

describe('oldeTweetPhotoUrls', () => {
  it('collects gallery stills and skips video thumbs', () => {
    expect(oldeTweetPhotoKey('https://pbs.twimg.com/media/ABC?format=jpg&name=small')).toBe('tw:ABC')
    expect(oldeTweetPhotoUrl('https://pbs.twimg.com/media/ABC?format=jpg&name=large')).toBe(
      'https://pbs.twimg.com/media/ABC?format=jpg&name=orig',
    )
    expect(
      oldeTweetPhotoUrls({
        mediaDetails: [
          { type: 'photo', media_url_https: 'https://pbs.twimg.com/media/AAA?format=jpg&name=small' },
          { type: 'photo', media_url_https: 'https://pbs.twimg.com/media/BBB.jpg' },
          { type: 'video', media_url_https: 'https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/x.jpg' },
        ],
      }),
    ).toEqual([
      'https://pbs.twimg.com/media/AAA?format=jpg&name=orig',
      'https://pbs.twimg.com/media/BBB.jpg?name=orig',
    ])
    expect(
      oldeTweetPhotoUrls({
        photos: [{ url: 'https://pbs.twimg.com/media/HSM8uTCXgAASDAH.jpg' }],
      }),
    ).toEqual(['https://pbs.twimg.com/media/HSM8uTCXgAASDAH.jpg?name=orig'])
    expect(
      oldeTweetPhotoUrls({
        mediaDetails: [
          { type: 'photo', media_url_https: 'https://pbs.twimg.com/media/PARENT.jpg' },
        ],
        quoted_tweet: {
          mediaDetails: [
            { type: 'photo', media_url_https: 'https://pbs.twimg.com/media/QUOTED.jpg' },
            { type: 'video', media_url_https: 'https://pbs.twimg.com/amplify_video_thumb/1/img/x.jpg' },
          ],
        },
      }),
    ).toEqual([
      'https://pbs.twimg.com/media/PARENT.jpg?name=orig',
      'https://pbs.twimg.com/media/QUOTED.jpg?name=orig',
    ])
  })
})

describe('oldeTweetVideoPosterUrls', () => {
  it('lifts video thumbs that photo collection skips', () => {
    expect(
      oldeTweetVideoPosterUrls({
        mediaDetails: [
          { type: 'photo', media_url_https: 'https://pbs.twimg.com/media/AAA.jpg' },
          { type: 'video', media_url_https: 'https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/x.jpg' },
        ],
      }),
    ).toEqual(['https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/x.jpg'])
  })

  it('reads a quoted clip poster', () => {
    expect(
      oldeTweetVideoPosterUrls({
        quoted_tweet: {
          mediaDetails: [
            { type: 'video', media_url_https: 'https://pbs.twimg.com/amplify_video_thumb/1/img/x.jpg' },
          ],
        },
      }),
    ).toEqual(['https://pbs.twimg.com/amplify_video_thumb/1/img/x.jpg'])
  })

  it('uses photos, then poster, then the OG image as the tile face', () => {
    const tweet = {
      text: 'clip',
      handle: 'jack',
      name: 'jack',
      avatar: null as string | null,
      video: 'https://video.twimg.com/amplify_video/1/vid/1280x720/hi.mp4',
      poster: 'https://pbs.twimg.com/amplify_video_thumb/1/img/x.jpg',
    }
    expect(
      oldeTweetFaceStills({
        url: 'https://x.com/jack/status/20',
        host: 'x.com',
        kind: 'card',
        title: null,
        description: null,
        image: 'https://example.com/og.jpg',
        tweet: { ...tweet, photos: ['https://pbs.twimg.com/media/AAA.jpg?name=orig'] },
      }),
    ).toEqual(['https://pbs.twimg.com/media/AAA.jpg?name=orig'])
    expect(
      oldeTweetFaceStills({
        url: 'https://x.com/jack/status/20',
        host: 'x.com',
        kind: 'card',
        title: null,
        description: null,
        image: 'https://example.com/og.jpg',
        tweet,
      }),
    ).toEqual(['https://pbs.twimg.com/amplify_video_thumb/1/img/x.jpg'])
    const stamped = applyOldeTweetPoster(
      [{
        url: 'https://x.com/jack/status/20',
        host: 'x.com',
        kind: 'card',
        title: null,
        description: null,
        image: null,
        tweet: { ...tweet, poster: undefined },
      }],
      'https://x.com/jack/status/20',
      'https://res.cloudinary.com/wvrld/image/upload/x.jpg',
    )
    expect(stamped[0].tweet?.poster).toBe('https://res.cloudinary.com/wvrld/image/upload/x.jpg')
    expect(stamped[0].image).toBe('https://res.cloudinary.com/wvrld/image/upload/x.jpg')
  })
})

describe('oldeTweetOutboundUrls', () => {
  it('lifts a youtube card and expanded t.co destination off syndication json', () => {
    expect(
      oldeTweetOutboundUrls({
        text: 'A thought https://t.co/abc',
        entities: {
          urls: [
            {
              url: 'https://t.co/abc',
              expanded_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
              display_url: 'youtu.be/dQw4w9WgXcQ',
            },
          ],
        },
        card: {
          url: 'https://t.co/abc',
          binding_values: {
            player_url: {
              string_value: 'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1',
            },
          },
        },
      }),
    ).toEqual(['https://www.youtube.com/watch?v=dQw4w9WgXcQ'])
  })

  it('ignores twitter permalinks and t.co wrappers', () => {
    expect(
      oldeTweetOutboundUrls({
        entities: {
          urls: [
            { expanded_url: 'https://x.com/Futurhythm/status/1897538920402890752' },
            { expanded_url: 'https://t.co/abc' },
          ],
        },
      }),
    ).toEqual([])
  })

  it('walks a quoted tweet for attached media', () => {
    expect(
      oldeTweetOutboundUrls({
        quoted_tweet: {
          entities: {
            urls: [{ expanded_url: 'https://open.spotify.com/track/abc12345678' }],
          },
        },
      }),
    ).toEqual(['https://open.spotify.com/track/abc12345678'])
  })

  it('drops a truncated youtube display url and keeps the real watch link', () => {
    expect(
      oldeTweetOutboundUrls({
        entities: {
          urls: [
            {
              expanded_url: 'https://www.youtube.com/watch?v=ik-yquXDlXE',
              display_url: 'youtube.com/watch?v=ik-yqu…',
            },
          ],
        },
      }),
    ).toEqual(['https://www.youtube.com/watch?v=ik-yquXDlXE'])
  })

  it('reads a youtu.be display url out of oEmbed html', () => {
    expect(
      oldeTweetOutboundUrlsFromHtml(
        '<p>A thought <a href="https://t.co/abc">youtu.be/dQw4w9WgXcQ</a></p>',
      ),
    ).toEqual(['https://www.youtube.com/watch?v=dQw4w9WgXcQ'])
  })

  it('does not treat twitter hosts as outside links', () => {
    expect(isOldeTweetSelfUrl('https://x.com/foo/status/1')).toBe(true)
    expect(isOldeTweetSelfUrl('https://www.youtube.com/watch?v=abc')).toBe(false)
  })

  it('lifts the highest-bitrate native mp4 off syndication json', () => {
    expect(
      oldeTweetNativeVideoUrl({
        video: {
          variants: [
            { type: 'application/x-mpegURL', src: 'https://video.twimg.com/amplify_video/1/pl/clip.m3u8' },
            { type: 'video/mp4', bitrate: 256000, src: 'https://video.twimg.com/amplify_video/1/vid/480x270/lo.mp4' },
            { type: 'video/mp4', bitrate: 2176000, src: 'https://video.twimg.com/amplify_video/1/vid/1280x720/hi.mp4' },
          ],
        },
      }),
    ).toBe('https://video.twimg.com/amplify_video/1/vid/1280x720/hi.mp4')
    expect(
      oldeTweetNativeVideoUrl({
        mediaDetails: [
          {
            type: 'video',
            video_info: {
              variants: [
                { content_type: 'video/mp4', bitrate: 832000, url: 'https://video.twimg.com/ext_tw_video/2/pu/vid/640x360/mid.mp4' },
              ],
            },
          },
        ],
      }),
    ).toBe('https://video.twimg.com/ext_tw_video/2/pu/vid/640x360/mid.mp4')
    expect(oldeTweetNativeVideoUrl({ text: 'no media' })).toBeNull()
    expect(
      oldeTweetNativeVideoUrl({
        video: {
          variants: [
            { type: 'video/mp4', src: 'https://video.twimg.com/amplify_video/1/vid/avc1/480x270/lo.mp4' },
            { type: 'video/mp4', src: 'https://video.twimg.com/amplify_video/1/vid/avc1/1280x720/hi.mp4' },
          ],
        },
      }),
    ).toBe('https://video.twimg.com/amplify_video/1/vid/avc1/1280x720/hi.mp4')
    expect(isOldeTweetVideoUrl('https://video.twimg.com/amplify_video/1/vid/1280x720/hi.mp4')).toBe(true)
    expect(isOldeTweetVideoUrl('https://pbs.twimg.com/media/photo.jpg')).toBe(false)
  })
})

describe('oldeEmbedFor', () => {
  it('builds the youtube nocookie player at 16:9', () => {
    expect(oldeEmbedFor('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({
      src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
      aspect: '16 / 9',
    })
    expect(oldeEmbedFor('https://youtu.be/dQw4w9WgXcQ')?.src).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    )
    expect(oldeEmbedFor('https://youtube.com/watch?v=ik-yqu…')).toBeNull()
    expect(oldeEmbedFor('https://youtube.com/watch?v=ik-yqu%E2%80%A6')).toBeNull()
  })

  it('builds the compact spotify player with per-type heights', () => {
    expect(oldeEmbedFor('https://open.spotify.com/track/abc123DEF')).toEqual({
      src: 'https://open.spotify.com/embed/track/abc123DEF?theme=0',
      height: 152,
    })
    expect(oldeEmbedFor('https://open.spotify.com/intl-de/album/abc123DEF')?.height).toBe(352)
  })

  it('builds a cropped instagram picture-frame for posts and reels', () => {
    expect(oldeEmbedFor('https://www.instagram.com/p/DOVezM2CATB/')).toEqual({
      src: 'https://www.instagram.com/p/DOVezM2CATB/embed/?hidecaption=1',
      aspect: '3 / 4',
      frame: 'picture',
    })
    expect(oldeEmbedFor('https://www.instagram.com/p/DB2TedeNvJA/?img_index=1')).toEqual({
      src: 'https://www.instagram.com/p/DB2TedeNvJA/embed/?hidecaption=1&img_index=1',
      aspect: '3 / 4',
      frame: 'picture',
    })
    expect(oldeEmbedFor('https://www.instagram.com/reel/abc123xyz/')).toEqual({
      src: 'https://www.instagram.com/reel/abc123xyz/embed/?hidecaption=1',
      aspect: '9 / 16',
      frame: 'picture',
    })
    expect(oldeEmbedFor('https://www.instagram.com/someone/p/DOVezM2CATB/')?.src).toBe(
      'https://www.instagram.com/p/DOVezM2CATB/embed/?hidecaption=1',
    )
    expect(oldeEmbedFor('https://www.instagram.com/followsofia/')).toBeNull()
    expect(oldeInstagramShortcode('https://www.instagram.com/p/DB2TedeNvJA/?img_index=1')).toEqual({
      type: 'p',
      code: 'DB2TedeNvJA',
      index: 1,
    })
    expect(oldeInstagramPermalink('https://www.instagram.com/p/DB2TedeNvJA/?img_index=1')).toBe(
      'https://www.instagram.com/p/DB2TedeNvJA/?img_index=1',
    )
    expect(oldeInstagramMediaUrl('https://www.instagram.com/p/DB2TedeNvJA/?img_index=1')).toBe(
      'https://www.instagram.com/p/DB2TedeNvJA/media/?size=l&img_index=1',
    )
    expect(oldeInstagramMediaUrl('https://www.instagram.com/reel/abc123xyz/')).toBe(
      'https://www.instagram.com/reel/abc123xyz/media/?size=l',
    )
    expect(oldeInstagramMediaUrl('https://www.instagram.com/followsofia/')).toBeNull()
  })

  it('picks the named carousel slide, not the cover crop', () => {
    const slides = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ({
      image_versions2: {
        candidates: [
          { url: `https://scontent.cdninstagram.com/v/t51.82787-15/slide${n}.jpg?stp=dst-jpg_e35_tt6` },
          { url: `https://scontent.cdninstagram.com/v/t51.82787-15/slide${n}.jpg?stp=c0.0.100.100a_dst-jpg_e35_s640x640_tt6` },
        ],
      },
    }))
    const html = `before carousel_media":${JSON.stringify(slides)} after`
    const parsed = oldeInstagramSlidesFromHtml(html)
    expect(parsed).toHaveLength(8)
    expect(oldeInstagramSlideAt(parsed, 7)).toBe(
      'https://scontent.cdninstagram.com/v/t51.82787-15/slide7.jpg?stp=dst-jpg_e35_tt6',
    )
    expect(oldeInstagramSlideAt(parsed, 1)).toContain('slide1.jpg')
    expect(oldeInstagramSlideAt(parsed, 9)).toBeNull()
  })

  it('reads an account photo out of a profile page', () => {
    const html = '{"username":"avant.arte","profile_pic_url":"https:\\/\\/scontent.cdninstagram.com\\/v\\/t51.2885-19\\/face.jpg?stp=dst-jpg_s150x150_tt6&_nc_cat=1"}'
    expect(oldeInstagramProfilePicFromHtml(html)).toBe(
      'https://scontent.cdninstagram.com/v/t51.2885-19/face.jpg?stp=dst-jpg_s150x150_tt6&_nc_cat=1',
    )
    expect(oldeInstagramProfilePicFromHtml('profile_pic_url":"https://example.com/not-a-face.jpg"')).toBeNull()
    expect(oldeInstagramProfilePicFromHtml('no photo')).toBeNull()
  })

  it('returns no slides when the page has no carousel', () => {
    expect(oldeInstagramSlidesFromHtml('no carousel here')).toEqual([])
  })

  it('files mosaic Amazon as text notes plus amazon links', () => {
    expect(oldeMosaicFilterKinds('amazon')).toEqual(['amazon', 'words'])
    expect(oldeMosaicFilterKinds('instagram')).toEqual(['instagram'])
  })

  it('keeps mosaic text cards and drops talk with no passage', () => {
    expect(oldeQuoteHasMosaicText({ text: 'A passage.' })).toBe(true)
    expect(oldeQuoteHasMosaicText({ text: '', links: [oldePassageLink('From a link.')] })).toBe(true)
    expect(oldeQuoteHasMosaicText({ text: 'hi', replyToId: '1' })).toBe(false)
    expect(oldeQuoteHasMosaicText({ text: '', replyToId: '1' })).toBe(false)
    expect(oldeQuoteHasMosaicText({
      text: '',
      links: [{ url: 'https://www.amazon.com/Laurus/dp/B014C57RDQ', host: 'amazon.com', kind: 'card' }],
    })).toBe(true)
  })

  it('prefers a mirrored still over a signed instagram cdn url', () => {
    expect(isOldeInstagramCdnUrl('https://scontent-bos5-1.cdninstagram.com/v/t51/x.jpg')).toBe(true)
    expect(isOldeInstagramHotlink('https://scontent.xx.fbcdn.net/v/t51/x.jpg')).toBe(true)
    expect(isOldeInstagramWidgetStill('https://iframe.ly/thumbnail.jpg')).toBe(true)
    expect(isOldeInstagramWidgetStill('https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/still.jpg')).toBe(false)
    expect(oldeInstagramStill({
      imageUrl: 'https://scontent.cdninstagram.com/v/t51/x.jpg',
      links: [{
        url: 'https://www.instagram.com/p/abc/',
        host: 'instagram.com',
        kind: 'card',
        title: null,
        description: null,
        image: 'https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/still.jpg',
      }],
    })).toBe('https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/still.jpg')
    expect(oldeInstagramStill({
      imageUrl: 'https://scontent.cdninstagram.com/v/t51/x.jpg',
      links: [{
        url: 'https://www.instagram.com/p/abc/',
        host: 'instagram.com',
        kind: 'card',
        title: null,
        description: null,
        image: 'https://scontent.cdninstagram.com/v/t51/y.jpg',
      }],
    })).toBeNull()
  })

  it('has no player for plain pages or tweet links', () => {
    expect(oldeEmbedFor('https://example.com/essay')).toBeNull()
    expect(oldeEmbedFor('https://x.com/jack/status/20')).toBeNull()
  })
})

describe('quote media', () => {
  it('treats a picture as an image even if links sneak in', () => {
    expect(quoteMedia({ imageUrl: 'https://res.cloudinary.com/x/pic.jpg', links: [] })).toBe('image')
  })

  it('detects a links entry from stored json', () => {
    const quote = { imageUrl: null, links: [{ url: 'https://a.com', host: 'a.com', kind: 'card' }] }
    expect(quoteHasLinks(quote)).toBe(true)
    expect(quoteMedia(quote)).toBe('links')
  })

  it('files a gallery of image URLs as pictures even without a lead imageUrl', () => {
    expect(oldeKind({
      imageUrl: null,
      links: [
        { url: 'https://pbs.twimg.com/media/abc.png', host: 'pbs.twimg.com', kind: 'card' },
        { url: 'https://64.media.tumblr.com/a.jpg', host: '64.media.tumblr.com', kind: 'card' },
      ],
    })).toBe('words')
    expect(oldeQuotePictures({
      imageUrl: null,
      links: [
        { url: 'https://pbs.twimg.com/media/abc.png', host: 'pbs.twimg.com', kind: 'card' },
        { url: 'https://64.media.tumblr.com/a.jpg', host: '64.media.tumblr.com', kind: 'card' },
      ],
    })).toHaveLength(2)
  })
})

describe('display helpers', () => {
  it('falls back to the host when the title is missing', () => {
    expect(oldeLinkTitle({
      url: 'https://www.example.com/path',
      host: 'example.com',
      kind: 'card',
      title: null,
      description: null,
      image: null,
    })).toBe('example.com')
  })

  it('uses google s2 favicons and collapses aliases', () => {
    expect(oldeFaviconSrc('https://youtu.be/abc', 64)).toBe(
      'https://www.google.com/s2/favicons?domain=youtube.com&sz=64',
    )
    expect(oldeFaviconSrc('https://chat.com/share/abc', 64)).toBe(
      'https://www.google.com/s2/favicons?domain=chatgpt.com&sz=64',
    )
  })
})

describe('chat url sniff', () => {
  it('recognizes openai, claude, and gemini share hosts', () => {
    expect(isOldeChatUrl('https://chatgpt.com/share/6a9c2de1-f040-83e9-96e6-71fc92c9bf5a')).toBe(true)
    expect(isOldeChatUrl('https://chat.com/share/abc')).toBe(true)
    expect(isOldeChatUrl('https://claude.ai/share/abc')).toBe(true)
    expect(isOldeChatUrl('https://g.co/gemini/share/abc')).toBe(true)
    expect(isOldeChatUrl('https://g.co/something-else')).toBe(false)
    expect(isOldeChatUrl('https://example.com/share/abc')).toBe(false)
  })

  it('uses the conversation title on the chat card', () => {
    expect(isOldePrivateChatGptUrl('https://chatgpt.com/c/6ac117d9-83e8-83ea-afb2-1c403227e94d')).toBe(true)
    expect(isOldePrivateChatGptUrl('https://chatgpt.com/share/6ac12593-6b94-83e9-a47f-9f5de4d3269f')).toBe(false)
    expect(isOldePrivateChatGptUrl('https://claude.ai/chat/abc')).toBe(false)
    expect(oldeChatWindowTitle({
      url: 'https://chatgpt.com/share/abc',
      title: 'ChatGPT',
      chat: { title: 'Planning the coast road', model: 'ChatGPT' },
    })).toBe('Planning the coast road')
    expect(oldeChatWindowTitle({
      url: 'https://chatgpt.com/share/abc',
      title: 'ChatGPT - Aphex Twin Name Origins',
    })).toBe('Aphex Twin Name Origins')
    expect(oldeChatWindowTitle({
      url: 'https://chatgpt.com/c/abc',
      title: 'A long drive - ChatGPT',
    })).toBe('A long drive')
    expect(oldeChatWindowTitle({
      url: 'https://claude.ai/share/abc',
      title: 'Claude',
    })).toBe('Claude')
  })

  it('names the model from the host', () => {
    expect(oldeChatModelName('https://chatgpt.com/share/abc')).toBe('ChatGPT')
    expect(oldeChatModelName('https://claude.ai/share/abc')).toBe('Claude')
    expect(oldeChatModelName('https://gemini.google.com/share/abc')).toBe('Gemini')
  })
})

describe('mixed gallery', () => {
  const pic = 'https://res.cloudinary.com/demo/image/upload/watch'
  const video = 'https://www.youtube.com/watch?v=abcdefghijk'

  it('lists pictures, playable links, and extra text tiles in one sequence', () => {
    const links = [
      oldeImageLink('https://res.cloudinary.com/demo/image/upload/b'),
      oldeEmbedLink(video),
      oldePassageLink('A watch is a compass.', 0),
    ]
    expect(
      oldeGalleryItems({ imageUrl: pic, links }).map(item => item.type),
    ).toEqual(['image', 'image', 'embed', 'text'])
  })

  it('does not file a passage tile as .??', () => {
    expect(oldeKind({ links: [oldePassageLink('hello')] })).toBe('words')
  })

  it('keeps a tweet while swapping the player', () => {
    const tweet = {
      url: 'https://x.com/someone/status/1',
      host: 'x.com',
      kind: 'card' as const,
      title: null,
      description: null,
      image: null,
    }
    const next = mergeOldeEmbedLinks([tweet, oldeEmbedLink(video)], [
      'https://youtu.be/xyzxyzxyzxy',
    ])
    expect(next.map(link => link.url)).toEqual([tweet.url, 'https://youtu.be/xyzxyzxyzxy'])
  })

  it('files a video-plus-passage mix as video, not .??', () => {
    expect(oldeKind({ links: [oldeEmbedLink(video), oldePassageLink('hello')] })).toBe('video')
  })

  it('drops a YouTube poster still when the player link is present', () => {
    const embed = 'https://www.youtube.com/watch?v=abcdefghijk'
    const poster = 'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg'
    expect(oldeIsVideoPosterUrl(poster, [embed])).toBe(true)
    expect(oldeStripVideoPosters([poster, pic], [embed])).toEqual([pic])
  })
})
