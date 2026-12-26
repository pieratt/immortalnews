# URL Card Architecture — Open/Close Window Behavior

## Overview

URL cards in WVRLD render differently based on content type. Some cards are **expandable** (YouTube, PDF) — they have a collapsed thumbnail state and an expanded inline-viewer state. Others are **static** (default links, Twitter, images) — they always show the same layout.

All card rendering lives in `src/components/FlatURLFeed.tsx` inside the `renderBrowserWindow()` function.

---

## Content Type Detection

At the top of `renderBrowserWindow()`, the URL is classified:

```typescript
const youtubeId = getYouTubeVideoId(item.url)
const isTweet = isTwitterTweetUrl(item.url)
const isTwitterProfile = isTwitterProfileUrl(item.url)
const isSubstack = isSubstackUrl(item.url)
const isImage = isImageUrl(item.url)
const isPdf = isPdfUrl(item.url)
```

These utilities live in `src/lib/utils.ts`.

### Rendering Priority (first match wins)
1. **YouTube** → Expandable video card
2. **Twitter Tweet** → Circular avatar + tweet text
3. **Twitter Profile** → Profile card with avatar
4. **Substack** → Newsletter-style card
5. **PDF** → Expandable document card
6. **Image** → Full-width image display
7. **Default** → Standard thumbnail + title/description card

---

## Card States: Expandable Cards

### State Management
```typescript
const [expandedMedia, setExpandedMedia] = useState<Set<number>>(new Set())
```

Each card checks `expandedMedia.has(item.id)` to determine if it's in collapsed or expanded state.

**Persistence across filter changes**: The `expandedMedia` state is preserved when filters change because the `useEffect` that clears it compares item IDs, not array references. So if you expand a YouTube video, apply a site filter, and the video is still in the filtered results, it stays expanded.

### Collapsed State (Thumbnail)
- **Layout**: Thumbnail (88px wide) flush left | vertical separator | URL + Title + Description right
- **Clicking background**: Expands the card (the outer `div` has an `onClick` handler)
- **URL text**: Clickable `<a>` tag that opens in new tab (with `e.stopPropagation()` to prevent expansion)
- **Top-right icons**: Three dots/shapes (see Icon System below)

### Expanded State (Inline Viewer)
- **Chrome bar at top**: Mimics browser chrome — URL text (clickable, opens new tab), spacer, dots, favicon
- **Clicking chrome bar spacer/background**: Collapses back to thumbnail
- **Content area below chrome**: YouTube iframe or Google Docs PDF viewer
- **No autoplay**: YouTube iframes use `?rel=0` only (no `autoplay=1`). User must explicitly click play.

---

## Icon System: The Three Dots

Every card has a top-right icon area. The icons are:

### Expandable Cards (YouTube, PDF): 3 shapes
1. **Dot 1** (open/close toggle) — Plain colored circle. Clicking expands or collapses the card.
2. **Dot 2** (copy URL) — Colored circle that reveals a tiny copy icon on hover. Clicking copies the URL to clipboard.
3. **Favicon** — Google favicon for the domain. Clicking navigates to the WVRLD domain page (`/domain.com`).

### Non-expandable Cards (Default, Twitter, etc.): 2 shapes
1. **Dot** (copy URL) — Same as Dot 2 above
2. **Favicon** — Same as above

### Dot Styling
- Size: 10px circles
- Color: `color-mix(in srgb, var(--c2) 20%, transparent)` (subtle, adapts to theme)
- Hover: Brightens to 40% opacity
- Copy icon inside Dot 2: 5px SVG, fades in on hover with `opacity` transition
- Gap between dots: 5px

---

## YouTube-Specific Behavior

### Collapsed
- Thumbnail: `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`
- Red play button overlay in center of thumbnail
- Clicking anywhere in card (except URL text, dots, favicon) expands

