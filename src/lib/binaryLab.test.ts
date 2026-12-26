import {
  BINARY_ALL_SIMS,
  BINARY_IMAGE_SIMS,
  BINARY_TEXT_SIMS,
  binaryAuthorCounts,
  binaryAuthorsOf,
  binaryCreatorOf,
  binaryExpandImageItems,
  binaryInstagramPictures,
  binaryInstagramPostKey,
  binaryItemFromRow,
  binaryKindOf,
  binaryKindCounts,
  binaryPassesImageGate,
  binaryPassesTextGate,
  binaryPicturesOf,
  binaryPictureKey,
  binaryRank,
  binarySelectItems,
  binarySimilarHref,
  binarySimHref,
  binarySimProduct,
  binaryCreatorHref,
  binarySimCounts,
  binarySimTheme,
  binarySimThemes,
  binarySimsFor,
  binarySourceCounts,
  binaryTwitterAvatar,
  binaryTwitterHandle,
  mergeBinaryFeedImages,
  binaryPictureColumns,
  binaryLatestPictures,
  binaryLatestPeekPosts,
  binaryMemberSimIds,
  binarySimWash,
  binarySimTag,
  isBinaryMemberFilter,
  packBinaryRows,
  packBinaryMasonry,
  binaryMasonryEmphasis,
  binarySharePlatformAvatars,
  type BinaryItem,
} from './binaryLab'
import { OLDE_SIM_WALL_IDS } from './oldeTechShared'

function item(partial: Partial<BinaryItem> & { id: number }): BinaryItem {
  return {
    url: `https://example.com/${partial.id}`,
    href: 'https://example.com',
    title: '',
    source: 'kindle',
    kind: 'words',
    author: 'Author',
    creatorSlug: 'author',
    work: 'Work',
    text: 'x'.repeat(50),
    imageUrl: '',
    pictures: [],
    avatarUrl: '',
    people: [],
    metric: {},
    psycho: {},
    slot: 'text',
    ...partial,
  }
}

describe('binary gates', () => {
  it('lets brilliant longform through the text gate and keeps look/out', () => {
    const psycho = { jung: 0.8 }
    expect(binaryPassesTextGate({ longform: 0.9, look: 0.1 }, psycho, 'x'.repeat(50))).toBe(true)
    expect(binaryPassesTextGate({ longform: 0.9, look: 0.7 }, psycho, 'x'.repeat(50))).toBe(false)
    expect(binaryPassesTextGate({ longform: 0.4 }, psycho, 'x'.repeat(50))).toBe(false)
    expect(binaryPassesTextGate({ longform: 0.9 }, psycho, 'short')).toBe(false)
    expect(binaryPassesTextGate({ longform: 0.9 }, { wintour: 0.9 }, 'x'.repeat(50))).toBe(false)
  })

  it('lets beautiful stills through the image gate and drops quote/diagram stills', () => {
    const psycho = { nigo: 0.8, punk: 0.2 }
    expect(binaryPassesImageGate({ look: 0.9, longform: 0.1 }, psycho, 'https://x/a.jpg')).toBe(true)
    expect(binaryPassesImageGate({ look: 0.9, longform: 0.6 }, psycho, 'https://x/a.jpg')).toBe(false)
    expect(binaryPassesImageGate({ look: 0.9, instructions: 0.6 }, psycho, 'https://x/a.jpg')).toBe(false)
    expect(binaryPassesImageGate({ look: 0.9 }, { jung: 0.9 }, 'https://x/a.jpg')).toBe(false)
    expect(binaryPassesImageGate({ look: 0.9 }, { punk: 0.8 }, 'https://x/a.jpg')).toBe(true)
    expect(binaryPassesImageGate({ look: 0.9 }, {}, 'https://x/a.jpg', 'instagram')).toBe(true)
    expect(binaryPassesImageGate({ look: 0.9 }, {}, 'https://x/a.jpg', 'tumblr')).toBe(true)
  })
})

