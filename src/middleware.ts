import { NextRequest, NextResponse } from 'next/server'
import {
  legacySandRedirectPath,
  stripSandPrefix,
  WWWISH_PREFIX,
  wwwishHostRedirectPath,
  wwwishToSandPath,
} from '@/lib/sandRoutes'
import { oldeFolderRoute } from '@/lib/oldeDeskSlugs'
import {
  rewriteWvrldHouseProfile,
  shouldRewriteToWvrldApp,
  stripWvrldPrefix,
} from '@/lib/wvrldRoutes'
import {
  CANONICAL_SITE_HOST,
  FORUM_HOSTS,
  FORUM_SITE_HOST,
  LEGACY_FORUM_HOSTS,
  LEGACY_SAND_HOSTS,
  WWWISH_PROJECT_HOSTS,
} from '@/lib/siteHosts'
const FORUM_HOST_SET = new Set<string>(FORUM_HOSTS)
const ARTIFACT_RENDER_HOST = (() => {
  try {
    return process.env.NEXT_PUBLIC_ARTIFACT_RENDER_ORIGIN
      ? new URL(process.env.NEXT_PUBLIC_ARTIFACT_RENDER_ORIGIN).hostname
      : ''
  } catch {
    return ''
  }
})()

const PUBLIC_PREFIXES = [
  '/_next',
  '/api/auth',
  '/favicon',
  '/robots.txt',
  '/sitemap.xml',
  '/manifest',
  '/apple-touch-icon',
]

function normalizedHost(request: NextRequest) {
  const forwarded = request.headers.get('x-forwarded-host')
  const host = forwarded || request.headers.get('host') || ''
  return host.split(',')[0].trim().toLowerCase().replace(/:\d+$/, '')
}

function isPublicPath(pathname: string) {
  if (PUBLIC_PREFIXES.some(prefix => pathname.startsWith(prefix))) return true
  return /\.[a-z0-9]+$/i.test(pathname)
}

function matchesPrefix(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

function rewritePath(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone()
  url.pathname = pathname
  return NextResponse.rewrite(url)
}

function redirectToHost(request: NextRequest, host: string, pathname?: string, status = 308) {
  const url = request.nextUrl.clone()
  url.protocol = 'https:'
  url.hostname = host
  url.port = ''
  if (pathname) url.pathname = pathname
  return NextResponse.redirect(url, status)
}

function redirectPath(request: NextRequest, pathname: string, status = 308) {
  const url = request.nextUrl.clone()
  url.pathname = pathname
  return NextResponse.redirect(url, status)
}

export async function middleware(request: NextRequest) {
  const host = normalizedHost(request)
  const { pathname } = request.nextUrl

  if (ARTIFACT_RENDER_HOST && host === ARTIFACT_RENDER_HOST) {
    if (pathname.startsWith('/api/artifacts/render/')) return NextResponse.next()
    return new NextResponse('Not found', { status: 404 })
  }

  // Old wwwish domain still lands on the Sand project folder.
  if (WWWISH_PROJECT_HOSTS.has(host)) {
    return redirectToHost(request, CANONICAL_SITE_HOST, wwwishHostRedirectPath(pathname))
  }

  if (host === `www.${CANONICAL_SITE_HOST}` || LEGACY_SAND_HOSTS.has(host)) {
    return redirectToHost(request, CANONICAL_SITE_HOST)
  }

  // fffforum.com moved to exploders.club. Same path, so old links and
  // magic links already in an inbox still land.
  if (LEGACY_FORUM_HOSTS.has(host)) {
    return redirectToHost(request, FORUM_SITE_HOST)
  }

  if (isPublicPath(pathname)) return NextResponse.next()

  // The forum front door is an email, never a site password.
  if (pathname === '/forum/gate') return redirectPath(request, '/forum')

  // Forum hosts keep the forum product. Legacy Sand paths → canonical host.
  if (FORUM_HOST_SET.has(host)) {
    if (
      matchesPrefix(pathname, '/sand')
      || matchesPrefix(pathname, WWWISH_PREFIX)
      || matchesPrefix(pathname, '/api/artifacts')
    ) {
      const dest = matchesPrefix(pathname, WWWISH_PREFIX)
        ? pathname
        : stripSandPrefix(pathname)
      return redirectToHost(request, CANONICAL_SITE_HOST, dest)
    }

    // Invite links: exploders.club/i/k7m2xqp opens the front page on that seat.
    const invite = pathname.match(/^\/i\/([a-z0-9-]+)\/?$/i)
    if (invite) {
      const url = request.nextUrl.clone()
      url.pathname = '/'
      url.search = ''
      url.searchParams.set('invite', invite[1].toLowerCase())
      return NextResponse.redirect(url, 307)
    }

    if (pathname === '/') return rewritePath(request, '/forum')
    return NextResponse.next()
  }

  // Hidden app folders — send leftover /sand and /wvrld URLs to their public form.
  if (matchesPrefix(pathname, '/sand')) {
    return redirectPath(request, stripSandPrefix(pathname))
  }
  if (
    pathname === '/all'
    || pathname === '/all/'
    || pathname === '/wvrld/all'
    || pathname === '/wvrld/all/'
  ) {
    return redirectPath(request, '/latest')
  }

  // Folder names are the path: /spotify, /pieratt/spotify.
  // Old /music and ?kind=music addresses redirect there.
  const folder = oldeFolderRoute(pathname, request.nextUrl.searchParams.get('kind'))
  if (folder?.type === 'redirect') {
    const url = request.nextUrl.clone()
    url.pathname = folder.pathname
    url.searchParams.delete('kind')
    return NextResponse.redirect(url, 308)
  }
  if (folder?.type === 'rewrite') {
    const url = request.nextUrl.clone()
    url.pathname = folder.pathname
    url.searchParams.set('kind', folder.kind)
    return NextResponse.rewrite(url)
  }

  if (matchesPrefix(pathname, '/wvrld')) {
    const house = rewriteWvrldHouseProfile(pathname)
    if (house) return rewritePath(request, house)
    // The house profile's internal path. Stripping it to /wvrld 308s
    // back into the rewrite and the client router can collapse that
    // loop onto the front page.
    if (pathname === '/wvrld/wvrld') return NextResponse.next()
    return redirectPath(request, stripWvrldPrefix(pathname))
  }

  // Retired /oldetech prefix. APIs moved to /api/*.
  if (matchesPrefix(pathname, '/oldetech')) {
    const rest = stripWvrldPrefix(pathname)
    return redirectPath(request, rest)
  }

  // Shelved wwwishyouwerehere project — public prefix, app code under /sand.
  if (matchesPrefix(pathname, WWWISH_PREFIX)) {
    return rewritePath(request, wwwishToSandPath(pathname))
  }

  // /{handle}/paper and /{handle}/grid are wvrld pages. Everything else
  // two segments deep is a shelved Sand address.
  const isPaper = /^\/[^/]+\/(paper|grid)\/?$/.test(pathname)
  const sandLegacy = isPaper ? null : legacySandRedirectPath(pathname)
  if (sandLegacy) return redirectPath(request, sandLegacy)
  if (isPaper) return rewritePath(request, `/wvrld${pathname.replace(/\/$/, '')}`)

  // Canonical URLs have no /wvrld prefix. App code still lives under /wvrld/*.
  // Home is /wvrld/home internally so public /wvrld can be the house profile.
  if (shouldRewriteToWvrldApp(pathname)) {
    // On this site the front page is IMMORTAL, in place of Wvrld's own.
    const dest = pathname === '/' ? '/wvrld/immortal' : `/wvrld${pathname}`
    return rewritePath(request, dest)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
}
