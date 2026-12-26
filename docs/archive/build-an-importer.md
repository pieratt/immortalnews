# Build Your Own Browser Importer

> A complete guide for building a Chrome extension-based data importer that scrapes a user's own data from any website and streams it into a React frontend. Written as a prompt you can hand to a coding agent.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                        CONTENTS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  Architecture ··········· three layers and a message bus
  1. Chrome Extension ···· manifest, content script, service worker
  2. React Hook ·········· state machine, storage, the hook template
     └─ Dual Storage ····· how to not lose your users' imports
  3. Frontend ············ one-row ASCII progress UI
  4. Scraping Strategies · API interception vs DOM vs bookmarks
  5. Best Practices ······ tabs, retries, permissions, the hard-won stuff
  6. New Importer ········ step-by-step checklist for adding a source
  7. Failure Modes ······· symptom → cause → fix lookup table

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## Architecture Overview

The system has three layers that communicate via message passing:

```
React Hook (web app)
  ↕  window.postMessage
Content Script (injected on every page)
  ↕  chrome.runtime.sendMessage / chrome.tabs.sendMessage
Background Service Worker (extension)
  ↕  chrome.scripting.executeScript / chrome.tabs.create
Target Website (e.g. x.com, amazon.com)
```

**Why this architecture?** The web app can't access browser tabs or cookies on other domains. The extension can, but its service worker can't render UI. The content script bridges the two — it runs in the web app's page context but can talk to the extension's background.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## 1. Chrome Extension (Manifest V3)

### manifest.json

```json
{
  "manifest_version": 3,
  "name": "My Importer",
  "version": "1.0.0",
  "permissions": ["tabs", "bookmarks", "scripting", "activeTab"],
  "host_permissions": [
    "<all_urls>",
    "*://example.com/*"
  ],
  "background": {
    "service_worker": "background.js"
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["contentScript.js"],
      "run_at": "document_start"
    }
  ],
  "action": {
    "default_title": "My Importer"
  }
}
```

**Critical rules:**
- The `"background"` block is mandatory. Without it, Chrome never loads your service worker and every message fails silently with "Receiving end does not exist."
- List target domains explicitly in `host_permissions` even if you have `<all_urls>`. Some Chrome configurations restrict broad permissions.
- `"run_at": "document_start"` ensures the content script bridge is ready before the web app sends messages.

### contentScript.js — The Bridge

The content script has one job: relay messages between `window.postMessage` (web app) and `chrome.runtime.sendMessage` (background). It runs on every page.

```javascript
(function () {
  // Wrap chrome.runtime.sendMessage with error handling for stale contexts
  function safeSend(message, callback) {
    try {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          console.warn('[importer] Extension context lost — reload the page.',
            chrome.runtime.lastError.message);
          return;
        }
        if (callback) callback(response);
      });
    } catch (e) {
      console.warn('[importer] Extension context invalidated — reload the page.');
    }
  }

  // Web app → background: forward scrape requests
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'MY_SCRAPE_START') {
      safeSend({ type: 'MY_SCRAPE_START' }, (response) => {
        window.postMessage({ type: 'MY_SCRAPE_STARTED', payload: response }, '*');
      });
    }

    if (msg.type === 'MY_SCRAPE_CANCEL') {
      safeSend({ type: 'MY_SCRAPE_CANCEL' }, (response) => {
        window.postMessage({ type: 'MY_SCRAPE_CANCELLED', payload: response }, '*');
      });
    }
  }, false);

  // Background → web app: forward streamed log events
  chrome.runtime.onMessage.addListener((message) => {
    if (!message || !message.type) return;
    if (message.type === 'MY_SCRAPE_LOG') {
      window.postMessage({ type: 'MY_SCRAPE_LOG', payload: message.payload }, '*');
    }
  });

  // Signal that the bridge is ready
  try {
    window.postMessage({ type: 'MY_EXTENSION_READY' }, '*');
  } catch (_) {}
})();
```