describe('binaryItemFromRow', () => {
  it('reads highlight text and psycho scores from classificationData', () => {
    const item = binaryItemFromRow({
      id: 12,
      url: 'kindle://book',
      title: 'The Gift',
      image1: null,
      source: 'kindle',
      classificationData: {
        feedItem: {
          fullText: 'The only thing that makes life possible is permanent uncertainty.',
          author: 'Ursula K. Le Guin',
          title: 'The Left Hand of Darkness',
          parentUrl: 'https://amazon.com/dp/x',
        },
        classification: {
          metric: { longform: 0.9, soul: 0.7 },
          psycho: { leguin: 0.88, jung: 0.4 },
        },
      },
    })
    expect(item?.text).toContain('permanent uncertainty')
    expect(item?.author).toBe('Ursula K. Le Guin')
    expect(item?.creatorSlug).toBe('ursula-k-le-guin')
    expect(item?.href).toBe('https://amazon.com/dp/x')
    expect(item?.psycho.leguin).toBe(0.88)
    expect(item?.kind).toBe('words')
    expect(binaryPassesTextGate(item!.metric, item!.psycho, item!.text)).toBe(true)
  })

  it('marks a fresh binary ingest as pending', () => {
    const item = binaryItemFromRow({
      id: 8,
      url: 'https://x.com/i/status/1',
      title: 'hello',
      image1: 'https://pbs.twimg.com/media/abc.jpg',
      source: 'twitter',
      classificationData: {
        binaryPending: true,
        binaryPhase: 'filed',
        feedItem: { fullText: 'hello from a tweet that is long enough to print.', author: 'paulg' },
      },
    })
    expect(item?.pending).toBe(true)
  })
})

