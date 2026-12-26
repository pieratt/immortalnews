// Background service worker for the wvrld extension.
//
// Two jobs:
//   1. Tabs helper — list open mosaic-desk URLs (YouTube, X, Instagram,
//      Spotify, Amazon) so the site can pull them into the pending chip.
//   2. Add to wvrld — POST the current tab to /api/quotes as a link dump,
//      same filing path as a ⌘V paste.
//
// Message API:
//   wvrld/ping | WVRLD_PING     → { version, ok }
//   wvrld/get-tabs | WVRLD_GET_TABS → { ok, tabs }
//   wvrld/session               → { ok, signedIn, origin }
//   wvrld/add { url }           → { ok, id, quote } | { ok: false, error }

import { DESK_LABEL, isWvrldDeskUrl, wvrldDeskKindFromUrl } from '../lib/acceptedUrls.js'

const VERSION = '1.2.1'

const WVRLD_TAB_MATCHES = [
  'http://localhost:3010/*',
  'http://localhost:3000/*',
  'https://wvrld.com/*',
  'https://*.wvrld.com/*',
]

const WVRLD_ORIGINS = [
  'http://localhost:3010',
  'http://localhost:3000',
  'https://wvrld.com',
  'https://www.wvrld.com',
]

let tabBroadcastTimer = null

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false

  switch (msg.type) {
    case 'WVRLD_PING':
    case 'wvrld/ping':
      sendResponse({ version: VERSION, ok: true })
      return false

    case 'WVRLD_GET_TABS':
    case 'wvrld/get-tabs':
      listDeskTabs(sender)
        .then(tabs => sendResponse({ ok: true, tabs }))
        .catch(error => sendResponse({ ok: false, error: error?.message || 'Unable to read tabs' }))
      return true

    case 'wvrld/session':
      resolveWvrldOrigin()
        .then(origin => checkSession(origin).then(signedIn => sendResponse({ ok: true, signedIn, origin })))
        .catch(error => sendResponse({ ok: false, signedIn: false, error: error?.message || 'session failed' }))
      return true

    case 'wvrld/add': {
      const url = typeof msg.url === 'string' ? msg.url.trim() : ''
      if (!isWvrldDeskUrl(url)) {
        sendResponse({ ok: false, error: 'unsupported_url' })
        return false
      }
      addToWvrld(url)
        .then(sendResponse)
        .catch(error => sendResponse({
          ok: false,
          error: error?.message || 'add failed',
        }))
      return true
    }

    default:
      return false
  }
})

function serializeTab(tab) {
  const kind = wvrldDeskKindFromUrl(tab.url || '')
  return {
    id: tab.id,
    title: tab.title || tab.url,
    url: tab.url,
    favIconUrl: tab.favIconUrl || '',
    kind,
    label: kind ? DESK_LABEL[kind] : '',
    active: Boolean(tab.active),
  }
}

async function listDeskTabs(sender) {
  const query = typeof sender?.tab?.windowId === 'number'
    ? { windowId: sender.tab.windowId }
    : { lastFocusedWindow: true }
  const currentTabId = sender?.tab?.id
  const tabs = await chrome.tabs.query(query)

  return tabs
    .filter(tab => tab.id !== currentTabId)
    .filter(tab => typeof tab.url === 'string' && isWvrldDeskUrl(tab.url))
    .map(serializeTab)
}

function originOf(url) {
  try { return new URL(url).origin } catch { return '' }
}

const localWvrldCache = new Map()

/**
 * localhost:3000 on this machine is another site (pieratt.com). Its
 * /api/quotes 404s, and the old picker treated any active localhost tab
 * in any window as wvrld — so every post failed with a blank error.
 * A local origin counts only when you're looking at it, and only when
 * that server actually speaks the quotes API.
 */
async function isLocalWvrld(origin) {
  if (localWvrldCache.has(origin)) return localWvrldCache.get(origin)
  let ok = false
  try {
    const res = await fetch(`${origin}/api/quotes`, { credentials: 'omit' })
    if (res.ok) {
      const data = await res.json().catch(() => null)
      ok = Boolean(data && Array.isArray(data.authors))
    }
  } catch { /* not wvrld */ }
  localWvrldCache.set(origin, ok)
  return ok
}

