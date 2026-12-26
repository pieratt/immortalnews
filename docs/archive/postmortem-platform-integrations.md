# Platform Integration Post-Mortems

> Companion to `postmortem-spotify.md`. Covers Twitter/X, Amazon, Kindle Highlights, YouTube, Reddit, and ChatGPT.
> Last updated: March 2026

---

## Twitter / X

### Approach
Two-layer import:
1. **Browser bookmarks** — `chrome.bookmarks` API filtered for `x.com` and `twitter.com` URLs
2. **In-app bookmarks** — Extension opens `x.com/i/bookmarks`, intercepts GraphQL API responses

### Evolution
1. **GraphQL fetch interception** — Injected script to capture `Bookmarks` endpoint responses. Failed because injection happened *after* initial responses had already fired.
2. **DOM scraping** — `article[data-testid="tweet"]` selectors. Got only ~7 tweets because Chrome throttles background tabs, preventing virtual list from loading new rows.
3. **Foreground tab** — Activated the Twitter tab to avoid throttling. Worked but stole user focus ("it keeps opening the tab as a focused window now instead of in the background, odd and annoying").
4. **Early MAIN-world injection** — `about:blank` → navigate → `injectImmediately: true`. Catches first API responses before paint.
5. **Current state** — Hybrid: browser bookmarks + intercepted API data, grouped by author, with thumbnail enrichment via Twitter Syndication API.

### Own Tweets Sub-Feature (Deprecated)
- Attempted to scrape user's own tweets via `UserTweets` GraphQL endpoint
- Required **dynamic queryId discovery** — hardcoded IDs go stale within days
- Implemented: scanning `performance.getEntriesByType('resource')` + JS bundle parsing
- Hit **429 rate limits** aggressively (capped at ~217 tweets after extensive retry logic)
- **Removed entirely** in favor of bookmarks-only approach

### Key Gotchas
- **Virtual scrolling** — Only visible tweets exist in DOM; background tabs never trigger lazy loading
- **GraphQL queryIds rotate** — Hardcoded IDs break within days. Must discover dynamically from JS bundles or performance entries.
- **Rate limits (429)** — Twitter's GraphQL endpoints rate-limit aggressively. Exponential backoff (50-110s waits) helps but still caps at ~200 tweets.
- **Injection timing** — `executeScript` after `tabs.update` misses first-party responses. Need `injectImmediately` before navigation completes.
- **Official API** — Free tier is severely limited (1500 tweets/month read). Bookmarks endpoint requires OAuth per-user. Not viable for multi-user product.

### Thumbnail Enrichment
- Uses Twitter Syndication API: `https://syndication.twitter.com/srv/timeline-profile/screen-name/{username}`
- Alternative: `https://publish.twitter.com/oembed?url={tweet_url}` for embed data
- Browser bookmarks get thumbnails via our own `/api/og-image` proxy

### Risk Assessment
- **Account risk**: MEDIUM. Twitter actively fights scrapers. Extension-based scraping is lower risk than server-side, but heavy usage could trigger CAPTCHAs or temporary blocks.
- **Reliability**: MEDIUM. GraphQL endpoints and DOM structure change frequently.
- **Data completeness**: GOOD for bookmarks (usually complete), POOR for own tweets (rate-limited).

---

## Amazon (Kindle Library + Orders)

### Approach
Extension-based DOM scraping of two separate Amazon pages:
1. **Kindle library** — `amazon.com/hz/mycd/myx` (Content & Devices SPA)
2. **Order history** — `amazon.com/your-orders/orders?timeFilter=year-YYYY`

### Kindle Library

**What works:**
- Navigate to Content & Devices, wait for SPA to render, extract book titles/ASINs
- Thumbnails via `m.media-amazon.com/images/P/{ASIN}.01._SX300_.jpg`

**What broke:**
- Initially capped at ~25 books — wrong "Show more" selector; SPA not fully rendered on first load
- Later got fewer books (regression when logic was tightened)
- The page is a **hash-routed SPA** (`#/items/`) — `load` event doesn't mean content is ready