describe('binarySelectItems', () => {
  const library = [
    item({ id: 1, psycho: { jung: 0.9 }, metric: { longform: 0.9, soul: 0.8 } }),
    item({ id: 2, psycho: { pg: 0.95 }, metric: { longform: 0.8, mind: 0.7 } }),
    item({ id: 3, psycho: { jung: 0.72, pg: 0.71 }, metric: { longform: 0.8 } }),
  ]

  it('mixes per-sim examples for All', () => {
    const picked = binarySelectItems(library, 'text')
    expect(picked.map(entry => entry.id)).toEqual([1, 2, 3])
  })

  it('interleaves Sims on All instead of collapsing to one high score', () => {
    const mixed = [
      item({
        id: 1,
        creatorSlug: 'a',
        psycho: { wintour: 0.99 },
        metric: { look: 0.9, art: 0.99 },
        imageUrl: 'https://x/a.jpg',
      }),
      item({
        id: 2,
        creatorSlug: 'a',
        psycho: { wintour: 0.98 },
        metric: { look: 0.9, art: 0.98 },
        imageUrl: 'https://x/b.jpg',
      }),
      item({
        id: 3,
        creatorSlug: 'b',
        psycho: { nigo: 0.8 },
        metric: { look: 0.9, art: 0.4 },
        imageUrl: 'https://x/c.jpg',
      }),
    ]
    expect(binarySelectItems(mixed, 'image').map(entry => entry.id)).toEqual([1, 3, 2])
    expect(binarySimProduct('jung')).toBe('text')
    expect(binarySimProduct('muir')).toBe('image')
    expect(binarySimHref('text', 'jung')).toBe('/binary/text?member=jung')
    expect(binarySimHref('image', 'muir')).toBe('/binary/image?member=muir')
    expect(binarySimilarHref({ id: 12, slot: 'media:AAA' })).toBe('/binary/image/12?slot=media%3AAAA')
    expect(binaryCreatorHref({
      href: 'https://x.com/CoraCHarrington/status/1',
      url: 'https://x.com/CoraCHarrington/status/1',
    })).toBe('https://x.com/CoraCHarrington/status/1')
    expect(binaryCreatorHref({
      href: 'https://www.instagram.com/p/abc/',
      url: 'https://www.instagram.com/p/abc/',
    })).toBe('https://www.instagram.com/p/abc/')
  })

  it('filters to one Sim', () => {
    expect(binarySelectItems(library, 'text', { sim: 'jung' }).map(entry => entry.id)).toEqual([1, 3])
  })

  it('filters a sim group as the union of its members', () => {
    const mixed = [
      item({ id: 1, psycho: { muir: 0.9 }, metric: { look: 0.9 } }),
      item({ id: 2, psycho: { flw: 0.8 }, metric: { look: 0.9 } }),
      item({ id: 3, psycho: { nigo: 0.9 }, metric: { look: 0.9 } }),
    ]
    expect(binarySelectItems(mixed, 'image', { sim: 'outside' }).map(entry => entry.id).sort()).toEqual([1, 2])
    expect(binarySelectItems(mixed, 'image', { sim: 'below' }).map(entry => entry.id)).toEqual([3])
  })

  it('maps grouped nav filters onto their member sims', () => {
    expect(binaryMemberSimIds('image', 'above').sort()).toEqual(['jung', 'leguin'])
    expect(binaryMemberSimIds('image', 'inside').sort()).toEqual(['hofstadter', 'pg'])
    expect(binaryMemberSimIds('text', 'outside')).toEqual(['muir', 'flw'])
    expect(binaryMemberSimIds('image', 'soul')).toEqual(['jung', 'leguin'])
    expect(binaryMemberSimIds('image', 'mind')).toEqual(['hofstadter', 'pg'])
    expect(isBinaryMemberFilter('image', 'outside')).toBe(true)
    expect(isBinaryMemberFilter('image', 'design')).toBe(false)
    expect(binaryMemberSimIds('image', 'below').sort()).toEqual(['nigo', 'punk', 'rams', 'wintour'])
    expect(binarySimTag('jung')).toBe('esoterica')
    expect(binarySimTag('muir')).toBe('nature')
    expect(binarySimTag('flw')).toBe('architecture')
    expect(binarySimWash('#fff', '#000', '#eee')).toContain('0%')
    expect(binarySimWash('#fff', '#000', '#eee')).toContain('70%')
    expect(binarySimWash('#fff', '#000', '#eee')).toContain('95%')
  })

  it('keeps a pending ingest at the front even without scores', () => {
    const pending = item({
      id: 99,
      pending: true,
      text: 'just filed',
      psycho: {},
      metric: {},
    })
    expect(binarySelectItems([...library, pending], 'text').map(entry => entry.id)[0]).toBe(99)
    expect(binarySelectItems([...library, pending], 'text', { sim: 'jung' }).map(entry => entry.id)[0]).toBe(99)
  })

  it('filters to a type', () => {
    const mixed = [
      ...library,
      item({ id: 4, source: 'twitter', kind: 'tweets', psycho: { jung: 0.9 } }),
    ]
    expect(binarySelectItems(mixed, 'text', { kind: ['tweets'] }).map(entry => entry.id)).toEqual([4])
    expect(binaryKindCounts(mixed).tweets).toBe(1)
    expect(binaryKindCounts(mixed).words).toBe(3)
  })

  it('keeps instagram stills when filtering to instagram, even without a Sim claim', () => {
    const ig = item({
      id: 8,
      source: 'instagram',
      kind: 'instagram',
      imageUrl: '/api/binary/instagram-still/8',
      pictures: ['/api/binary/instagram-still/8'],
      psycho: { wintour: 0.2 },
      metric: { look: 0.9 },
    })
    expect(binarySelectItems([ig], 'image', { kind: ['instagram'] }).map(entry => entry.id)).toEqual([8])
    expect(binarySelectItems([ig], 'image').map(entry => entry.id)).toEqual([8])
    expect(binarySelectItems([{ ...ig, psycho: { wintour: 0.9 } }], 'image').map(entry => entry.id)).toEqual([8])
  })

  it('filters tumblr separately from instagram', () => {
    const ig = item({
      id: 8,
      source: 'instagram',
      kind: 'instagram',
      imageUrl: 'https://img.example/ig.jpg',
      psycho: { wintour: 0.9 },
      metric: { look: 0.9 },
    })
    const tumblr = item({
      id: 9,
      source: 'tumblr',
      kind: 'images',
      imageUrl: 'https://img.example/tb.jpg',
      psycho: { nigo: 0.9 },
      metric: { look: 0.9 },
    })
    expect(binarySelectItems([ig, tumblr], 'image', { kind: ['instagram'] }).map(entry => entry.id)).toEqual([8])
    expect(binarySelectItems([ig, tumblr], 'image', { kind: ['tumblr'] }).map(entry => entry.id)).toEqual([9])
  })

  it('counts each Sim from the gated library', () => {
    expect(binarySimCounts(library, 'text').jung).toBe(2)
    expect(binarySimCounts(library, 'text').pg).toBe(2)
  })
})