**Why `safeSend`?** When a user reinstalls the extension, the content script from the old extension is orphaned — `chrome.runtime` points to a dead context. Without `safeSend`, this throws an uncaught error. The user fix is always: refresh the page.

### background.js — The Scraper

The service worker handles the actual scraping. It receives messages from the content script, opens/creates tabs on the target site, injects scripts to extract data, and streams progress logs back.

```javascript
let scrapeAborted = false;

// --- Helpers ---

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function waitForTabLoad(tabId, timeout) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    }, timeout);
    function listener(id, info) {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
  });
}

function sendLog(originTabId, entry) {
  if (!originTabId) return;
  try {
    chrome.tabs.sendMessage(originTabId, {
      type: 'MY_SCRAPE_LOG', payload: entry
    });
  } catch (_) {}
}

// --- Message handler ---

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return;

  if (message.type === 'MY_SCRAPE_START') {
    runScraper(sender.tab?.id).catch(() => {});
    sendResponse({ ok: true, started: true });
    return true; // keep channel open for async
  }

  if (message.type === 'MY_SCRAPE_CANCEL') {
    scrapeAborted = true;
    sendResponse({ ok: true });
    return;
  }
});

// --- Scraper ---

async function runScraper(originTabId) {
  scrapeAborted = false;
  let ownTab = null;

  const log = (msg, level) => sendLog(originTabId, {
    type: level || 'info', message: msg, ts: Date.now()
  });

  try {
    log('⟳ Opening target site...');

    // Always create a fresh tab. Reusing existing tabs is fragile —
    // they can be discarded, restricted, or have stale permissions.
    ownTab = await chrome.tabs.create({
      url: 'https://example.com/my-data',
      active: true
    });
    const tabId = ownTab.id;

    // Switch focus back to the app tab so user isn't disrupted
    if (originTabId) {
      try { await chrome.tabs.update(originTabId, { active: true }); } catch {}
    }

    log('⟳ Waiting for page to load...');
    await waitForTabLoad(tabId, 25000);
    await sleep(3000);

    if (scrapeAborted) { cleanup(tabId); return; }

    // Check if the user is logged in
    const loginCheck = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => ({
        needsLogin: window.location.href.includes('/login'),
      })
    });

    if (loginCheck[0]?.result?.needsLogin) {
      log('Please log into the site first.', 'login_required');
      cleanup(tabId);
      return;
    }

    log('✓ Logged in');

    // Extract data using MAIN world (accesses page's JS context, cookies, etc.)
    const result = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: async () => {
        // This function runs IN the target page's context.
        // It can call fetch() with the user's cookies, access DOM, etc.
        const items = [];
        const elements = document.querySelectorAll('.item-selector');
        elements.forEach(el => {
          items.push({
            title: el.textContent?.trim() || '',
            url: el.querySelector('a')?.href || '',
          });
        });
        return items;
      }
    });

    const items = result[0]?.result || [];
    log(`✓ Found ${items.length} items`, 'complete');

    // Send final data back as a log event with type 'done'
    sendLog(originTabId, {
      type: 'done',
      message: `Import complete: ${items.length} items`,
      data: items,
      ts: Date.now()
    });

    cleanup(tabId);

  } catch (err) {
    log(`Error: ${err?.message || 'Unknown error'}`, 'error');
    if (ownTab) cleanup(ownTab.id);
  }
}

function cleanup(tabId) {
  try { chrome.tabs.remove(tabId); } catch {}
}
```

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## 2. React Hook — State Machine + Persistence

Every importer follows the same state machine: `idle → running → complete | error | login_required`. The hook posts a message to start, listens for log events and final data, and persists results to IndexedDB + localStorage.

### importUtils.ts — Dual Storage (This Will Save You)

**The problem:** localStorage has a ~5MB limit per origin. A single Twitter import (2000+ bookmarks with metadata) or Kindle import (hundreds of books with full highlight text) can easily exceed this. When `localStorage.setItem` throws a quota error, your entire import is lost — the user just waited 10 minutes watching a progress bar, and now they have nothing.

