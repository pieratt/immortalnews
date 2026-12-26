import {
  legacySandRedirectPath,
  sandHomePath,
  sandProfilePath,
  sandThingPath,
  shouldRewriteToSandApp,
  stripSandPrefix,
  WWWISH_PREFIX,
  wwwishHostRedirectPath,
  wwwishToSandPath,
} from './sandRoutes'

describe('sandRoutes', () => {
  it('builds public paths under /wwwishyouwerehere', () => {
    expect(sandHomePath()).toBe(WWWISH_PREFIX)
    expect(sandProfilePath('pieratt')).toBe(`${WWWISH_PREFIX}/pieratt`)
    expect(sandThingPath('pieratt', 'chat-msiwa2fz')).toBe(
      `${WWWISH_PREFIX}/pieratt/chat-msiwa2fz`,
    )
  })

  it('maps leftover /sand prefixes onto the public wwwish path', () => {
    expect(stripSandPrefix('/sand')).toBe(WWWISH_PREFIX)
    expect(stripSandPrefix('/sand/')).toBe(WWWISH_PREFIX)
    expect(stripSandPrefix('/sand/pieratt')).toBe(`${WWWISH_PREFIX}/pieratt`)
    expect(stripSandPrefix('/sand/pieratt/chat-1')).toBe(`${WWWISH_PREFIX}/pieratt/chat-1`)
  })

  it('rewrites only the /wwwishyouwerehere tree to Sand', () => {
    expect(shouldRewriteToSandApp('/')).toBe(false)
    expect(shouldRewriteToSandApp(WWWISH_PREFIX)).toBe(true)
    expect(shouldRewriteToSandApp(`${WWWISH_PREFIX}/pieratt`)).toBe(true)
    expect(shouldRewriteToSandApp('/pieratt')).toBe(false)
    expect(shouldRewriteToSandApp('/forum')).toBe(false)
    expect(wwwishToSandPath(WWWISH_PREFIX)).toBe('/sand')
    expect(wwwishToSandPath(`${WWWISH_PREFIX}/pieratt/chat-1`)).toBe('/sand/pieratt/chat-1')
  })

  it('sends leftover root Sand URLs under /wwwishyouwerehere', () => {
    expect(legacySandRedirectPath('/new')).toBe(`${WWWISH_PREFIX}/new`)
    expect(legacySandRedirectPath('/postcards')).toBe(`${WWWISH_PREFIX}/postcards`)
    expect(legacySandRedirectPath('/pieratt/chat-1')).toBe(`${WWWISH_PREFIX}/pieratt/chat-1`)
    expect(legacySandRedirectPath('/pieratt/activity')).toBe(`${WWWISH_PREFIX}/pieratt/activity`)
    expect(legacySandRedirectPath('/stack/pieratt')).toBe(`${WWWISH_PREFIX}/stack/pieratt`)
    expect(legacySandRedirectPath('/')).toBe(null)
    expect(legacySandRedirectPath('/pieratt')).toBe(null)
    expect(legacySandRedirectPath('/library')).toBe(null)
    expect(legacySandRedirectPath('/quote/12')).toBe(null)
    expect(legacySandRedirectPath('/source/emerson')).toBe(null)
    expect(legacySandRedirectPath('/binary')).toBe(null)
    expect(legacySandRedirectPath('/binary/text')).toBe(null)
    expect(legacySandRedirectPath('/binary/image')).toBe(null)
    expect(legacySandRedirectPath('/queue')).toBe(null)
    expect(legacySandRedirectPath('/all')).toBe(null)
    expect(legacySandRedirectPath('/users')).toBe(null)
    expect(legacySandRedirectPath('/about')).toBe(null)
  })

  it('maps the wwwishyouwerehere.com host onto /wwwishyouwerehere', () => {
    expect(wwwishHostRedirectPath('/')).toBe(WWWISH_PREFIX)
    expect(wwwishHostRedirectPath('/pieratt')).toBe(`${WWWISH_PREFIX}/pieratt`)
    expect(wwwishHostRedirectPath('/new')).toBe(`${WWWISH_PREFIX}/new`)
    expect(wwwishHostRedirectPath(`${WWWISH_PREFIX}/pieratt`)).toBe(`${WWWISH_PREFIX}/pieratt`)
    expect(wwwishHostRedirectPath('/api/auth')).toBe('/api/auth')
    expect(wwwishHostRedirectPath('/login')).toBe('/login')
    expect(wwwishHostRedirectPath('/forum')).toBe('/forum')
  })
})