describe('binary creators', () => {
  it('uses the book author, not the platform, and skips handles', () => {
    expect(binaryCreatorOf({
      author: 'Will Durant and GP Editors',
      people: [],
    })).toBe('Will Durant')
    expect(binaryCreatorOf({
      author: 'gimmickbook',
      people: ['Ellsworth Kelly', 'FigsFromPlums'],
    })).toBe('Ellsworth Kelly')
    expect(binaryCreatorOf({ author: 'HighlandRape', people: [] })).toBe('')
  })

  it('lists Sources by creator, not Kindle / X / Tumblr', () => {
    const counts = binarySourceCounts([
      item({ id: 1, author: 'Will Durant', creatorSlug: 'will-durant' }),
      item({ id: 2, author: 'Will Durant', creatorSlug: 'will-durant' }),
      item({ id: 3, author: 'Will Durant', creatorSlug: 'will-durant' }),
      item({ id: 4, author: 'gimmickbook', creatorSlug: '' }),
      item({ id: 5, author: 'Annie Dillard', creatorSlug: 'annie-dillard' }),
    ])
    expect(counts).toEqual([{
      value: 'will-durant',
      label: 'Will Durant',
      count: 3,
      avatar: '',
      group: 'author',
    }])
  })

  it('hides Sources and twitter handles with fewer than three posts', () => {
    const tweets = [1, 2, 3].map(id => item({
      id,
      source: 'twitter',
      author: 'Aella_Girl',
      creatorSlug: 'aella_girl',
      avatarUrl: 'https://pbs.twimg.com/profile_images/1/a.jpg',
    }))
    expect(binarySourceCounts([
      ...tweets,
      item({ id: 9, source: 'twitter', author: 'paulg', creatorSlug: 'paulg' }),
    ])).toEqual([{
      value: 'aella_girl',
      label: '@Aella_Girl',
      count: 3,
      avatar: 'https://pbs.twimg.com/profile_images/1/a.jpg',
      group: 'source',
    }])
    expect(binarySourceCounts(tweets.slice(0, 2), { keep: ['aella_girl'] })).toEqual([{
      value: 'aella_girl',
      label: '@Aella_Girl',
      count: 2,
      avatar: 'https://pbs.twimg.com/profile_images/1/a.jpg',
      group: 'source',
    }])
    expect(binarySourceCounts([
      ...tweets.slice(0, 2),
      item({
        id: 8,
        author: 'Ellsworth Kelly',
        creatorSlug: 'ellsworth-kelly',
        source: 'tumblr',
        kind: 'images',
      }),
      item({
        id: 10,
        author: 'Ellsworth Kelly',
        creatorSlug: 'ellsworth-kelly',
        source: 'tumblr',
        kind: 'images',
      }),
    ], { min: 1 }).map(entry => entry.group)).toEqual(['source', 'creator'])
  })

  it('files twitter handles as Sources with their profile stills', () => {
    expect(binaryTwitterHandle('Aella_Girl')).toBe('Aella_Girl')
    expect(binaryTwitterHandle('HighlandRape')).toBe('HighlandRape')
    expect(binaryTwitterHandle('Will Durant')).toBe('')
    expect(binaryTwitterAvatar([
      'https://pbs.twimg.com/media/abc.jpg',
      'https://pbs.twimg.com/profile_images/1/a_bigger.jpg',
    ])).toBe('https://pbs.twimg.com/profile_images/1/a_400x400.jpg')

    const tweet = binaryItemFromRow({
      id: 21,
      url: 'https://x.com/i/status/1',
      title: 'a thought',
      image1: 'https://pbs.twimg.com/profile_images/1/a_bigger.jpg',
      source: 'twitter',
      classificationData: {
        feedItem: {
          author: 'Aella_Girl',
          thumbnail: 'https://pbs.twimg.com/profile_images/1/a_bigger.jpg',
          fullText: 'x'.repeat(50),
        },
      },
    })
    expect(tweet?.author).toBe('Aella_Girl')
    expect(tweet?.creatorSlug).toBe('aella_girl')
    expect(tweet?.avatarUrl).toBe('https://pbs.twimg.com/profile_images/1/a_400x400.jpg')
  })

  it('files instagram handles as Sources with a creator avatar', () => {
    const post = binaryItemFromRow({
      id: 31,
      url: 'https://www.instagram.com/nigo/p/abc123xyz/',
      title: 'a still',
      image1: 'https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/still.jpg',
      source: 'instagram',
      classificationData: {
        feedItem: {
          author: 'nigo',
          avatar: 'https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/face.jpg',
          images: ['https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/still.jpg'],
        },
      },
    })
    expect(post?.author).toBe('nigo')
    expect(post?.creatorSlug).toBe('nigo')
    expect(post?.avatarUrl).toBe('https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/face.jpg')
    expect(post?.kind).toBe('instagram')
    expect(binarySourceCounts([post!], { min: 1 }).map(entry => entry.group)).toEqual(['source'])
    const shared = binarySharePlatformAvatars([
      post!,
      item({
        id: 32,
        source: 'instagram',
        kind: 'instagram',
        author: 'nigo',
        creatorSlug: 'nigo',
        avatarUrl: '',
      }),
    ])
    expect(shared[1].avatarUrl).toBe(post?.avatarUrl)
  })

  it('points instagram account faces at an avatar proxy when they are CDN hotlinks', () => {
    const post = binaryItemFromRow({
      id: 45,
      url: 'https://www.instagram.com/nigo/p/abc123xyz/',
      title: 'a still',
      image1: 'https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/still.jpg',
      source: 'instagram',
      classificationData: {
        feedItem: {
          author: 'nigo',
          authorAvatar: 'https://scontent.cdninstagram.com/v/t51.2885-19/face.jpg',
          images: ['https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/still.jpg'],
        },
      },
    })
    expect(post?.avatarUrl).toBe('/api/binary/instagram-avatar/45')
    expect(post?.href).toContain('/p/abc123xyz')
  })

  it('points instagram hotlinks at a still proxy so the image grid can load them', () => {
    const post = binaryItemFromRow({
      id: 44,
      url: 'https://www.instagram.com/p/abc123xyz/',
      title: 'a still',
      image1: 'https://scontent.cdninstagram.com/v/t51.82787-15/x.jpg',
      source: 'instagram',
      classificationData: {
        feedItem: {
          author: 'nigo',
          images: ['https://scontent.cdninstagram.com/v/t51.82787-15/x.jpg'],
        },
      },
    })
    expect(post?.imageUrl).toBe('/api/binary/instagram-still/44')
    expect(post?.pictures).toEqual(['/api/binary/instagram-still/44'])
  })

  it('keeps one still for an instagram post even when Iframely stored clones', () => {
    const post = binaryItemFromRow({
      id: 46,
      url: 'https://www.instagram.com/nigo/p/abc123xyz/',
      title: 'a still',
      image1: 'https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/a.jpg',
      source: 'instagram',
      classificationData: {
        feedItem: {
          author: 'nigo',
          images: [
            'https://iframe.ly/thumbnail.jpg',
            'https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/a.jpg',
            'https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/b.jpg',
          ],
        },
      },
    })
    expect(post?.pictures).toEqual(['https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/a.jpg'])
    expect(binaryInstagramPostKey(post!.url)).toBe('abc123xyz')
    expect(binaryInstagramPostKey('https://www.instagram.com/p/Ddtu7FBjkBh/?img_index=7')).toBe('ddtu7fbjkbh#7')
    expect(binaryInstagramPostKey('https://www.instagram.com/p/Ddtu7FBjkBh/?img_index=1')).toBe('ddtu7fbjkbh')
    expect(binaryInstagramPictures([
      'https://iframe.ly/thumbnail.jpg',
      'https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/a.jpg',
    ])).toEqual(['https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/a.jpg'])
  })

  it('lists classified people as authors, not the posting Twitter handle', () => {
    const tweet = binaryItemFromRow({
      id: 22,
      url: 'https://x.com/nntaleb/status/1',
      title: 'a thought',
      image1: null,
      source: 'twitter',
      classificationData: {
        feedItem: {
          author: 'nntaleb',
          fullText: 'x'.repeat(50),
        },
        classification: {
          people: ['Marcus Aurelius', 'nntaleb', 'HighlandRape'],
          psycho: { jung: 0.9 },
          metric: { longform: 0.9 },
        },
      },
    })
    expect(tweet?.people).toEqual(['Marcus Aurelius', 'nntaleb', 'HighlandRape'])
    expect(binaryAuthorsOf(tweet!)).toEqual([
      { slug: 'marcus-aurelius', name: 'Marcus Aurelius' },
    ])
    expect(binaryAuthorCounts([tweet!]).map(entry => entry.label)).toEqual(['Marcus Aurelius'])
    expect(binarySelectItems([tweet!], 'text', {
      who: ['marcus-aurelius'],
    }).map(row => row.id)).toEqual([22])
  })
})