**What we learned the hard way:**
- localStorage silently fills up across multiple importers. YouTube works fine alone, but then Twitter pushes you over the edge and *both* datasets are at risk.
- `JSON.stringify` on a large dataset can produce a 3-8MB string. You won't know until it blows up in production with a real user's collection.
- IndexedDB has no practical size limit (browsers grant hundreds of MB to GB). It's async, but that's fine — you're not reading it on every render.

**The solution — dual-write, IDB-first read:**
1. **Always write to IndexedDB first** (primary, large capacity, async).
2. **Also try writing to localStorage** as a fast synchronous cache for initial render hydration. If it throws (quota), catch silently — IndexedDB already has the data.
3. **On load, read IndexedDB first** (async). Fall back to localStorage only if IDB fails.
4. Optionally, **trim the localStorage copy** (strip thumbnails, truncate long text fields) so it fits. The full dataset lives in IDB.

This means the worst case is a slightly slower initial render (waiting for the IDB async read instead of instant localStorage). The user never loses data.

```typescript
const STORAGE_PREFIX = 'my-import-';
const IDB_NAME = 'my-imports';
const IDB_STORE = 'data';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function saveImportData<T>(key: string, data: T): boolean {
  // Always write to IndexedDB (async, large capacity)
  idbSet(STORAGE_PREFIX + key, data).catch(e =>
    console.error(`[importer] IDB save failed for ${key}:`, e)
  );

  // Also write to localStorage as a fast sync cache
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(data));
  } catch {
    // localStorage full — IndexedDB has it, that's fine
  }
  return true;
}

export async function loadImportDataAsync<T>(key: string): Promise<T | null> {
  try {
    const idbData = await idbGet<T>(STORAGE_PREFIX + key);
    if (idbData != null) return idbData;
  } catch (e) {
    console.warn(`[importer] IDB load failed for ${key}:`, e);
  }
  // Fall back to localStorage
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearImportData(key: string): void {
  localStorage.removeItem(STORAGE_PREFIX + key);
  idbSet(STORAGE_PREFIX + key, null).catch(() => {});
}

export function makeBar(current: number, total: number, width = 20): string {
  const pct = total > 0 ? current / total : 0;
  const filled = Math.round(pct * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}
```

### useMyImport.ts — The Hook

```typescript
import { useState, useCallback, useEffect, useRef } from 'react';
import { saveImportData, loadImportDataAsync, clearImportData, makeBar } from './importUtils';

type ImportState = 'idle' | 'running' | 'complete' | 'error' | 'login_required';
interface LogEntry { message: string; type?: string; timestamp: number }

const STORAGE_KEY = 'my-source';

export function useMyImport() {
  const [state, setState] = useState<ImportState>('idle');
  const [items, setItems] = useState<any[]>([]);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [bar, setBar] = useState('');
  const cancelledRef = useRef(false);

  // Hydrate from storage on mount
  useEffect(() => {
    loadImportDataAsync<{ items: any[] }>(STORAGE_KEY).then(saved => {
      if (saved?.items?.length) {
        setItems(saved.items);
        setState('complete');
      }
    });
  }, []);

  const addLog = useCallback((message: string, type?: string) => {
    setLog(prev => [...prev, { message, type, timestamp: Date.now() }]);
  }, []);

  const startImport = useCallback(() => {
    setState('running');
    cancelledRef.current = false;
    setItems([]);
    setLog([]);
    setProgress({ current: 0, total: 0 });
    setBar('');
    addLog('Starting import...');
    window.postMessage({ type: 'MY_SCRAPE_START' }, '*');
  }, [addLog]);

  const cancelImport = useCallback(() => {
    cancelledRef.current = true;
    setState('idle');
    addLog('Import cancelled', 'warning');
    window.postMessage({ type: 'MY_SCRAPE_CANCEL' }, '*');
  }, [addLog]);

  const reset = useCallback(() => {
    clearImportData(STORAGE_KEY);
    setState('idle');
    setItems([]);
    setLog([]);
    setProgress({ current: 0, total: 0 });
    setBar('');
  }, []);

  // Listen for log events and final data from the extension
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (event.source !== window) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'MY_SCRAPE_LOG') {
        const entry = msg.payload;
        if (!entry) return;

        addLog(entry.message, entry.type);

        if (entry.type === 'progress') {
          setProgress({ current: entry.current, total: entry.total });
          setBar(makeBar(entry.current, entry.total));
        }

        if (entry.type === 'login_required') {
          setState('login_required');
        }

        if (entry.type === 'error') {
          setState('error');
        }

        if (entry.type === 'done' && entry.data) {
          setItems(entry.data);
          setState('complete');
          saveImportData(STORAGE_KEY, { items: entry.data });
        }
      }
    };

    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [addLog]);

  return {
    state,
    items,
    log,
    progress,
    bar,
    startImport,
    cancelImport,
    reset,
    itemCount: items.length,
  };
}
```

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## 3. Frontend — Import Row UI

