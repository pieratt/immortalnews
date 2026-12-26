# Spotify Integration Post-Mortem

> Status: Partially working (DOM scraping). Needs future revisit.
> Last updated: March 2026

## What We Tried (Chronological)

### Phase 1: OAuth + Web API (the "clean" path)

**Setup:**
- Registered a Spotify app with `user-library-read`, `playlist-read-private`, `playlist-read-collaborative` scopes
- Built OAuth callback routes at `/api/spotify/auth/*`
- Redirect URI: `https://wvrld.com/api/auth/spotify/callback` (Spotify refused `localhost`)

**Problems encountered:**
1. **NextAuth route collision** — Spotify callback under `/api/auth/...` was swallowed by NextAuth's `[...nextauth]` catch-all. Fixed by moving to `/api/spotify/auth/*`.
2. **Deploy/404 loop** — Callback pointed to `wvrld.com` but code wasn't deployed; localhost dev couldn't receive the callback. Required coordinating Vercel deploys.
3. **Stale closures + cross-origin** — Token exchange via `postMessage` between `wvrld.com` callback and `localhost:3010` dev was fragile. User had to click "Retry" to kickstart import after auth.
4. **403 on all playlists** — After auth succeeded, liked songs worked but every playlist returned `Spotify API 403: Forbidden`. Tried: re-scoping, market parameters, stale consent refresh. Never fully resolved.
5. **429 rate limits** — After fetching ~1149 liked songs (paginated), immediately 429'd on first playlist request. Retries exhausted. Reordering endpoints (playlists first) still 429'd immediately.

**User quote:** *"its 'funny' that the site with the supposedly easiest API solution is turning out to be the hardest to get right >_<"*

**Why abandoned:** The OAuth flow required per-user auth, cross-origin coordination between dev/prod, and still 429'd aggressively. The 403 on playlists was never explained.

### Phase 2: Extension + Captured Web Player Token

**Approach:** Intercept Spotify's internal access token from the web player (via `get_access_token` endpoint or script tags), then use that token to call the same Web API endpoints.

**Problems:**
1. **`get_access_token` 403** — Token fetch failed even while logged in. Tried: different headers, `app-platform` header, script tag extraction.
2. **429 immediately** — Even with a valid web-player token, rate limits kicked in on the first request. Suspected residual limits from earlier OAuth hammering (limits are per-user, not per-app).

**User quote:** *"rate limited right off the bat, im guessing this isnt going to end well"*

**Why abandoned:** Web-player tokens still route through the same rate-limited API infrastructure. No advantage over OAuth.

### Phase 3: Pure DOM Scraping (current approach)

**Approach:** Navigate Spotify's web player via extension tabs, scroll through pages, read track/playlist/album data directly from rendered DOM. Zero API calls.

**What works:**
- Login detection via DOM selectors (`[data-testid="user-widget-link"]`)
- Liked songs extraction via `[data-testid="tracklist-row"]` selectors
- Saved albums via `a[href*="/album/"]` selectors
- Playlist discovery via sidebar link scanning + filter chip clicking
- Thumbnail enrichment via Spotify's public oEmbed API (`open.spotify.com/oembed`)

**What doesn't work well:**
- **Liked songs cap at ~30-35**: Virtual scrolling in Spotify's SPA only renders visible rows. Scroll detection is unreliable — the scroll container changes between page loads and Spotify versions.
- **0 playlists in some runs**: `/collection/playlists` sometimes redirects to `/collection/tracks`. Sidebar scanning finds `a[href*="/playlist/"]` links but mixes user playlists with Spotify-curated ones.
- **Scroll container identification**: Spotify uses custom scroll containers (not `window.scrollTo`). Our brute-force approach (`scrollHeight > clientHeight + 50`) sometimes picks the wrong element.

**User quote:** *":cries:"* (after: 30 liked songs, 0 playlists, 28 albums)

### Phase 4: Scoped-Down Assignment (final compromise)

**Decision:** Stop trying to scrape full track lists. Instead:
- Fetch **playlist titles and links only** (no track contents) — top 50 most recent
- Fetch liked songs (whatever scroll captures)
- Fetch saved albums (simpler, album cards are less virtualized)
- Filter out Spotify-generated playlists (Discover Weekly, Release Radar, etc.) via regex

This is the current working state.

## Key Technical Learnings

### Rate Limits
- Spotify's rate limits are **per-user across all tokens/apps**, not per-app
- Hitting 429 on one app poisons the user's quota for web-player requests too
- `Retry-After` header is often unreadable in browser due to CORS
- Once rate-limited, recovery takes 30-60+ minutes

### OAuth Gotchas
- Spotify **will not accept `localhost`** as a redirect URI
- This forces production deploys for development testing
- `postMessage` between `wvrld.com` callback and `localhost` dev is fragile
- NextAuth catches `/api/auth/*` — use a different path prefix

### DOM Scraping Gotchas
- Spotify's SPA uses **virtual scrolling** — only ~30 rows exist in DOM at any time
- The **scroll container element** varies by page and Spotify version
- Filter chips in the sidebar ("Playlists", "Albums") are the only reliable way to isolate content types
- `/collection/playlists` URL is unstable — sometimes redirects
- Sidebar list items use non-standard attributes (not always `<a>` tags)

### Extension Context
- `world: 'MAIN'` is required to access Spotify's runtime state
- `injectImmediately: true` helps but doesn't guarantee pre-first-paint injection
- Background tabs are throttled by Chrome, limiting scroll-based extraction

## Recommendations for Next Attempt

1. **Spotify Connect / Web Playback SDK** — Explore whether the Web Playback SDK exposes library data without the same rate limits as the REST API.

2. **Network interception** — Instead of DOM scraping, intercept Spotify's own internal API calls (like we do for Twitter). The web player makes its own paginated requests for liked songs; capturing those responses would give us complete data without scroll fighting.

3. **Export file** — Spotify allows users to request a data download (GDPR). We could build a "upload your Spotify data export" feature as a fallback.

4. **Hybrid** — Use DOM for playlist names/links (which works), network interception for liked songs (which need pagination), and oEmbed for thumbnails (which is reliable and rate-limit-free).

## Risk Assessment for Users

- **Account risk**: LOW. DOM scraping doesn't violate ToS in the same way API abuse does. No API calls = no rate limit flags.
- **Reliability**: MEDIUM. Spotify changes their DOM frequently. Expect maintenance every few months.
- **Data completeness**: LOW. We get ~30 liked songs out of thousands, playlist links but not contents.