describe('binary galleries', () => {
  it('keeps extra tweet stills and expands them into one card each', () => {
    const row = {
      url: 'https://x.com/a/status/1',
      image1: 'https://pbs.twimg.com/media/AAA?format=jpg&name=small',
      feed: {
        images: [
          'https://pbs.twimg.com/media/AAA?format=jpg&name=orig',
          'https://pbs.twimg.com/media/BBB.jpg',
        ],
      },
    }
    expect(binaryPicturesOf(row).map(url => url.includes('BBB'))).toEqual([false, true])
    const merged = mergeBinaryFeedImages(
      { feedItem: { images: ['https://pbs.twimg.com/media/AAA.jpg'] } },
      'https://pbs.twimg.com/media/AAA.jpg',
      ['https://pbs.twimg.com/media/AAA?format=jpg&name=orig', 'https://pbs.twimg.com/media/CCC.jpg'],
    )
    expect(merged.added).toBe(1)
    expect(merged.images).toHaveLength(2)
    expect(binaryPicturesOf({
      url: 'https://www.instagram.com/p/abc/',
      image1: 'https://scontent.cdninstagram.com/v/t51/x.jpg',
      feed: {
        images: ['https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/still.jpg'],
      },
    })).toEqual(['https://res.cloudinary.com/demo/image/upload/wvrld/oldetech/still.jpg'])
    expect(binaryPictureKey('https://scontent.cdninstagram.com/v/t51.82787-15/x.jpg?_nc_ht=scontent')).toBe(
      binaryPictureKey('https://scontent-bos5-1.cdninstagram.com/v/t51.82787-15/x.jpg'),
    )
    const cards = binaryExpandImageItems(item({
      id: 30,
      source: 'twitter',
      kind: 'tweets',
      imageUrl: 'https://pbs.twimg.com/media/AAA.jpg',
      pictures: [
        'https://pbs.twimg.com/media/AAA.jpg',
        'https://pbs.twimg.com/media/BBB.jpg',
      ],
    }))
    expect(cards.map(card => card.slot)).toEqual(['tw:AAA', 'tw:BBB'])
    expect(cards.every(card => card.id === 30)).toBe(true)
  })

  it('packs an in-post gallery into two or three columns', () => {
    expect(binaryPictureColumns(['a.jpg'])).toEqual([['a.jpg']])
    expect(binaryPictureColumns(['a.jpg', 'b.jpg'])).toEqual([['a.jpg'], ['b.jpg']])
    expect(binaryPictureColumns(['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg'])).toEqual([
      ['a.jpg', 'd.jpg'],
      ['b.jpg'],
      ['c.jpg'],
    ])
  })

  it('picks the newest still for a Sim, source, and author', () => {
    const peeks = binaryLatestPictures([
      item({
        id: 1,
        creatorSlug: 'figs',
        people: ['Axel'],
        imageUrl: 'https://x/old.jpg',
        pictures: ['https://x/old.jpg'],
        psycho: { jung: 0.9 },
      }),
      item({
        id: 9,
        creatorSlug: 'figs',
        people: ['Axel'],
        imageUrl: 'https://x/new.jpg',
        pictures: ['https://x/new.jpg'],
        psycho: { jung: 0.95 },
      }),
    ], 'text')
    expect(peeks.src.figs).toBe('https://x/new.jpg')
    expect(peeks.who.axel).toBe('https://x/new.jpg')
    expect(peeks.sim.jung).toBe('https://x/new.jpg')
  })

  it('keeps same-post stills together in the latest four peeks', () => {
    const posts = binaryLatestPeekPosts([
      item({
        id: 1,
        creatorSlug: 'figs',
        people: ['Axel'],
        imageUrl: 'https://x/old.jpg',
        pictures: ['https://x/old.jpg'],
      }),
      item({
        id: 2,
        creatorSlug: 'figs',
        people: ['Axel'],
        imageUrl: 'https://x/a.jpg',
        pictures: ['https://x/a.jpg', 'https://x/b.jpg'],
        slot: 'a',
      }),
      item({
        id: 2,
        creatorSlug: 'figs',
        people: ['Axel'],
        imageUrl: 'https://x/b.jpg',
        pictures: ['https://x/a.jpg', 'https://x/b.jpg'],
        slot: 'b',
      }),
    ], 'image')
    expect(posts.src.figs).toEqual([
      { pictures: ['https://x/a.jpg', 'https://x/b.jpg'] },
      { pictures: ['https://x/old.jpg'] },
    ])
    expect(posts.who.axel).toEqual(posts.src.figs)
  })

  it('packs image rows left to right and fills finished rows', () => {
    const rows = packBinaryRows(
      [
        { key: 'a', aspects: [0.8] },
        { key: 'b', aspects: [0.8] },
        { key: 'c', aspects: [1.5] },
        { key: 'd', aspects: [0.7, 0.7] },
      ],
      300,
      { targetHeight: 100, gap: 10, minHeight: 80 },
    )
    expect(rows).toHaveLength(2)
    expect(rows[0].filled).toBe(true)
    expect(rows[0].units.map(unit => unit.key)).toEqual(['a', 'b', 'c'])
    const filled = rows[0].units.reduce((sum, unit, index) => (
      sum + unit.widths.reduce((inner, width) => inner + width, 0) + (index ? 10 : 0)
    ), 0)
    expect(filled).toBeCloseTo(300, 5)
    expect(rows[0].height).toBeCloseTo(280 / 3.1, 5)
    expect(rows[1].filled).toBe(false)
    expect(rows[1].height).toBe(100)
    expect(rows[1].units.map(unit => unit.key)).toEqual(['d'])
    expect(rows[1].units[0].widths).toEqual([70, 70])
  })

  it('packs related stills flush in a column and spans panoramas two wide', () => {
    const pack = packBinaryMasonry(
      [
        { key: 'solo', aspects: [1] },
        { key: 'pair', aspects: [0.8, 1.2] },
        { key: 'panorama', aspects: [3] },
      ],
      400,
      { gap: 0, columns: 4 },
    )
    expect(pack.slots.find(slot => slot.key === 'solo')).toMatchObject({
      kind: 'single',
      span: 1,
      width: 100,
      height: 100,
      x: 0,
      y: 0,
    })
    const pair = pack.slots.find(slot => slot.key === 'pair')
    expect(pair).toMatchObject({ kind: 'column', span: 1, width: 100 })
    expect(pair?.tiles).toHaveLength(2)
    expect(pair?.tiles[0].x).toBe(0)
    expect(pair?.tiles[1].x).toBe(0)
    expect(pair?.tiles[1].y).toBeCloseTo(pair!.tiles[0].height)
    expect(pair?.height).toBeCloseTo(pair!.tiles[0].height + pair!.tiles[1].height)
    const panorama = pack.slots.find(slot => slot.key === 'panorama')
    expect(panorama?.kind).toBe('wide')
    expect(panorama?.span).toBe(2)
    expect(panorama?.width).toBeCloseTo(200)
    expect(panorama?.height).toBeCloseTo(200 / 3)

    const keys = Array.from({ length: 40 }, (_, index) => ({
      key: `s${index}`,
      aspects: [1] as number[],
    }))
    const mixed = packBinaryMasonry(keys, 400, { gap: 0, columns: 4 })
    const wide = mixed.slots.filter(slot => slot.span === 2)
    expect(wide.length).toBeGreaterThan(0)
    expect(wide.length).toBeLessThan(10)
    expect(wide.every(slot => slot.kind === 'wide')).toBe(true)
    const bump = keys.find(unit => binaryMasonryEmphasis(unit.key))
    expect(bump).toBeTruthy()
    expect(binaryMasonryEmphasis(bump!.key)).toBe(true)

    const even = packBinaryMasonry(keys, 400, { gap: 0, columns: 4, emphasis: false })
    expect(even.slots.every(slot => slot.span === 1)).toBe(true)
  })
})

