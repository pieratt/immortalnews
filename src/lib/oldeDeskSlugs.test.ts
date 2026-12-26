import {
  oldeDeskOnPath,
  oldeFolderHref,
  oldeFolderRoute,
  oldeProfileBase,
  oldePublicPath,
} from './oldeDeskSlugs'

describe('folder slugs', () => {
  it('names each desk after its folder', () => {
    expect(oldeFolderHref('/', ['music'])).toBe('/spotify')
    expect(oldeFolderHref('/pieratt', ['music'])).toBe('/pieratt/spotify')
    expect(oldeFolderHref('/pieratt', ['video'], '?src=aphex')).toBe('/pieratt/youtube?src=aphex')
    expect(oldeFolderHref('/wvrld', ['websites'])).toBe('/wvrld/www')
    expect(oldeFolderHref('/', ['images'])).toBe('/jpg')
    expect(oldeFolderHref('/', ['xusers'])).toBe('/profiles')
    expect(oldeFolderHref('/pieratt', [])).toBe('/pieratt')
    expect(oldeFolderHref('/', ['tweets'])).toBe('/x')
    expect(oldeFolderHref('/', ['radio'])).toBe('/vvorldwide')
    expect(oldeDeskOnPath('/vvorldwide')).toBe('radio')
  })

  it('reads the folder off the path', () => {
    expect(oldeDeskOnPath('/spotify')).toBe('music')
    expect(oldeDeskOnPath('/pieratt/youtube')).toBe('video')
    expect(oldeDeskOnPath('/wvrld/wikipedia')).toBe('wikipedia')
    expect(oldeDeskOnPath('/pieratt')).toBeNull()
    expect(oldeDeskOnPath('/')).toBeNull()
    expect(oldeProfileBase('/pieratt/spotify')).toBe('/pieratt')
    expect(oldeProfileBase('/spotify')).toBeNull()
    expect(oldePublicPath('/wvrld/home')).toBe('/')
    expect(oldePublicPath('/wvrld/pieratt')).toBe('/pieratt')
    expect(oldePublicPath('/wvrld/spotify')).toBe('/wvrld/spotify')
  })

  it('rewrites a folder path onto the page that renders it', () => {
    expect(oldeFolderRoute('/spotify', null)).toEqual({
      type: 'rewrite',
      pathname: '/wvrld/home',
      kind: 'music',
    })
    expect(oldeFolderRoute('/pieratt/youtube', null)).toEqual({
      type: 'rewrite',
      pathname: '/wvrld/pieratt',
      kind: 'video',
    })
    expect(oldeFolderRoute('/wvrld/www', null)).toEqual({
      type: 'rewrite',
      pathname: '/wvrld/wvrld',
      kind: 'websites',
    })
  })

  it('redirects old kind names onto the folder', () => {
    expect(oldeFolderRoute('/', 'music')).toEqual({ type: 'redirect', pathname: '/spotify' })
    expect(oldeFolderRoute('/pieratt', 'video')).toEqual({
      type: 'redirect',
      pathname: '/pieratt/youtube',
    })
    expect(oldeFolderRoute('/music', null)).toEqual({ type: 'redirect', pathname: '/spotify' })
    expect(oldeFolderRoute('/pieratt/images', null)).toEqual({
      type: 'redirect',
      pathname: '/pieratt/jpg',
    })
    expect(oldeFolderRoute('/wvrld', 'music')).toEqual({
      type: 'redirect',
      pathname: '/wvrld/spotify',
    })
    expect(oldeFolderRoute('/', 'words')).toEqual({ type: 'redirect', pathname: '/amazon' })
    expect(oldeFolderRoute('/latest', 'video')).toBeNull()
    expect(oldeFolderRoute('/queue', 'music')).toEqual({ type: 'redirect', pathname: '/queue/spotify' })
    expect(oldeFolderRoute('/queue/spotify', null)).toEqual({
      type: 'rewrite',
      pathname: '/wvrld/queue',
      kind: 'music',
    })
    expect(oldeFolderRoute('/binary/text', 'tweets')).toBeNull()
    expect(oldeFolderHref('/queue', ['music'])).toBe('/queue/spotify')
  })
})
