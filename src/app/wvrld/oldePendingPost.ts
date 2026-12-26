/**
 * Stage a page-level paste on the utility bar instead of opening the
 * compose modal. Enter confirms; the same chip then narrates the post.
 */

import { extractOldeUrls, oldeKind, isOldeMosaicKind, type OldeKind } from '@/lib/oldeLinks'
import { oldeFilterQuery, type OldePageView } from '@/lib/oldeTechShared'
import {
  oldeDeskOnPath,
  oldeFolderHref,
  oldeIsSiteFolderPath,
  oldeProfileBase,
  oldePublicPath,
} from '@/lib/oldeDeskSlugs'

export { oldePublicPath }

export const OLDE_PENDING_EVENT = 'olde:pending-post'
export const OLDE_PENDING_CONFIRM_EVENT = 'olde:pending-confirm'
export const OLDE_FEED_INSERT_EVENT = 'olde:feed-insert'
/** Drop optimistic rows so a refreshed server feed can show the filed post. */
export const OLDE_FEED_SETTLE_EVENT = 'olde:feed-settle'
/** Drop one optimistic row after a delete so it cannot reappear over the hole. */
export const OLDE_FEED_REMOVE_EVENT = 'olde:feed-remove'

export type OldeFeedRemoveDetail = { id: number }

const POSTED_FOLDER_NAME: Record<OldeKind, string> = {
  words: 'Amazon',
  pdf: 'pdf',
  chat: 'Chat',
  music: 'Spotify',
  video: 'YouTube',
  images: 'jpg',
  tweets: 'X',
  amazon: 'Amazon',
  instagram: 'Instagram',
  xusers: 'Profiles',
  tumblr: 'Tumblr',
  wikipedia: 'Wikipedia',
  websites: 'www',
  gif: 'GIF',
  radio: 'vvorldwide',
}

/** Confirmation copy: the folder the post actually landed in. */
export function oldePostedFolderStatus(kind: OldeKind): string {
  const desk = oldeDeskKind(kind, 'mosaic') ?? kind
  return `Posted to ${POSTED_FOLDER_NAME[desk] ?? POSTED_FOLDER_NAME[kind]}`
}

/** A refused post. Never the confirmation line — that one means the row is on the folder. */
export function oldeSubmitErrorStatus(code: string): string {
  switch (code) {
    case 'empty_quote':
      return 'Nothing to post.'
    case 'empty_links':
      return 'That link didn’t file.'
    case 'bad_image':
      return 'The picture would not take — try again.'
    case 'missing_parent':
      return 'That reply has nothing to hang on.'
    case 'bad_request':
      return 'That didn’t file — try again.'
    default:
      return 'The press jammed — try again.'
  }
}

export type OldePendingPayload = {
  artifactId: string
  text: string
  images: File[]
  kind: OldeKind
}

export type OldeFeedInsertDetail = {
  quote: Record<string, unknown>
}

let pending: OldePendingPayload | null = null

export function peekOldePending(): OldePendingPayload | null {
  return pending
}

export function stageOldePending(next: OldePendingPayload) {
  pending = next
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(OLDE_PENDING_EVENT, { detail: next }))
}

export function clearOldePending(artifactId?: string) {
  if (artifactId && pending?.artifactId !== artifactId) return
  pending = null
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(OLDE_PENDING_EVENT, { detail: null }))
}

export function takeOldePending(artifactId?: string): OldePendingPayload | null {
  if (artifactId && pending?.artifactId !== artifactId) return null
  const held = pending
  pending = null
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OLDE_PENDING_EVENT, { detail: null }))
  }
  return held
}

/** Hidden mixed mosaic — `/latest`. The heartbeat left of the folders opens it. */
export function oldeIsAllPath(pathname: string) {
  const path = oldePublicPath(pathname)
  return path === '/latest' || path === '/all'
}

/** Member directory — `/users`. The top-left user mark opens it. */
export function oldeIsUsersPath(pathname: string) {
  return oldePublicPath(pathname) === '/users'
}

/** About desk — `/about`. The ? mark opens it. */
export function oldeIsAboutPath(pathname: string) {
  return oldePublicPath(pathname) === '/about'
}

/** Member profile (`/pieratt`, `/pieratt/spotify`, house `/wvrld`). */
export function oldeIsProfilePath(pathname: string) {
  return oldeProfileBase(pathname) != null
}

export function oldeKindFromPaste(text: string, hasImages: boolean): OldeKind {
  const urls = extractOldeUrls(text)
  if (urls.length) {
    return oldeKind({
      links: urls.map(url => ({ url, kind: 'card' as const })),
    })
  }
  if (hasImages) return 'images'
  return 'words'
}

const LINK_DESKS: OldeKind[] = ['tweets', 'instagram', 'video', 'music', 'amazon']

/** Mosaic files plain notes on the Amazon/words desk. */
export function oldeDeskKind(kind: OldeKind, view: OldePageView): OldeKind | null {
  if (view === 'mosaic') {
    if (kind === 'xusers') return 'xusers'
    if (kind === 'tumblr') return 'tumblr'
    if (kind === 'chat' || kind === 'images' || kind === 'pdf' || kind === 'gif' || kind === 'wikipedia' || kind === 'websites' || kind === 'radio') return kind
    if (kind === 'words' || kind === 'amazon') return 'amazon'
    if (isOldeMosaicKind(kind)) return kind
    return null
  }
  if (kind === 'images' || LINK_DESKS.includes(kind) || kind === 'words') return kind
  return kind
}