describe('binary Sim themes', () => {
  it('reads valid saved colors and falls back to the Sim palette', () => {
    const themes = binarySimThemes({
      imageHistory: [
        {
          type: 'binarySimThemes',
          themes: {
            jung: { bg: '#ABC', ink: '#123456' },
            nigo: { bg: 'nope', ink: '#ffffff' },
          },
        },
      ],
    })
    expect(themes.jung).toEqual({ bg: '#aabbcc', ink: '#123456' })
    expect(themes.nigo).toBeUndefined()
    expect(binarySimTheme(BINARY_IMAGE_SIMS[1], themes)).toEqual({
      bg: BINARY_IMAGE_SIMS[1].bg,
      ink: BINARY_IMAGE_SIMS[1].ink,
    })
  })
})

describe('binary kinds', () => {
  it('files platforms into type folders', () => {
    expect(binaryKindOf({ source: 'twitter', url: '', href: 'https://x.com/a/status/1', imageUrl: '' })).toBe('tweets')
    expect(binaryKindOf({ source: 'spotify', url: '', href: 'https://open.spotify.com/track/1', imageUrl: '' })).toBe('music')
    expect(binaryKindOf({ source: 'kindle', url: 'kindle://x', href: '', imageUrl: '' })).toBe('words')
    expect(binaryKindOf({ source: 'tumblr', url: '', href: 'https://x.tumblr.com/post/1', imageUrl: 'https://64.media.tumblr.com/a.jpg' })).toBe('images')
    expect(binaryKindOf({ source: 'instagram', url: '', href: 'https://www.instagram.com/p/abc/', imageUrl: '' })).toBe('instagram')
  })
})

describe('binary catalog', () => {
  it('keeps Punk on the image product and brings Jung and Hofstadter over', () => {
    expect(BINARY_ALL_SIMS.map(sim => sim.id).sort()).toEqual([...OLDE_SIM_WALL_IDS].sort())
    expect(BINARY_IMAGE_SIMS.map(sim => sim.id)).toContain('punk')
    expect(BINARY_TEXT_SIMS.map(sim => sim.id)).not.toContain('punk')
    expect(BINARY_TEXT_SIMS.every(sim => sim.bg && sim.ink)).toBe(true)
    expect(BINARY_IMAGE_SIMS.every(sim => sim.bg && sim.ink)).toBe(true)
    expect(binarySimsFor('image').map(sim => sim.id)).toEqual([
      'jung',
      'leguin',
      'hofstadter',
      'wintour',
      'nigo',
      'rams',
      'flw',
      'muir',
      'punk',
    ])
    expect(binaryRank(item({
      id: 9,
      psycho: { punk: 0.91 },
      metric: { look: 0.9, art: 0.2 },
      imageUrl: 'https://x/a.jpg',
    }), 'image')).toBeGreaterThan(0.9)
  })
})
