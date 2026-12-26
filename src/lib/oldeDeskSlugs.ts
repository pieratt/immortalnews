/**
 * Public folder paths. The dock name is the URL:
 * `/pieratt?kind=music` is `/pieratt/spotify`.
 * Internal kinds stay as they are; only the address changes.
 */

import { WRLD_GLOBAL_RESERVED, WRLD_TOP_LEVEL } from '@/lib/wvrldRoutes'

/** Desk id → path segment, matching the folder label. */
export const OLDE_DESK_SLUG = {
  tweets: 'x',
  instagram: 'instagram',
  music: 'spotify',
  video: 'youtube',
  amazon: 'amazon',
  xusers: 'profiles',
  tumblr: 'tumblr',
  chat: 'chat',
  images: 'jpg',
  wikipedia: 'wikipedia',
  websites: 'www',
  radio: 'vvorldwide',
  pdf: 'pdf',
  gif: 'gif',
} as const

export type OldeDeskSlugId = keyof typeof OLDE_DESK_SLUG

/** Path segment or old `?kind=` token → desk. Words live on Amazon. */
const TOKEN_TO_DESK: Record<string, OldeDeskSlugId> = {
  tweets: 'tweets',
  x: 'tweets',
  instagram: 'instagram',
  music: 'music',
  spotify: 'music',
  video: 'video',
  youtube: 'video',
  amazon: 'amazon',
  words: 'amazon',
  xusers: 'xusers',
  profiles: 'xusers',
  tumblr: 'tumblr',
  chat: 'chat',
  images: 'images',
  jpg: 'images',
  wikipedia: 'wikipedia',
  websites: 'websites',
  www: 'websites',
  radio: 'radio',
  vvorldwide: 'radio',
  pdf: 'pdf',
  gif: 'gif',
}

const CANONICAL_SLUGS = new Set<string>(Object.values(OLDE_DESK_SLUG))

export function oldeDeskSlug(desk: string): string | null {
  return OLDE_DESK_SLUG[desk as OldeDeskSlugId] ?? null
}

export function oldeDeskFromSlug(slug: string): OldeDeskSlugId | null {
  const desk = TOKEN_TO_DESK[slug.trim().toLowerCase()]
  return desk ?? null
}

/** True when this segment is the canonical folder name, not an old alias. */
export function oldeIsCanonicalFolderSlug(slug: string): boolean {
  return CANONICAL_SLUGS.has(slug.trim().toLowerCase())
}

/**
 * One desk from a kind list. Mixed desks stay unresolved so a
 * combined filter is not collapsed into a single folder path.
 */
export function oldeDeskFromKindList(kinds: string[]): OldeDeskSlugId | null {
  if (!kinds.length) return null
  let desk: OldeDeskSlugId | null = null
  for (const kind of kinds) {
    const next = oldeDeskFromSlug(kind)
    if (!next) return null
    if (desk && desk !== next) return null
    desk = next
  }
  return desk
}

function cleanPath(pathname: string) {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1)
  return pathname || '/'
}

/** Browser path. Internal `/wvrld/home` is `/`. The house profile's
    own folder (`/wvrld/spotify`) stays, because `/wvrld` is that member. */
export function oldePublicPath(pathname: string) {
  if (pathname === '/wvrld/home' || pathname === '/wvrld/home/') return '/'
  if (pathname === '/wvrld/wvrld' || pathname === '/wvrld/wvrld/') return '/wvrld'
  if (!pathname.startsWith('/wvrld/')) return cleanPath(pathname)
  const rest = pathname.slice('/wvrld/'.length).replace(/\/$/, '')
  const head = rest.split('/')[0]?.toLowerCase() ?? ''
  if (head && oldeIsCanonicalFolderSlug(head) && !rest.includes('/')) return `/wvrld/${head}`
  return cleanPath(`/${rest}`)
}

function pathParts(pathname: string) {
  return oldePublicPath(pathname).split('/').filter(Boolean)
}

function blockedProfileHead(head: string) {
  if (head === 'home') return true
  if (WRLD_TOP_LEVEL.has(head)) return true
  if (WRLD_GLOBAL_RESERVED.has(head) && head !== 'wvrld') return true
  return false
}

/** `/pieratt` or `/pieratt/spotify` or `/wvrld` → the profile root. */
export function oldeProfileBase(pathname: string): string | null {
  const parts = pathParts(pathname)
  if (!parts.length) return null
  const head = parts[0].toLowerCase()
  if (head === 'wvrld') {
    if (parts.length === 1) return '/wvrld'
    if (parts.length === 2 && oldeDeskFromSlug(parts[1])) return '/wvrld'
    return null
  }
  if (parts.length === 2 && oldeDeskFromSlug(parts[1])) {
    if (blockedProfileHead(head)) return null
    return `/${parts[0]}`
  }
  if (parts.length === 1) {
    if (oldeDeskFromSlug(head)) return null
    if (blockedProfileHead(head)) return null
    return `/${parts[0]}`
  }
  return null
}