Each importer renders as a single row with: status indicator, label (clickable to start/stop/retry), progress bar or item count, and a live log line when running.

```tsx
import { useMyImport } from './useMyImport';

const MONO = "'Geist Mono', monospace";

function asciiBar(pct: number, width = 20): string {
  const filled = Math.round((pct / 100) * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

function ImportRow() {
  const hook = useMyImport();
  const { state, log, progress, itemCount } = hook;
  const isRunning = state === 'running';
  const isComplete = state === 'complete';
  const isError = state === 'error';
  const isIdle = state === 'idle';
  const pct = progress.total > 0
    ? Math.round((progress.current / progress.total) * 100) : 0;

  const handleClick = () => {
    if (isRunning) hook.cancelImport();
    else if (isComplete) { hook.reset(); hook.startImport(); }
    else hook.startImport();
  };

  return (
    <div style={{ fontFamily: MONO, fontSize: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
        {/* Status dot */}
        <span style={{
          width: 14, textAlign: 'center',
          color: isComplete ? '#4ade80' : isError ? '#ef4444' : isRunning ? '#3b82f6' : '#888',
          opacity: isIdle && itemCount === 0 ? 0.25 : 1,
        }}>
          {isComplete ? '✓' : isError ? '✗' : isRunning ? '◉' : '·'}
        </span>

        {/* Clickable label */}
        <span
          onClick={handleClick}
          style={{
            width: 100, cursor: 'pointer',
            color: isRunning ? '#3b82f6' : isError ? '#ef4444' : '#ccc',
            opacity: isComplete ? 0.5 : isIdle ? 0.3 : 0.8,
          }}
          title={isRunning ? 'click to stop' : isComplete ? 'click to redo' : 'click to import'}
        >
          My Source
        </span>

        {/* Progress bar or count */}
        <span style={{ flex: 1 }}>
          {isRunning ? (
            <span style={{ color: '#3b82f6', opacity: 0.7 }}>
              {progress.total > 0 ? `${asciiBar(pct)} ${pct}%` : '████░░░░░░░░░░░░░░░░'}
            </span>
          ) : itemCount > 0 ? (
            <span style={{ opacity: 0.3 }}>{itemCount.toLocaleString()}</span>
          ) : isError ? (
            <span style={{ color: '#ef4444', opacity: 0.7 }}>failed</span>
          ) : (
            <span style={{ opacity: 0.15 }}>{'·'.repeat(20)}</span>
          )}
        </span>
      </div>

      {/* Live log line while running */}
      {isRunning && log.length > 0 && (
        <div style={{
          paddingLeft: 114, opacity: 0.35, fontSize: 11,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>
          {log[log.length - 1].message}
        </div>
      )}
    </div>
  );
}
```

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## 4. Scraping Strategies (Ranked by Reliability)

### Strategy A: Internal API Interception (Best)

Inject into the target page's `MAIN` world and call `fetch()` with `credentials: 'include'`. The browser sends the user's session cookies automatically. Parse the JSON response.