### Expanded
- Chrome bar: URL + spacer + collapse dot + copy dot + favicon
- Iframe: `https://www.youtube.com/embed/${videoId}?rel=0`
- Key prop: `yt-${item.id}` — ensures React doesn't remount the iframe across re-renders (prevents autoplay restart)
- Aspect ratio: 16:9 via `paddingBottom: '56.25%'`

### Autoplay Prevention
- YouTube iframes never include `autoplay=1`
- The stable `key` prop prevents React from destroying/recreating the iframe when filters change
- The `expandedMedia` state comparison is ID-based to avoid unnecessary state resets

---

## PDF-Specific Behavior

### Collapsed
- Thumbnail: Uses `PdfThumbnail` component (pdf.js canvas render) or `image1` from metadata
- Falls back to document icon SVG if rendering fails
- Clicking anywhere in card expands

### Expanded
- Chrome bar: Same pattern as YouTube
- Content: Google Docs viewer iframe: `https://docs.google.com/gview?url=${encodedUrl}&embedded=true`
- Height: 600px fixed
- Key prop: `pdf-${item.id}`

### PDF Proxy
- Route: `/api/proxy-pdf?url=<encoded_url>`
- Purpose: Fetches PDF from external domain and serves it from our origin (bypasses CORS for pdf.js)
- Caching: `Cache-Control: public, max-age=86400`
- Safety: Validates URL protocol and content-type

---

## Default Card (Non-expandable)

### Layout
- Thumbnail area (88px): Shows `image1`, falls back to `image.thum.io` screenshot, then Google favicon
- Content area: Raw URL (clickable), Title (heavier weight), Description (lighter)
- Icons: Copy dot + Favicon only (no toggle dot)

### Click Behavior
- URL text, title, description: All clickable `<a>` tags that open in new tab
- Thumbnail: Also clickable, opens URL in new tab
- All clicks tracked via `handleClick(item)` which logs to `/api/urls/click`

---

## Shared Styling

### Card Wrapper
```typescript
const cardWrapperStyle: React.CSSProperties = {
  background: 'transparent',
  border: '1px solid color-mix(in srgb, var(--c2) 12%, transparent)',
  borderRadius: '10px',
  overflow: 'hidden',
  cursor: 'default',
  transition: 'all 0.2s ease'
}
```
- All corners rounded (10px)
- Outline style (transparent bg, subtle border)
- Border brightens on hover (12% → 22%)

### Text Style (inside cards)
```typescript
const textStyle: React.CSSProperties = {
  fontFamily: "'Inter', sans-serif",
  fontSize: '12px',
  fontWeight: 400,
  letterSpacing: '-0.02em',
  color: 'var(--c2)',
  opacity: 0.4, // URL text
  // Title: fontSize 14px, fontWeight 600, opacity 0.75
  // Description: fontSize 12px, opacity 0.5
}
```

### URL Truncation
All URL text has `paddingRight: '55px'` to ensure it truncates before overlapping with the top-right icons. Combined with `whiteSpace: 'nowrap'`, `overflow: 'hidden'`, `textOverflow: 'ellipsis'`.

---

## Event Handling Patterns

### stopPropagation Hierarchy
Expandable cards have an `onClick` on the outer wrapper that toggles expansion. Interactive elements inside must `e.stopPropagation()` to prevent this:
- URL `<a>` tags: `e.preventDefault()` (prevent native navigation) + `e.stopPropagation()` (prevent card toggle) + `handleClick(item)` (track click + open in new tab)
- Dots: `e.stopPropagation()` + their specific action
- Favicon `<Link>`: `e.stopPropagation()` (Next.js handles navigation)

### Chrome Bar (Expanded)
The entire chrome bar `div` has an `onClick` that collapses. Inside it:
- URL `<a>`: `e.stopPropagation()` — clicking opens in new tab, doesn't collapse
- Spacer `<div style={{ flex: 1 }}>`: No stopPropagation — clicks bubble up to parent, collapsing the card
- Dots and Favicon: `e.stopPropagation()` — perform their own actions

This "clickable background with interactive islands" pattern is critical for the open/close UX.