/** A site-root folder (`/spotify`), not a profile and not `/`. */
export function oldeIsSiteFolderPath(pathname: string) {
  const parts = pathParts(pathname)
  return parts.length === 1 && oldeDeskFromSlug(parts[0]) != null
}

/** Folder named by this path, if it has one. */
export function oldeDeskOnPath(pathname: string): OldeDeskSlugId | null {
  const parts = pathParts(pathname)
  if (parts.length === 1) {
    const head = parts[0].toLowerCase()
    if (head === 'wvrld') return null
    return oldeDeskFromSlug(head)
  }
  if (parts.length === 2) return oldeDeskFromSlug(parts[1])
  return null
}

/** Home, member pages, and the queue take `/spotify`. Binary and source keep `?kind=`. */
export function oldeUsesFolderSlugs(basePath: string) {
  const path = oldePublicPath(basePath)
  if (path === '/' || path === '/queue') return true
  return oldeProfileBase(path) === path
}

/**
 * Folder address. An empty kind list is the profile root or `/`
 * (the X desk). An explicit desk is `/{slug}`.
 */
export function oldeFolderHref(basePath: string, kinds: string[], query = '') {
  const suffix = query ? (query.startsWith('?') ? query : `?${query}`) : ''
  const base = oldePublicPath(basePath)
  const profile = oldeProfileBase(basePath)
  const root = base === '/queue' || base.startsWith('/queue/') ? '/queue' : (profile ?? '')
  const desk = oldeDeskFromKindList(kinds)
  const path = desk ? `${root}/${oldeDeskSlug(desk)}` : (root || '/')
  return `${path}${suffix}`
}

export type OldeFolderRoute =
  | { type: 'redirect'; pathname: string }
  | { type: 'rewrite'; pathname: string; kind: string }

/**
 * Map a public folder URL onto the page that already renders it.
 * Old names (`/music`, `?kind=music`) redirect to the folder name.
 */
export function oldeFolderRoute(pathname: string, kindParam: string | null): OldeFolderRoute | null {
  const path = cleanPath(pathname)
  const parts = path.split('/').filter(Boolean)
  const kindDesk = kindParam
    ? oldeDeskFromKindList(kindParam.split(',').map(part => part.trim()).filter(Boolean))
    : null

  if (parts.length === 0) {
    if (!kindDesk) return null
    return { type: 'redirect', pathname: `/${oldeDeskSlug(kindDesk)}` }
  }

  if (parts.length === 1 && parts[0].toLowerCase() === 'wvrld') {
    if (!kindDesk) return null
    return { type: 'redirect', pathname: `/wvrld/${oldeDeskSlug(kindDesk)}` }
  }

  if (parts.length === 1) {
    const head = parts[0]
    const slugDesk = oldeDeskFromSlug(head)
    if (slugDesk) {
      const canonical = oldeDeskSlug(slugDesk)!
      if (!oldeIsCanonicalFolderSlug(head) || kindParam) {
        return { type: 'redirect', pathname: `/${canonical}` }
      }
      return { type: 'rewrite', pathname: '/wvrld/home', kind: slugDesk }
    }
    if (kindDesk && (head.toLowerCase() === 'queue' || !blockedProfileHead(head.toLowerCase()))) {
      return { type: 'redirect', pathname: `/${head}/${oldeDeskSlug(kindDesk)}` }
    }
    return null
  }

  if (parts.length !== 2) return null
  const [head, slug] = parts
  const headLower = head.toLowerCase()
  const slugDesk = oldeDeskFromSlug(slug)
  if (headLower === 'wvrld') {
    if (!slugDesk) return null
    const canonical = oldeDeskSlug(slugDesk)!
    if (!oldeIsCanonicalFolderSlug(slug) || kindParam) {
      return { type: 'redirect', pathname: `/wvrld/${canonical}` }
    }
    return { type: 'rewrite', pathname: '/wvrld/wvrld', kind: slugDesk }
  }
  if (headLower === 'queue') {
    if (!slugDesk) return null
    const canonical = oldeDeskSlug(slugDesk)!
    if (!oldeIsCanonicalFolderSlug(slug) || kindParam) {
      return { type: 'redirect', pathname: `/queue/${canonical}` }
    }
    return { type: 'rewrite', pathname: '/wvrld/queue', kind: slugDesk }
  }
  if (blockedProfileHead(headLower)) return null
  if (slugDesk) {
    const canonical = oldeDeskSlug(slugDesk)!
    if (!oldeIsCanonicalFolderSlug(slug) || kindParam) {
      return { type: 'redirect', pathname: `/${head}/${canonical}` }
    }
    return { type: 'rewrite', pathname: `/wvrld/${head}`, kind: slugDesk }
  }
  return null
}
