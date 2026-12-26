import { oldeMemberCatalog, oldeMembersForDesk, oldeSourceCatalog, oldeSourceMatchesQuery, oldeSourcesForDesk } from './oldeSourceCatalog'

function tweet(handle: string, avatar = '') {
  return {
    links: [{
      url: `https://x.com/${handle}/status/1`,
      host: 'x.com',
      kind: 'card',
      tweet: { text: 'hi', name: handle, handle, avatar: avatar || null },
    }],
  }
}

function youtube(creator: string) {
  return {
    links: [{
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      host: 'youtube.com',
      kind: 'embed',
      title: 'Film',
      creator,
    }],
  }
}

function kindle(name: string, slug: string) {
  return {
    kind: 'words',
    author: { name, slug, imageUrl: `https://img.example/${slug}.jpg` },
  }
}

describe('oldeMemberCatalog', () => {
  it('lists only pieratt, whereskap, and allan, in that order', () => {
    const quotes = [
      { userProfile: { slug: 'allan' } },
      { userProfile: { slug: 'allan' } },
      { userProfile: { username: 'whereskap' } },
      { userProfile: { slug: 'someone-else' } },
      { userProfile: { slug: 'pieratt' } },
      { userProfile: { slug: 'pieratt' } },
      { userProfile: { slug: 'pieratt' } },
    ]
    expect(oldeMemberCatalog(quotes)).toEqual([
      { slug: 'pieratt', name: '@pieratt', count: 3, desks: { amazon: 3 } },
      { slug: 'whereskap', name: '@whereskap', count: 1, desks: { amazon: 1 } },
      { slug: 'allan', name: '@allan', count: 2, desks: { amazon: 2 } },
    ])
  })

  it('keeps a folder to the members who posted there, fullest first', () => {
    const members = oldeMemberCatalog([
      { userProfile: { slug: 'pieratt' }, kind: 'wikipedia' },
      { userProfile: { slug: 'allan' }, kind: 'wikipedia' },
      { userProfile: { slug: 'allan' }, kind: 'wikipedia' },
      { userProfile: { slug: 'whereskap' }, kind: 'tweets' },
    ])
    expect(oldeMembersForDesk(members, 'wikipedia').map(entry => [entry.slug, entry.count])).toEqual([
      ['allan', 2],
      ['pieratt', 1],
    ])
    expect(oldeMembersForDesk(members, 'all').map(entry => entry.slug)).toEqual(['pieratt', 'whereskap', 'allan'])
  })
})

describe('oldeSourceCatalog', () => {
  it('keeps a source only after more than two credited posts', () => {
    const quotes = [
      tweet('meodai'),
      tweet('meodai'),
      tweet('meodai'),
      tweet('paulg'),
      tweet('paulg'),
    ]
    const catalog = oldeSourceCatalog(quotes)
    expect(catalog).toHaveLength(1)
    expect(catalog[0]).toMatchObject({
      slug: 'meodai',
      name: '@meodai',
      desk: 'tweets',
      count: 3,
    })
  })

  it('sends a youtube channel to the video desk and a kindle author to amazon', () => {
    const quotes = [
      youtube('Aphex Twin'),
      youtube('Aphex Twin'),
      youtube('Aphex Twin'),
      kindle('Annie Dillard', 'annie-dillard'),
      kindle('Annie Dillard', 'annie-dillard'),
      kindle('Annie Dillard', 'annie-dillard'),
      kindle('Annie Dillard', 'annie-dillard'),
    ]
    const catalog = oldeSourceCatalog(quotes)
    expect(catalog.map(entry => [entry.desk, entry.slug, entry.count])).toEqual([
      ['amazon', 'annie-dillard', 4],
      ['video', 'aphex-twin', 3],
    ])
  })

  it('keeps the same name on two desks as two sources', () => {
    const spotify = {
      links: [{
        url: 'https://open.spotify.com/track/abc',
        host: 'open.spotify.com',
        kind: 'embed',
        title: 'Come To Daddy',
        creator: 'Aphex Twin',
      }],
    }
    const quotes = [
      youtube('Aphex Twin'),
      youtube('Aphex Twin'),
      youtube('Aphex Twin'),
      spotify,
      spotify,
      spotify,
    ]
    const catalog = oldeSourceCatalog(quotes)
    expect(catalog.map(entry => entry.desk).sort()).toEqual(['music', 'video'])
  })

  it('keeps people and drops a service name', () => {
    const platform = {
      links: [{
        url: 'https://open.spotify.com/track/abc',
        host: 'open.spotify.com',
        kind: 'embed',
        title: 'Spotify',
      }],
    }
    const playlist = {
      links: [{
        url: 'https://open.spotify.com/playlist/x',
        host: 'open.spotify.com',
        kind: 'embed',
        title: 'Syzygy',
        creator: 'Playlist',
      }],
    }
    const person = {
      links: [{
        url: 'https://open.spotify.com/track/def',
        host: 'open.spotify.com',
        kind: 'embed',
        title: 'Laymelli',
        creator: 'Agnes Obel',
      }],
    }
    const catalog = oldeSourceCatalog([
      platform, platform, platform,
      playlist, playlist, playlist,
      person, person, person,
    ])
    expect(catalog.map(entry => entry.name)).toEqual(['Agnes Obel'])
  })

  it('credits a repost to the original source', () => {
    const quotes = [
      { repostOf: tweet('meodai', 'https://img.example/m.jpg') },
      { repostOf: tweet('meodai') },
      tweet('meodai'),
    ]
    expect(oldeSourceCatalog(quotes)[0]).toMatchObject({
      slug: 'meodai',
      face: 'https://img.example/m.jpg',
      count: 3,
    })
  })

  it('keeps a display name that is not the handle', () => {
    const quote = {
      links: [{
        url: 'https://x.com/genic0n/status/1',
        host: 'x.com',
        kind: 'card',
        tweet: { text: 'hi', name: 'Genicon', handle: 'genic0n', avatar: null },
      }],
    }
    expect(oldeSourceCatalog([quote, quote, quote])[0]).toMatchObject({
      slug: 'genic0n',
      name: '@genic0n',
      alias: 'Genicon',
    })
  })
})