```javascript
// Inside chrome.scripting.executeScript({ world: 'MAIN', func: ... })
const res = await fetch('https://example.com/api/my-data?page=1', {
  credentials: 'include'
});
const data = await res.json();
return data.items;
```

**When to use:** The target site has a JSON API (check Network tab in DevTools). Most SPAs do.

**Gotchas:**
- Internal API endpoints aren't versioned — they change without notice.
- Some endpoints need special headers (auth tokens, CSRF). Extract them from the page's existing JS or cookies.
- Rate limits are per-user, not per-app. If you hammer the API, the user's normal browsing gets throttled too.

### Strategy B: DOM Scraping (Fallback)

Query the rendered DOM for data. Works on server-rendered pages and as a fallback when APIs fail.

```javascript
const items = [];
document.querySelectorAll('.item-card').forEach(el => {
  items.push({
    title: el.querySelector('h3')?.textContent?.trim(),
    url: el.querySelector('a')?.href,
  });
});
return items;
```

**When to use:** No usable API, or the API requires auth tokens you can't extract.

**Gotchas:**
- **Virtual scrolling**: SPAs only render visible rows. Items below the fold don't exist in DOM. You must scroll programmatically and wait for new elements to appear.
- **`load` event ≠ content ready**: SPAs route via hash/pushState. The `load` event fires before the SPA renders. Poll for specific elements instead.
- **Background tab throttling**: Chrome throttles inactive tabs — timers slow to 1/minute, `requestAnimationFrame` stops, lazy loading won't trigger. Always activate your scraper tab (even briefly) or create it with `active: true`.
- **Selectors rot**: Platforms redesign frequently. Class names change. Prefer `data-testid` attributes and semantic structure over class names.

### Strategy C: Browser Bookmarks API (Simplest)

For data the user has already saved in their browser — no scraping needed.

```javascript
chrome.bookmarks.getTree((tree) => {
  const results = [];
  flattenBookmarks(tree, results); // recursive walk
  sendResponse({ ok: true, bookmarks: results });
});
```

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## 5. Hard-Won Best Practices

### Tab Management

- **Always create your own tab.** Reusing existing tabs is fragile — they can be discarded (memory-saved), restricted by Chrome's per-site permissions, or at an unexpected URL. A fresh tab with a known URL is predictable.
- **Switch focus back immediately.** After `chrome.tabs.create({ active: true })`, call `chrome.tabs.update(originTabId, { active: true })` so the user isn't yanked away from your app.
- **Clean up on completion.** `chrome.tabs.remove(tabId)` when done. Don't leave zombie tabs.

### Reliability

- **Retry with backoff.** Network requests fail. APIs return 500. Wrap fetches in a retry loop:
  ```javascript
  let res;
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await fetch(url, { credentials: 'include' });
    if (res.ok || res.status < 500) break;
    await new Promise(r => setTimeout(r, (attempt + 1) * 2000));
  }
  ```
- **Save incrementally.** During long scrapes (100+ items), save batches to storage every N items (we save every 5 books during Kindle import, every 3 seconds during classification). If the tab crashes, the user closes the browser, or the extension service worker goes idle, partial data survives. Also add a `beforeunload` emergency save on the page — the user closing the tab should trigger one final write.
- **Always provide cancel.** Set an `aborted` flag checked inside loops. Users will want to stop runaway imports.

### Permissions

- **Never omit the `"background"` block** in `manifest.json`. Without `"background": { "service_worker": "background.js" }`, Chrome silently ignores your service worker and every `chrome.runtime.sendMessage` call fails with "Receiving end does not exist."
- **List target domains explicitly** in `host_permissions`, even with `<all_urls>`. Some Chrome profiles restrict broad permissions.
- **Handle stale content scripts.** After extension reinstall, the old content script is orphaned. Wrap `chrome.runtime.sendMessage` in try/catch (the `safeSend` pattern above) and tell users to refresh the page.

### Scraping Patterns