async function resolveWvrldOrigin() {
  const open = await chrome.tabs.query({ url: WVRLD_TAB_MATCHES })
  let focusedId = null
  try {
    focusedId = (await chrome.windows.getLastFocused())?.id ?? null
  } catch { /* fall through to production */ }

  const local = open.find(tab => {
    const origin = originOf(tab.url || '')
    return origin.startsWith('http://localhost:') && tab.active && tab.windowId === focusedId
  })
  if (local) {
    const origin = originOf(local.url)
    if (await isLocalWvrld(origin)) return origin
  }

  const prod = open.find(tab => originOf(tab.url || '') === 'https://wvrld.com')
    || open.find(tab => originOf(tab.url || '') === 'https://www.wvrld.com')
  if (prod) return originOf(prod.url)
  return 'https://wvrld.com'
}

async function checkSession(origin) {
  const res = await fetch(`${origin}/api/auth/session`, { credentials: 'include' })
  if (!res.ok) return false
  const data = await res.json().catch(() => null)
  return Boolean(data?.user?.email)
}

async function openSignIn(origin, url) {
  try {
    await chrome.tabs.create({ url: `${origin}/?add=${encodeURIComponent(url)}` })
  } catch { /* the popup still tells them to sign in */ }
  return { ok: false, error: 'login_required', origin }
}

function interpretFile(status, data, networkError, origin, url) {
  if (networkError) return { ok: false, error: networkError, origin }
  if (status === 401) return openSignIn(origin, url)
  if (!status || status >= 300) {
    return { ok: false, error: data?.error || `http_${status || 0}`, origin }
  }
  const id = typeof data?.id === 'number' ? data.id : null
  broadcastToWvrld({
    type: 'wvrld/filed',
    id,
    quote: data?.quote || null,
    url,
  })
  return { ok: true, id, quote: data?.quote || null, origin }
}

/** Same-origin post from an open wvrld tab, so the session cookie is sent. */
async function fileFromPage(url, token, origin) {
  const tabs = await chrome.tabs.query({ url: `${origin}/*` })
  const tab = tabs.find(item => typeof item.id === 'number')
  if (!tab?.id) return null
  try {
    const reply = await chrome.tabs.sendMessage(tab.id, {
      type: 'wvrld/file',
      url,
      clientToken: token,
    })
    if (!reply || typeof reply.status !== 'number') return null
    return interpretFile(reply.status, reply.data || {}, reply.error || '', reply.origin || origin, url)
  } catch {
    return null
  }
}

async function addToWvrld(url) {
  const origin = await resolveWvrldOrigin()
  const token = crypto.randomUUID()
  const viaPage = await fileFromPage(url, token, origin)
  if (viaPage) return viaPage

  let res
  try {
    res = await fetch(`${origin}/api/quotes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ text: url, links: true, clientToken: token }),
    })
  } catch (error) {
    return { ok: false, error: error?.message || 'network', origin }
  }

  const data = await res.json().catch(() => ({}))
  return interpretFile(res.status, data, '', origin, url)
}

function broadcastToWvrld(msg) {
  chrome.tabs.query({ url: WVRLD_TAB_MATCHES }).then(tabs => {
    for (const tab of tabs) {
      if (typeof tab.id !== 'number') continue
      chrome.tabs.sendMessage(tab.id, { source: 'wvrld-bg', ...msg }).catch(() => {})
    }
  }).catch(() => {})
}

function scheduleTabsChangedBroadcast() {
  if (tabBroadcastTimer) clearTimeout(tabBroadcastTimer)
  tabBroadcastTimer = setTimeout(() => {
    tabBroadcastTimer = null
    broadcastTabsChanged().catch(error => console.warn('[wvrld] tab broadcast failed', error))
  }, 250)
}

async function broadcastTabsChanged() {
  const wvrldTabs = await chrome.tabs.query({ url: WVRLD_TAB_MATCHES })
  await Promise.all(wvrldTabs.map(async tab => {
    if (!tab.id) return
    try {
      const tabs = await listDeskTabs({ tab })
      await chrome.tabs.sendMessage(tab.id, {
        type: 'WVRLD_TABS_CHANGED',
        payload: { ok: true, tabs },
      })
    } catch { /* tab may not have the bridge yet */ }
  }))
}

chrome.tabs.onCreated.addListener(scheduleTabsChangedBroadcast)
chrome.tabs.onRemoved.addListener(scheduleTabsChangedBroadcast)
chrome.tabs.onAttached.addListener(scheduleTabsChangedBroadcast)
chrome.tabs.onDetached.addListener(scheduleTabsChangedBroadcast)
chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.url || changeInfo.title || changeInfo.favIconUrl || changeInfo.status === 'complete') {
    scheduleTabsChangedBroadcast()
  }
})
chrome.tabs.onActivated.addListener(scheduleTabsChangedBroadcast)
chrome.windows.onFocusChanged.addListener(scheduleTabsChangedBroadcast)
