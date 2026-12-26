# aenternet Importer Prompt

Use this as the starter prompt for duplicating the aenternet importer pattern in a new project.

## Mission

Build a browser-based importer that lets a user bring their own saved internet into the app: bookmarks, likes, highlights, playlists, posts, products, subscriptions, and notes. The importer should feel calm and trustworthy while it does slow, brittle work in public.

The core experience is:

1. The user clicks a source row.
2. A browser extension uses the user's logged-in browser session to gather their data.
3. The app streams progress line by line.
4. Results are normalized into one shared content shape.
5. The full import is saved locally before any AI or UI work depends on it.

## Architecture

Use three layers:

```text
React app
  <-> window.postMessage
content script bridge
  <-> chrome.runtime / chrome.tabs
extension service worker
  <-> target website
```

The app should never scrape third-party domains directly. The extension has browser permissions and user cookies; the app has UI, state, and persistence. The content script is only the bridge.

## Normalized Item Shape

Every source should eventually become this:

```ts
type ImportedItem = {
  url: string
  title: string
  description?: string
  text?: string
  author?: string
  source: string
  domain?: string
  thumbnail?: string
  images?: string[]
  parentUrl?: string
  parentTitle?: string
  metadata?: Record<string, unknown>
}
```

Normalize early. YouTube playlists, Twitter bookmarks, Kindle highlights, Amazon products, Spotify tracks, Tumblr posts, and Instagram saves can all keep source-specific metadata, but the UI and classifier should be able to read the common fields without knowing the source.

## Import Hook Contract

Each source gets a hook with the same surface:

```ts
type ImportState = 'idle' | 'running' | 'complete' | 'error' | 'login_required'

type UseSourceImport = {
  state: ImportState
  progress: { current: number; total: number }
  logs: { message: string; type?: string; ts: number }[]
  results: ImportedItem[]
  startImport: () => void
  cancelImport: () => void
  clearData: () => void
}
```

The hook posts a `SOURCE_IMPORT_START` message, listens for streamed `SOURCE_IMPORT_LOG` events, updates progress, and saves final data.

## Persistence Rule

Use IndexedDB as truth and localStorage only as a fast cache.

1. Write full data to IndexedDB first.
2. Try localStorage second, preferably trimmed.
3. On load, read IndexedDB first.
4. Fall back to localStorage only if IndexedDB fails.
5. Save incrementally during long imports.

This matters more than the scraper. A long import that disappears after reload is worse than an import that takes twice as long.

## Scraping Strategy

Prefer strategies in this order:

1. Internal JSON APIs using the user's existing logged-in session.
2. Rendered DOM scraping with careful waits and pagination.
3. Browser bookmarks or exported archives when available.

Always check login state before scraping. Always support cancel. Always clean up tabs you open. Always stream logs while working. For large imports, save partial batches so a crashed tab does not erase the user's patience.

## UI Pattern

Render importers as compact rows, not giant forms. Each row should show:

- A status mark: idle, running, complete, error, login required.
- A source label that starts, cancels, or re-imports.
- A count or ASCII progress bar.
- One live log line while running.
- A collapsed summary when complete.

Use green only for confirmed completion. Errors should be explicit but not theatrical. The copy should sound like a machine carefully reporting work: "Reading Kindle", "Found 240 highlights", "Saving batch 6".

## Source Checklist

For each new source:

1. Recon the site in DevTools and identify API calls, pagination, and login signals.
2. Add extension message types for start, cancel, progress, login, error, and done.
3. Build the service-worker scraper with retries and backoff.
4. Normalize into `ImportedItem`.
5. Save to IndexedDB/localStorage using the shared helpers.
6. Add the source row to the import UI.
7. Verify reload persistence, cancel, login-required, duplicate URLs, missing thumbnails, and source-specific edge cases.

## What To Think About

The importer is not just plumbing. It is the moment the user trusts you with their private internet. Make the system observable, interruptible, and forgiving. Treat every source as unreliable, every page as redesigned tomorrow, every localStorage write as disposable, and every saved item as potentially meaningful later.