- **Check login state first.** Before scraping, inject a quick check (URL contains `/login`? Missing session element?). Show a clear "log in first" message with a link.
- **Use `world: 'MAIN'` for API calls.** The `MAIN` execution world shares the page's JS context, cookies, and fetch credentials. The default `ISOLATED` world can't access page globals or send credentialed requests.
- **Avoid `async/await` in MAIN-world `executeScript` on older Chrome.** Some Chrome versions don't properly serialize async return values from `executeScript`. Use explicit `new Promise()` chains if you hit this.
- **Pagination**: Prefer URL parameters (`?page=2`, `?after=token`) over DOM interaction (clicking "next" buttons). URL-based pagination is deterministic; click-based pagination races with SPA rendering.

### Data Shape

- **Normalize early.** Every importer should output the same shape: `{ title, url, domain, thumbnail?, description?, metadata? }`. This makes downstream processing (classification, display) uniform.
- **Dedup by URL.** Users import from multiple sources. The same link appears in browser bookmarks, Twitter saves, and Reddit upvotes. Dedup at the storage layer.

### Streaming Progress

- **Stream logs, don't batch.** Send `{ type, message, ts }` events after every meaningful step. The user should see "Found 40 items... 80 items... 120 items..." not silence followed by "Done: 500 items."
- **Use consistent log format.** `⟳` for in-progress, `✓` for success, `✕` for failure, `⚠` for warnings. The frontend keys off `type` field (`info`, `error`, `complete`, `login_required`, `progress`, `done`).

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## 6. Adding a New Importer — Checklist

1. **Recon the target site.** Open DevTools Network tab, use the feature you want to import from, and look for JSON API calls. If you find clean endpoints with pagination, use Strategy A (API interception). If not, fall back to Strategy B (DOM scraping).

2. **Add message types.** In `contentScript.js`, add a `MY_NEWSOURCE_START` → `safeSend` → `MY_NEWSOURCE_STARTED` relay, plus a `MY_NEWSOURCE_LOG` listener for streamed events.

3. **Write the scraper.** In `background.js`, add:
   - A `sendNewSourceLog()` helper
   - An `async function scrapeNewSource(originTabId)` that creates a tab, waits for load, checks login, extracts data, streams progress, and sends final data
   - Message handler entries for `MY_NEWSOURCE_START` and `MY_NEWSOURCE_CANCEL`

4. **Write the hook.** Clone the hook template above. Change the storage key, message types, and any source-specific logic.

5. **Wire it into the UI.** Add a row to your import page with the standard status/label/bar/log pattern.

6. **Test the full loop.** Install the extension unpacked, open your app, click import, verify: logs stream in real-time, data persists across page reload, cancel works mid-scrape, re-import after completion works.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## 7. Common Failure Modes

| Symptom | Cause | Fix |
|---------|-------|-----|
| "Receiving end does not exist" | Missing `"background"` block in manifest | Add `"background": { "service_worker": "background.js" }` |
| "Cannot access contents of the page" | Chrome denied scripting permission | Create your own tab instead of reusing existing ones; check extension site access settings |
| Extension works once, then dies | MV3 service worker went idle | Normal — Chrome wakes it on next message. If it crashes, check for top-level errors in background.js |
| Import hangs with no logs | Content script is stale after extension reinstall | Refresh the web app page |
| Only ~30 items from a list of thousands | Virtual scrolling — only visible DOM rows exist | Scroll programmatically, wait for new elements, repeat until stable |
| "HTTP 429" rate limit | Too many API requests | Add exponential backoff; reduce request frequency; warn user about cooldown |
| Data disappears on reload | Only saved to component state, not storage | Call `saveImportData()` after receiving data |
| Import crashes with quota error | localStorage is full (~5MB limit shared across all importers) | Use IndexedDB as primary store, localStorage as optional cache. Never trust localStorage alone for large datasets. See "Dual Storage" section above |
| Data loads on some pages but not others | Reading from localStorage, which has a trimmed/incomplete copy | Always read with `loadImportDataAsync()` (IDB first, localStorage fallback) |
| `executeScript` returns undefined | Used `async/await` in MAIN world on older Chrome | Use explicit Promise chains instead |
