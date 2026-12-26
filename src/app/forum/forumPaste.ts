/**
 * Page-level pastes: pictures, and a link pasted on its own. The open composer
 * takes them immediately. If none is open (the front page), they wait until
 * New Post mounts.
 */

type Listener = (files: File[]) => void

const listeners = new Set<Listener>()
let queued: File[] = []

export function publishForumImages(files: File[]): boolean {
  if (!files.length) return false
  if (listeners.size === 0) {
    queued = [...queued, ...files]
    return false
  }
  for (const listener of listeners) listener(files)
  return true
}

export function subscribeForumImages(listener: Listener) {
  listeners.add(listener)
  if (queued.length) {
    const files = queued
    queued = []
    listener(files)
  }
  return () => {
    listeners.delete(listener)
  }
}

type LinkListener = (url: string) => void

const linkListeners = new Set<LinkListener>()
let queuedLink: string | null = null

/** A link pasted onto the page, outside any box. True when a composer was there to take it. */
export function publishForumLink(url: string): boolean {
  if (linkListeners.size === 0) {
    queuedLink = url
    return false
  }
  for (const listener of linkListeners) listener(url)
  return true
}

export function subscribeForumLinks(listener: LinkListener) {
  linkListeners.add(listener)
  if (queuedLink) {
    const url = queuedLink
    queuedLink = null
    listener(url)
  }
  return () => {
    linkListeners.delete(listener)
  }
}