describe('oldeSourcesForDesk', () => {
  it('shows a folder’s people by count, and leaves other folders out', () => {
    const sources = oldeSourceCatalog([
      tweet('sparse'),
      tweet('sparse'),
      tweet('meodai'),
      tweet('meodai'),
      tweet('meodai'),
      {
        links: [{
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          host: 'youtube.com',
          kind: 'embed',
          title: 'Film',
          creator: 'Aphex Twin',
        }],
      },
      {
        links: [{
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          host: 'youtube.com',
          kind: 'embed',
          title: 'Film',
          creator: 'Aphex Twin',
        }],
      },
      {
        links: [{
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          host: 'youtube.com',
          kind: 'embed',
          title: 'Film',
          creator: 'Aphex Twin',
        }],
      },
    ], 1)
    expect(oldeSourcesForDesk(sources, 'tweets').map(entry => entry.slug)).toEqual(['meodai'])
    expect(oldeSourcesForDesk(sources, 'tweets', { min: 1 }).map(entry => entry.slug)).toEqual([
      'meodai',
      'sparse',
    ])
    expect(oldeSourcesForDesk(sources, 'video').map(entry => entry.slug)).toEqual(['aphex-twin'])
    expect(oldeSourcesForDesk(sources, 'wikipedia')).toEqual([])
    const authors = oldeSourceCatalog([
      kindle('Annie Dillard', 'annie-dillard'),
      kindle('Will Durant', 'will-durant'),
      kindle('Will Durant', 'will-durant'),
    ], 1)
    expect(oldeSourcesForDesk(authors, 'amazon').map(entry => entry.slug)).toEqual(['will-durant', 'annie-dillard'])
  })

  it('keeps a permalink when an Instagram account photo is still missing', () => {
    const catalog = oldeSourceCatalog([
      {
        id: 9,
        links: [{
          url: 'https://www.instagram.com/p/AbC123/',
          host: 'instagram.com',
          kind: 'embed',
          instagram: { handle: 'avant.arte', name: 'Avant Arte', avatar: null },
        }],
      },
      {
        id: 10,
        links: [{
          url: 'https://www.instagram.com/p/DeF456/',
          host: 'instagram.com',
          kind: 'embed',
          instagram: { handle: 'avant.arte', name: 'Avant Arte', avatar: 'https://res.cloudinary.com/face.jpg' },
        }],
      },
    ], 1)
    expect(catalog[0]).toMatchObject({
      slug: 'avant.arte',
      face: 'https://res.cloudinary.com/face.jpg',
    })
    expect(catalog[0].healUrl).toBeUndefined()
    expect(catalog[0].healId).toBeUndefined()

    const missing = oldeSourceCatalog([
      {
        id: 11,
        links: [{
          url: 'https://www.instagram.com/p/GhI789/',
          host: 'instagram.com',
          kind: 'embed',
          instagram: { handle: 'hvnt.ter', name: 'hvnt', avatar: null },
        }],
      },
    ], 1)
    expect(missing[0]).toMatchObject({
      slug: 'hvnt.ter',
      face: '',
      healUrl: 'https://www.instagram.com/p/GhI789/',
      healId: 11,
    })
  })
})

describe('oldeSourceMatchesQuery', () => {
  const genicon = { slug: 'genic0n', name: '@genic0n', alias: 'Genicon' }
  const dillard = { slug: 'annie-dillard', name: 'Annie Dillard' }

  it('treats a handle and the same handle with @ as one search', () => {
    expect(oldeSourceMatchesQuery(genicon, 'genic0n')).toBe(true)
    expect(oldeSourceMatchesQuery(genicon, '@genic0n')).toBe(true)
    expect(oldeSourceMatchesQuery(genicon, '  @Genic0n ')).toBe(true)
  })

  it('matches a display name as well as the handle', () => {
    expect(oldeSourceMatchesQuery(genicon, 'geni')).toBe(true)
    expect(oldeSourceMatchesQuery(genicon, 'Genicon')).toBe(true)
    expect(oldeSourceMatchesQuery(dillard, 'dillard')).toBe(true)
    expect(oldeSourceMatchesQuery(dillard, 'annie dillard')).toBe(true)
  })

  it('shows everyone for an empty query and nobody for a miss', () => {
    expect(oldeSourceMatchesQuery(genicon, '')).toBe(true)
    expect(oldeSourceMatchesQuery(genicon, '   ')).toBe(true)
    expect(oldeSourceMatchesQuery(genicon, '@nobody')).toBe(false)
  })
})
