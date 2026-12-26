import { nextOldeDesk, oldeDeskFromLocation, oldeDeskHref, oldeIsStackPath, oldeMemberFromSearch, oldeMemberHref, oldePickedMember, oldePickedSource, oldeSourceAfterDeskChange, oldeSourceFromSearch, oldeSourceHref, oldeUsersLayerHistory } from './oldeDeskLive'

describe('olde desk stack', () => {
  it('treats home, /latest, /users, and /about as the live pile', () => {
    expect(oldeIsStackPath('/')).toBe(true)
    expect(oldeIsStackPath('/latest')).toBe(true)
    expect(oldeIsStackPath('/all')).toBe(true)
    expect(oldeIsStackPath('/wvrld/home')).toBe(true)
    expect(oldeIsStackPath('/wvrld/latest')).toBe(true)
    expect(oldeIsStackPath('/wvrld/all')).toBe(true)
    expect(oldeIsStackPath('/users')).toBe(true)
    expect(oldeIsStackPath('/wvrld/users')).toBe(true)
    expect(oldeIsStackPath('/about')).toBe(true)
    expect(oldeIsStackPath('/wvrld/about')).toBe(true)
    expect(oldeIsStackPath('/spotify')).toBe(true)
    expect(oldeIsStackPath('/pieratt')).toBe(false)
    expect(oldeIsStackPath('/pieratt/spotify')).toBe(false)
  })

  it('reads Latest from the path or ?all=', () => {
    expect(oldeDeskFromLocation('/latest')).toBe('all')
    expect(oldeDeskFromLocation('/wvrld/latest')).toBe('all')
    expect(oldeDeskFromLocation('/all')).toBe('all')
    expect(oldeDeskFromLocation('/wvrld/all')).toBe('all')
    expect(oldeDeskFromLocation('/', '?all=1')).toBe('all')
    expect(oldeDeskFromLocation('/', 'all=true')).toBe('all')
  })

  it('reads Users from the path', () => {
    expect(oldeDeskFromLocation('/users')).toBe('users')
    expect(oldeDeskFromLocation('/wvrld/users')).toBe('users')
  })

  it('reads About as the live pile with All underneath', () => {
    expect(oldeDeskFromLocation('/about')).toBe('all')
    expect(oldeDeskFromLocation('/wvrld/about')).toBe('all')
  })

  it('reads a type folder from its path, and still from ?kind=', () => {
    expect(oldeDeskFromLocation('/')).toBe('tweets')
    expect(oldeDeskFromLocation('/youtube')).toBe('video')
    expect(oldeDeskFromLocation('/profiles')).toBe('xusers')
    expect(oldeDeskFromLocation('/tumblr')).toBe('tumblr')
    expect(oldeDeskFromLocation('/instagram')).toBe('instagram')
    expect(oldeDeskFromLocation('/amazon')).toBe('amazon')
    expect(oldeDeskFromLocation('/chat')).toBe('chat')
    expect(oldeDeskFromLocation('/jpg')).toBe('images')
    expect(oldeDeskFromLocation('/pdf')).toBe('pdf')
    expect(oldeDeskFromLocation('/pieratt/spotify')).toBe('music')
    expect(oldeDeskFromLocation('/wvrld/wikipedia')).toBe('wikipedia')
    expect(oldeDeskFromLocation('/', '?kind=video')).toBe('video')
    expect(oldeDeskFromLocation('/', '?kind=xusers')).toBe('xusers')
    expect(oldeDeskFromLocation('/wvrld/home', '?kind=amazon')).toBe('amazon')
    expect(oldeDeskFromLocation('/', '?kind=websites')).toBe('websites')
  })

  it('opens /users over the current page and steps back to it', () => {
    const current = { desk: 'tweets' as const, beneath: 'tweets' as const }
    const open = oldeUsersLayerHistory(current, nextOldeDesk(current, 'users'), '/pieratt', false)
    expect(open.history).toEqual({ op: 'push', href: '/users', layer: true })
    expect(open.pushedLayer).toBe(true)
    const closed = oldeUsersLayerHistory(
      { desk: 'users', beneath: 'tweets' },
      { desk: 'tweets', beneath: 'tweets' },
      '/users',
      true,
    )
    expect(closed.history).toEqual({ op: 'back' })
    expect(closed.pushedLayer).toBe(false)
  })

  it('closes a direct /users visit onto the pile underneath', () => {
    const closed = oldeUsersLayerHistory(
      { desk: 'users', beneath: 'all' },
      { desk: 'all', beneath: 'all' },
      '/users',
      false,
    )
    expect(closed.history).toEqual({ op: 'push', href: '/latest', layer: false })
  })

  it('builds public hrefs for the pile', () => {
    expect(oldeDeskHref('all')).toBe('/latest')
    expect(oldeDeskHref('users')).toBe('/users')
    expect(oldeDeskHref('tweets')).toBe('/x')
    expect(oldeDeskHref('video')).toBe('/youtube')
    expect(oldeDeskHref('xusers')).toBe('/profiles')
    expect(oldeDeskHref('tumblr')).toBe('/tumblr')
    expect(oldeDeskHref('music')).toBe('/spotify')
    expect(oldeDeskHref('chat')).toBe('/chat')
    expect(oldeDeskHref('wikipedia')).toBe('/wikipedia')
    expect(oldeDeskHref('websites')).toBe('/www')
  })

  it('builds a type grid narrowed to one source', () => {
    expect(oldeSourceHref('tweets', 'meodai')).toBe('/x?src=meodai')
    expect(oldeSourceHref('video', 'aphex-twin')).toBe('/youtube?src=aphex-twin')
    expect(oldeSourceHref('amazon', 'annie-dillard')).toBe('/amazon?src=annie-dillard')
    expect(oldeSourceFromSearch('?kind=video&src=aphex-twin')).toBe('aphex-twin')
    expect(oldeSourceFromSearch('')).toBeNull()
  })

  it('builds the mixed pile narrowed to one member', () => {
    expect(oldeMemberHref('pieratt')).toBe('/latest?member=pieratt')
    expect(oldeMemberHref('pieratt', 'wikipedia')).toBe('/wikipedia?member=pieratt')
    expect(oldeMemberHref('pieratt', 'tweets')).toBe('/x?member=pieratt')
    expect(oldeMemberFromSearch('?member=whereskap')).toBe('whereskap')
    expect(oldeMemberFromSearch('')).toBeNull()
  })

  it('clears a source filter when the same avatar is chosen again', () => {
    const open = oldePickedSource(
      { desk: 'tweets', beneath: 'tweets', source: null, member: null },
      'meodai',
      'tweets',
    )
    expect(open.href).toBe('/x?src=meodai')
    expect(open.replace).toBe(false)
    expect(open.next).toEqual({ desk: 'tweets', beneath: 'tweets', source: 'meodai', member: null })
    const closed = oldePickedSource(open.next, 'meodai', 'tweets')
    expect(closed.href).toBe('/x')
    expect(closed.replace).toBe(true)
    expect(closed.next).toEqual({ desk: 'tweets', beneath: 'tweets', source: null, member: null })
  })

  it('keeps a member filter on the folder you are looking at', () => {
    const open = oldePickedMember(
      { desk: 'wikipedia', beneath: 'wikipedia', source: null, member: null },
      'pieratt',
    )
    expect(open.href).toBe('/wikipedia?member=pieratt')
    expect(open.next).toEqual({ desk: 'wikipedia', beneath: 'wikipedia', source: null, member: 'pieratt' })
    const closed = oldePickedMember(open.next, 'pieratt')
    expect(closed.href).toBe('/wikipedia')
    expect(closed.replace).toBe(true)
    expect(closed.next).toEqual({ desk: 'wikipedia', beneath: 'wikipedia', source: null, member: null })
  })

  it('opens the mixed pile when a member is picked from All', () => {
    const open = oldePickedMember(
      { desk: 'all', beneath: 'all', source: null, member: null },
      'pieratt',
    )
    expect(open.href).toBe('/latest?member=pieratt')
    expect(open.next).toEqual({ desk: 'all', beneath: 'all', source: null, member: 'pieratt' })
  })

  it('keeps a source filter while Members is open and clears it on another type', () => {
    expect(oldeSourceAfterDeskChange({ desk: 'video', source: 'aphex-twin' }, 'users', 'users')).toBe('aphex-twin')
    expect(oldeSourceAfterDeskChange({ desk: 'users', source: 'aphex-twin' }, 'users', 'video')).toBe('aphex-twin')
    expect(oldeSourceAfterDeskChange({ desk: 'video', source: 'aphex-twin' }, 'instagram', 'instagram')).toBeNull()
  })
})
