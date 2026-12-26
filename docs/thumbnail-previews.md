# Thumbnail Previews — How They Work

## Overview

Every URL posted to WVRLD gets a thumbnail preview in its link card. The system uses a multi-layered approach: server-side metadata fetching at ingest time, with client-side fallbacks for edge cases.

---

## Server-Side: Metadata Pipeline

When a URL is first posted, the metadata pipeline runs (triggered immediately, with a cron fallback):

### Files
- `src/app/api/metadata/route.ts` — On-demand metadata fetch (called when user adds a URL)
- `src/app/api/cron/metadata/route.ts` — Cron job that picks up any URLs with `metadataStatus: 'PENDING'`

### Pipeline Order
1. **Iframely API** — First attempt. Fetches rich metadata (title, description, image) from Iframely's service. Best results for mainstream sites.
2. **OpenGraph / Twitter Card scraping** — Fallback. Fetches the page HTML directly and parses `<meta property="og:image">`, `<meta name="twitter:image">`, and similar tags.
3. **Microlink Screenshot** — Last resort. Uses Microlink's free API to take a screenshot of the page. Rate-limited, so used sparingly.

### Image Quality Filter
The function `isLowQualityImage()` filters out images that are likely favicons, logos, badges, or tiny icons. It checks URL patterns like `/favicon`, `/logo`, `icon.png`, `16x16`, etc. This prevents low-quality images from being stored as `image1`.

### Database Storage
The result is stored in the `URL` table:
- `title` — Page title
- `description` — Meta description
- `image1` — The best image URL found (or null if none passed quality filter)
- `metadataStatus` — `'PENDING'` | `'SUCCESS'` | `'FAILED'`

---

## Client-Side: Fallbacks in `FlatURLFeed.tsx`

When `image1` is null or fails to load, the client-side rendering has fallbacks:

### Default Cards (non-expandable)
1. Try `item.image1` (the stored OG image)
2. If that fails → try `image.thum.io` screenshot service (`https://image.thum.io/get/width/200/${url}`)
3. If that fails → show Google favicon at 32px with low opacity

### PDF Cards
1. Try `item.image1` (if metadata pipeline captured an image)
2. If null → render via `PdfThumbnail` component which uses **pdf.js** (loaded from CDN via script tag) to render the first page of the PDF to a `<canvas>` element
3. pdf.js loads the PDF through our `/api/proxy-pdf` route (needed because cross-origin PDFs are blocked by CORS)
4. If pdf.js fails → show document icon fallback

### YouTube Cards
- Always use `https://img.youtube.com/vi/${videoId}/mqdefault.jpg` — reliable, no fallback needed

### Twitter/X Cards
- Use avatar + text layout (no thumbnail needed for tweets)
- Twitter profile cards use avatar from the profile

---

## Key Components

| Component | File | Purpose |
|-----------|------|---------|
| `PdfThumbnail` | `src/components/PdfThumbnail.tsx` | Renders PDF first page via pdf.js + canvas |
| Proxy API | `src/app/api/proxy-pdf/route.ts` | Proxies PDF files to bypass CORS for client-side rendering |
| Metadata API | `src/app/api/metadata/route.ts` | Fetches and stores URL metadata (title, description, image) |
| Cron Metadata | `src/app/api/cron/metadata/route.ts` | Background job for pending metadata |

---

## Known Limitations

- **Sgustok Design & similar sites**: Some sites don't have OG images and Microlink screenshots may fail due to rate limits. The `image.thum.io` client-side fallback helps but isn't guaranteed.
- **PDF thumbnails**: Depend on pdf.js CDN loading + our proxy. Large PDFs may be slow. The proxy fetches the entire PDF (up to 15s timeout).
- **`isLowQualityImage` false positives**: The filter may incorrectly reject valid images whose URLs contain words like "logo" or "icon". This is a known trade-off.

---

## How to Re-fetch Metadata

If a URL has bad/missing metadata, you can re-trigger the metadata pipeline:
1. Set the URL's `metadataStatus` to `'PENDING'` in the database
2. Hit `/api/cron/metadata` (GET request) — it will re-process all pending URLs
