/** Open the tab-row composer and, optionally, drop a paste into it. */
export const OLDE_COMPOSE_EVENT = 'olde:compose-request'

/** Drop a paste into the open Emend form instead of opening a new post. */
export const OLDE_EMEND_PASTE_EVENT = 'olde:emend-paste'

export type OldeComposeDetail = {
  text?: string
  image?: File | null
  images?: File[]
}

function oldeDraftKey(replyToId?: number) {
  return replyToId ? `olde-draft:reply:${replyToId}` : 'olde-draft:compose'
}

export function readOldeDraft(replyToId?: number) {
  try {
    return localStorage.getItem(oldeDraftKey(replyToId)) ?? ''
  } catch {
    return ''
  }
}

export function writeOldeDraft(text: string, replyToId?: number) {
  try {
    const key = oldeDraftKey(replyToId)
    if (text.trim()) localStorage.setItem(key, text)
    else localStorage.removeItem(key)
  } catch {
    /* private mode */
  }
}

export function clearOldeDraft(replyToId?: number) {
  try {
    localStorage.removeItem(oldeDraftKey(replyToId))
  } catch {
    /* private mode */
  }
}
