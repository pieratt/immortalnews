// Bridge content script — runs on wvrld pages (localhost + wvrld.com).
//
// It keeps the page independent from the extension ID by translating
// window.postMessage calls into chrome.runtime messages.
//
// Context-invalidation handling: when the user reloads the extension at
// chrome://extensions, every existing content script becomes orphaned.
// chrome.runtime.* throws "Extension context invalidated" for every
// subsequent call. We detect that, announce it to the page, then no-op.

const TAG = '[wvrld-bridge]'
const PAGE_SOURCE = 'wvrld-page'
const EXT_SOURCE = 'wvrld-ext'
const LEGACY_PAGE_TYPES = new Set(['WVRLD_PING', 'WVRLD_GET_TABS'])

let invalidated = false

function isContextInvalidatedError(e) {
  const msg = e && (e.message || String(e)) || ''
  return /Extension context invalidated|Extension context was invalidated|message port closed/i.test(msg)
}

function markInvalidated() {
  if (invalidated) return
  invalidated = true
  console.warn(TAG, 'extension reloaded — bridge orphaned; page needs reload')
  try {
    window.postMessage({
      source: EXT_SOURCE,
      type: 'bridge/invalidated',
      payload: { message: 'Extension was reloaded — refresh this page to reconnect.' },
    }, '*')
  } catch { /* ignore */ }
}

try {
  window.postMessage({ source: EXT_SOURCE, type: 'bridge/ready' }, '*')
  window.postMessage({ type: 'WVRLD_EXTENSION_READY' }, '*')
} catch { /* ignore */ }

window.addEventListener('message', (event) => {
  if (event.source !== window) return
  const data = event.data
  if (!data || typeof data !== 'object') return
  const isLegacyTabsMessage = LEGACY_PAGE_TYPES.has(data.type)
  if (data.source !== PAGE_SOURCE && !isLegacyTabsMessage) return

  if (invalidated) {
    window.postMessage({
      source: EXT_SOURCE,
      type: 'bridge/invalidated',
      payload: { message: 'Extension was reloaded — refresh this page to reconnect.' },
    }, '*')
    return
  }

  if (data.type === 'WVRLD_PING') {
    window.postMessage({ type: 'WVRLD_PONG' }, '*')
  }

  try {
    chrome.runtime.sendMessage(data, (reply) => {
      const err = chrome.runtime.lastError
      if (err) {
        if (isContextInvalidatedError(err)) {
          markInvalidated()
        } else {
          console.warn(TAG, 'send error', err.message)
        }
        return
      }
      if (reply !== undefined) {
        if (data.type === 'WVRLD_GET_TABS') {
          window.postMessage({ type: 'WVRLD_TABS_RESULT', payload: reply }, '*')
        } else if (data.type !== 'WVRLD_PING') {
          window.postMessage({ source: EXT_SOURCE, type: data.type + ':reply', payload: reply }, '*')
        }
      }
    })
  } catch (e) {
    if (isContextInvalidatedError(e)) {
      markInvalidated()
    } else {
      console.warn(TAG, 'sendMessage failed', e)
    }
  }
})

async function fileOnThisPage(message) {
  const url = typeof message.url === 'string' ? message.url : ''
  const clientToken = typeof message.clientToken === 'string' ? message.clientToken : ''
  try {
    const res = await fetch('/api/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ text: url, links: true, clientToken }),
    })
    const data = await res.json().catch(() => ({}))
    return { status: res.status, data, origin: location.origin }
  } catch (error) {
    return { status: 0, error: error?.message || 'network', origin: location.origin }
  }
}

try {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== 'object') return
    if (message.type === 'wvrld/file') {
      fileOnThisPage(message).then(sendResponse)
      return true
    }
    try {
      window.postMessage({ source: EXT_SOURCE, type: message.type, payload: message }, '*')
    } catch { /* page may be navigating away */ }
  })
} catch (e) {
  if (isContextInvalidatedError(e)) markInvalidated()
}