**Fix:** Poll for `.digital_entity_title` elements, click "Show more" buttons, reload fallback, multiple scroll rounds.

### Order History

**What broke badly:**
- Initial attempt used legacy URL (`/gp/your-account/order-history`) — returned wrong/incomplete data
- **Wrong items** — Broad selectors (`a-box-group`) picked up ads, "Buy again" suggestions, and recommendation carousels. User: *"the amazon order list is (a) only 8 items long (b) wrong? I have purchased exactly one rice cooker"*
- **Year navigation failure** — Tried programmatic year dropdown; it never got past "last 3 months" because the SPA's dropdown didn't actually trigger navigation
- **Reusing wrong tab** — Extension sometimes grabbed an open Kindle tab instead of opening orders

**Fix:**
- **Correct URL pattern**: `amazon.com/your-orders/orders?timeFilter=year-YYYY` with explicit year parameter
- **Tighter selectors**: Target order cards by order-date/order-id patterns, exclude sponsored content
- **Fresh tab**: Always open a new tab to the correct orders URL
- **Incremental scanning**: Start with 3 years, "Scan 5 more years" button for user-controlled expansion

### Category Detection
- **Books**: Deduped across Kindle library + order history into unified "Books" category
- **"Bought Again"**: Items purchased more than once get their own category
- **Product categories**: Extracted from product page hints (not always reliable)
- **Title cleaning**: Removed Amazon-specific suffixes, sizing info, etc.

### Key Gotchas
- Amazon pages **mix real content with ads/recommendations** — always scope selectors to actual order containers
- **SPA routing**: `load` event ≠ content ready. Must poll for specific elements.
- **Regional URL variants**: `/your-orders/orders` vs `/gp/your-account/order-history` — the correct one varies
- **Year filter**: URL parameter `timeFilter=year-YYYY` is the reliable way; dropdown interaction is fragile

### Risk Assessment
- **Account risk**: LOW. Reading your own orders is not adversarial.
- **Reliability**: LOW-MEDIUM. Amazon changes DOM frequently. The SPA structure is complex.
- **Data completeness**: GOOD for recent orders, MEDIUM for full history (requires incremental year scanning).

---

## Kindle Highlights

### Approach History

**v1: DOM Scraping (deprecated)**
- Opened `read.amazon.com/notebook`, clicked through sidebar books one by one
- Used fingerprint-based change detection to know when annotations panel updated
- Plagued by: stuck after first book, duplicate highlights across books, stale panel content