export function oldeCurrentDeskKind(search: string, view: OldePageView, pathname = ''): OldeKind | null {
  const fromPath = pathname ? oldeDeskOnPath(pathname) : null
  if (fromPath) return fromPath
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const kinds = (params.get('kind') || '')
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
  if (view === 'mosaic') {
    if (kinds.includes('xusers')) return 'xusers'
    if (kinds.includes('tumblr')) return 'tumblr'
    if (kinds.includes('chat')) return 'chat'
    if (kinds.includes('images')) return 'images'
    if (kinds.includes('pdf')) return 'pdf'
    if (kinds.includes('wikipedia')) return 'wikipedia'
    if (kinds.includes('websites')) return 'websites'
    if (kinds.includes('gif')) return 'gif'
    if (kinds.includes('radio')) return 'radio'
    const pick = kinds.find(isOldeMosaicKind)
    return pick ?? 'tweets'
  }
  if (kinds.length === 1) return kinds[0] as OldeKind
  return null
}

/**
 * Folder to open before posting. Null when the current desk already
 * matches, or when the paste has no destination desk (plain notes on
 * mosaic stay put).
 */
export function oldePendingFolderHref(input: {
  pathname: string
  search: string
  view: OldePageView
  kind: OldeKind
  text: string
  hasImages: boolean
}): string | null {
  const urls = extractOldeUrls(input.text)
  const shouldRoute = urls.length > 0 || (input.hasImages && input.view !== 'mosaic')
  if (!shouldRoute) return null
  const target = oldeDeskKind(input.kind, input.view)
  if (!target) return null
  const current = oldeCurrentDeskKind(input.search, input.view, input.pathname)
  if (current === target) return null
  if (input.view === 'mosaic' && target === 'amazon' && current === 'amazon') return null
  const path = oldePublicPath(input.pathname)
  const search = input.search.startsWith('?') ? input.search.slice(1) : input.search
  const allParam = new URLSearchParams(search).get('all')
  // Site /all and a profile All mash — stay so the new tile can land top-left.
  if (path === '/latest' || path === '/all' || allParam === '1' || allParam === 'true') return null
  const profile = oldeProfileBase(path)
  const onQueue = path === '/queue' || path.startsWith('/queue/')
  const onSite = !profile && (path === '/' || oldeIsSiteFolderPath(path))
  if (onQueue) return oldeFolderHref('/queue', [target])
  if (profile || onSite) return oldeFolderHref(profile ?? '/', [target])
  return `${path}${oldeFilterQuery({ kind: [target] })}`
}

/**
 * Confirmation chip destination: the folder for that media, on the
 * profile when the paste happened there, otherwise the site mosaic.
 */
export function oldeConfirmationFolderHref(pathname: string, kind: OldeKind): string {
  // The shelves (the front page and a member's page) and the Rows site
  // have no folders: an Add made there stays there.
  if (/^\/rows(\/|$)/.test(pathname)) return pathname
  if (typeof document !== 'undefined' && document.querySelector('.olde .shelves')) return pathname
  const path = oldePublicPath(pathname)
  const base = oldeProfileBase(path) ?? '/'
  const desk = oldeDeskKind(kind, 'mosaic')
  if (!desk || desk === 'tweets') return base
  return oldeFolderHref(base, [desk])
}

export function oldePendingTitle(text: string, hasImages: boolean) {
  const trimmed = text.trim()
  if (trimmed) return trimmed.length <= 64 ? trimmed : `${trimmed.slice(0, 63)}…`
  if (hasImages) return 'Picture entry'
  return 'New post'
}

/** Ready-chip copy: the pasted URL, kept in original case. */
export function oldePendingReadyStatus(text: string, hasImages: boolean) {
  const url = extractOldeUrls(text)[0]
  if (url) return url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
  const trimmed = text.trim()
  if (trimmed) return trimmed.length <= 80 ? trimmed : `${trimmed.slice(0, 79)}…`
  if (hasImages) return 'Picture ready and waiting'
  return 'Post ready and waiting'
}

export function oldePendingIsLinks(text: string, kind: OldeKind) {
  if (!extractOldeUrls(text).length) return false
  return ['video', 'music', 'tweets', 'chat', 'pdf', 'gif', 'amazon', 'instagram', 'xusers', 'tumblr', 'wikipedia', 'websites', 'radio'].includes(kind)
}

export function announceOldePendingConfirm() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(OLDE_PENDING_CONFIRM_EVENT))
}

export function announceOldeFeedInsert(quote: Record<string, unknown>) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(OLDE_FEED_INSERT_EVENT, { detail: { quote } }))
}

export function announceOldeFeedRemove(id: number) {
  if (typeof window === 'undefined' || !Number.isFinite(id)) return
  window.dispatchEvent(new CustomEvent<OldeFeedRemoveDetail>(OLDE_FEED_REMOVE_EVENT, { detail: { id } }))
}