**v2: Internal API (current)**
- Still opens `read.amazon.com/notebook` for cookie authentication
- Fetches book list via `read.amazon.com/kindle-library/search?query=&libraryType=BOOKS&sortType=recency`
- Fetches per-book highlights via `read.amazon.com/notebook?asin={ASIN}&contentLimitState=&`
- Parses returned HTML with `DOMParser` in page context
- Supports pagination via `contentLimitState` and `token` parameters (from Bookcision's approach)

### What Broke in v1
1. **Stuck after first book** — Clicking sidebar books didn't reliably update the annotations panel. Panel fingerprint (title + highlight count + first highlight text) polling detected "no change" and gave up.
2. **Duplicate highlights** — Same highlights from first book appeared under every subsequent book. The panel hadn't actually updated despite the click registering.
3. **Fragile selectors** — `#highlight`, `.kp-notebook-highlight`, `[id^="highlight-"]` sometimes matched wrong elements.
4. **Slow** — Each book required: click → scroll into view → wait 800ms × 8 attempts → scrape. 100 books = 10+ minutes minimum.

### Why API Approach Works Better
- No DOM interaction required beyond initial page load (for cookies)
- Each book's highlights come from an independent HTTP request
- HTML parsing via `DOMParser` is deterministic — no race conditions with panel updates
- Pagination is handled via hidden form values (`contentLimitState`, `token`)
- ~200ms between requests instead of ~6400ms per book

### Key Technical Details
- **Authentication**: Runs `fetch()` in `MAIN` world with `credentials: 'include'` — browser sends Amazon cookies automatically
- **Book list API**: Returns JSON with `itemsList` array, each having `asin`, `title`, `authors[]`
- **Highlights endpoint**: Returns HTML (not JSON). Key selectors: `#highlight` for text, `#note` for notes, `#kp-annotation-location` for location
- **Pagination**: Look for `.kp-notebook-content-limit-state` and `.kp-notebook-annotations-next-page-start` hidden inputs
- **Incremental saving**: Batch save every 5 books with highlights to `localStorage` via the hook

### Alternatives Considered
- **Official API**: Does not exist. Amazon has no public Kindle annotations API.
- **Readwise/Clippings.io**: Likely use similar browser-based approaches (extension scraping or internal API interception) plus possible private partnerships.
- **`My Clippings.txt`**: File on physical Kindle device. Requires USB connection. Not viable for web-only flow.
- **GDPR data export**: Amazon allows requesting all data, but it takes days and format is inconsistent.

### Risk Assessment
- **Account risk**: LOW. Reading your own highlights via the same endpoints the web UI uses.
- **Reliability**: HIGH with API approach. The endpoint format has been stable for years (Bookcision has used it since ~2015).
- **Data completeness**: HIGH. API returns all highlights with pagination support.

---

## YouTube

### Approach
Extension navigates to `youtube.com/feed/playlists`, extracts playlist data, then drills into each playlist for video lists.

### What Works
- **`ytInitialData`** — YouTube embeds initial page data in a `<script>` tag. Parsing this gives playlist IDs and metadata without DOM selectors.
- **Per-playlist scraping** — Navigate to each playlist URL, extract video titles/URLs from rendered DOM
- **Thumbnails** — `img.ytimg.com/vi/{videoId}/mqdefault.jpg` is reliable

### What Broke
- **Only 4 playlists initially** — `ytInitialData` parsing failed because YouTube changed the renderer from `gridPlaylistRenderer` to `lockupViewModel`. DOM fallback found only visible playlists.
- **Bad titles** — `link.textContent` picked up index numbers and UI text. Fixed by preferring `getAttribute('title')` or `aria-label`.
- **Insufficient scroll** — Lazy-loaded playlists below the fold weren't discovered. Fixed with stability detection (scroll until no new elements appear).

### Key Gotchas
- YouTube **changes layout components** frequently — `gridPlaylistRenderer` → `richItemRenderer` → `lockupViewModel`
- **Embedded JSON** (`ytInitialData`) is more stable than DOM selectors but its structure also evolves
- **Title attributes** (`title`, `aria-label`) are cleaner than visible text for list items
- The **internal browse API** (with continuation tokens) can paginate but requires an API key extracted from page state

### Risk Assessment
- **Account risk**: VERY LOW. Reading public playlist data.
- **Reliability**: MEDIUM. YouTube changes renderers every few months.
- **Data completeness**: GOOD once scroll detection works properly.

---

## Reddit

### Approach
Navigate to `old.reddit.com/user/{USERNAME}/saved/` for simple HTML scraping + `after=` pagination. Also reads browser bookmarks for `reddit.com` URLs.

### Why old.reddit.com
- New Reddit is a heavy SPA with virtual scrolling and complex auth
- old.reddit.com returns **plain HTML** — trivially parseable with `querySelectorAll('.thing[data-fullname]')`
- Pagination via `?after=` URL parameter (standard Reddit pagination)

### What Works Well
- Login detection via `.user a` element
- Up to 40 pages of saved posts (configurable `MAX_PAGES`)
- Thumbnail enrichment via `/api/og-image` proxy
- Subreddit extraction for auto-grouping

### Key Gotchas
- **old.reddit.com may be deprecated** eventually — monitor for changes
- **Saved posts limit**: Reddit caps saved posts at 1000 (platform limitation, not ours)
- **Mixed content**: Saved posts include comments, links, and self-posts — need to handle all types

### Risk Assessment
- **Account risk**: VERY LOW.
- **Reliability**: HIGH (old.reddit.com is very stable).
- **Data completeness**: MEDIUM (Reddit's 1000 saved post limit).

---

## ChatGPT (OpenAI)

### Approach
Extension intercepts ChatGPT's internal API using session-derived Bearer tokens.

### Key Endpoints
- `/api/auth/session` — Get Bearer token from active session
- `/backend-api/conversations?order=updated&limit=100&offset=N` — Paginated conversation list
- `/backend-api/share/create` — Create shareable link for a conversation
- `/backend-api/conversation/{id}` — Full conversation data (needed for share creation)

### What Broke
1. **0 conversations while logged in** — Cookies alone insufficient; must extract Bearer token from `/api/auth/session`
2. **Stuck on "Loading..."** — `chrome.scripting.executeScript` with `async` functions in `MAIN` world returns unresolved Promises in some Chrome versions. Fixed by using explicit Promise chains instead of async/await in injected code.
3. **HTTP 422 on share** — `/share/create` requires `current_node_id` from the full conversation data, not just the conversation ID
4. **2000+ private conversations** — Too many to load at once. Added initial 100 limit + "load more" + "full scan" buttons.
5. **Duplicate share links** — State updates batched by React caused double entries. Fixed with dedup logic.

### Key Gotchas
- **Bearer token required** — ChatGPT's backend API requires `Authorization: Bearer {token}` header, not just cookies
- **`executeScript` + async + MAIN world** — This combination is fragile across Chrome versions. Use explicit `new Promise()` instead of `async/await`.
- **Share endpoint is complex** — Not just "POST conversation_id". Requires fetching the full conversation to get `current_node_id` and mapping data.
- **Share URL format**: `chatgpt.com/share/e/{share_id}` (the `/e/` prefix matters)

### Risk Assessment
- **Account risk**: LOW-MEDIUM. Using internal API endpoints that aren't officially supported.
- **Reliability**: MEDIUM. OpenAI changes their internal API periodically.
- **Data completeness**: HIGH with pagination support.

---

## Universal Lessons for New Importers

### Checklist for Adding a New Platform

1. **Check for official API first** — But be skeptical of rate limits and OAuth complexity
2. **Prefer internal API interception** over DOM scraping when possible
3. **SPA wait** — `load` event ≠ content ready. Always poll for specific elements.
4. **Narrow selectors** — E-commerce and social sites mix real content with ads/recommendations
5. **Background tab throttling** — Chrome throttles inactive tabs; lazy-loaded content won't load
6. **Injection timing** — Use `injectImmediately: true` and `world: 'MAIN'` for API interception
7. **Rate limit strategy** — Exponential backoff, but also consider if rate limits are per-user (not per-app)
8. **Incremental saving** — Save batches to `localStorage` during long processes; don't wait for completion
9. **Cancel support** — Always provide an abort mechanism for long-running scrapes
10. **Consistent UX** — Use `ImportSection`/`ImportSubSection` components; match ASCII progress bars and log formats

### Extension Architecture Pattern
```
User clicks "Import" on Add page
  → window.postMessage({ type: 'WVRLD_SCRAPE_X' })
  → contentScript.js forwards to background.js via chrome.runtime.sendMessage
  → background.js opens/finds tab, runs scraper
  → background.js streams progress via chrome.tabs.sendMessage (LOG events)
  → contentScript.js forwards LOG events back via window.postMessage
  → React hook processes events, updates state, saves to localStorage
```

### What Tends to Break Over Time
- **DOM selectors** — Platforms redesign frequently
- **API queryIds / endpoints** — Internal APIs aren't versioned
- **Rate limits** — Platforms tighten limits as they detect scraping patterns
- **OAuth scopes** — Platforms sometimes require re-consent when scopes change
