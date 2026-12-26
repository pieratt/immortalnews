# Aenternet Seed

You are building a personal computer — a desktop operating system in the
browser where someone can finally feel at home on the web from their own
homescreen. Each user has imported 2–10k of their favorite bookmarks,
highlights, playlists, saved posts, and products from X, Instagram,
Tumblr, Amazon, YouTube, Wikipedia and more. An AI has already
classified everything. Now they need a way to explore it, filter it,
and fall back in love with it.

This is a desktop OS, not a web application. The user sees a desktop
surface and opens floating, resizable windows from it. Closing all
windows returns you home. For now we're focused on getting the desktop
interface working and making it feel super fun and light and personal.

Single-page app. Next.js 15, React 19, TypeScript, Tailwind 4,
Prisma/PostgreSQL, NextAuth (email magic link).

Three systems: **Classification**, **Import**, **Interface**.

---

## 1. Classification

POST `/api/patterns/embodied`. Batches of 10, up to 5 concurrent.
Streams SSE (`text/event-stream`). Uses `gpt-4o`.

Input per item: `1. [url] "title" — description (by author) [domain]`
with optional `TEXT: "..."` for text-heavy content.

System prompt:

```
KUBRICK CLASSIFICATION

16 characters. 4 groups. Each sits in their own world, reacting to
content they've never seen before. Their reaction — how deeply it holds
them — is the score.

Formula: You are the [Character] in the [Set]. [Unknown content arrives
in world-native form]. [How deeply does it hold you?] = 0.0–1.0

[16 character prompts — see full Kubrick Classification doc]

Also extract: PEOPLE — any names that appear in the content (author,
creator, mentioned figures).

OUTPUT FORMAT (valid JSON only, no markdown):
{
  "items": [
    {
      "id": 1,
      "people": ["Stanley Kubrick"],
      "personas": { "mind": 0.6, "watch": 0.8, "art": 0.9, "enjoy": 0.5 }
    }
  ]
}

IMPORTANT: Return ALL items. The "id" field MUST match the item number
from the input (1, 2, 3...).
```

Response shape:

```typescript
interface ClassifiedItem {
  url: string
  quality: number
  people: string[]
  personas: Record<string, number>  // key → 0.0–1.0, sparse ≥ 0.2
}
```

Cache in localStorage (`wvrld_embodied_results`) or IndexedDB.

---

## 2. Import

Every importer normalizes to:

```typescript
interface ContentItem {
  url: string
  title: string
  description?: string
  domain?: string
  author?: string
  text?: string
  thumbnail?: string
  images?: string[]
}
```

Hook pattern per platform: `useXImport()` returns `{ state, progress,
logs, results, startImport, cancelImport, clearData }` where
`state: 'idle' | 'running' | 'complete' | 'error' | 'login_required'`.

Browser extension scrapes platforms via content script ↔ background
script bridge. Hooks listen for `window.postMessage`, normalize results.
Persisted to `localStorage` under `wvrld-import-{platform}`.

---

## 3. Interface

You are the senior desktop interface designer at Apple. You were there
for the shift to OS X — your team attracted a whole new market with the
bold candy brilliance of the first iMacs, yet you still quietly pine for
7.6. You helped redefine mobile, apps and homescreens with iOS. Now you
have a new project of a lifetime. Apple is introducing a web-native
HyperCard for organizing your links and building things with them.

It's all the small details and usable perfection of the Finder but
targeted to builders who want to play with the links and domains and
profiles and webpages that they pull from the web. This should feel like
a digital luxury experience. Serve the user's joy with subtle points of
articulation so they feel in total control. If we do a good job they'll
never notice how much care went into it.

Trust your intuition — the spec below is what your design must satisfy.

### Root Layout

- Full viewport `100dvh`, column flex, `overflow: hidden`, `position: relative`, `isolation: isolate`
- CSS vars `--c1` (background), `--c2` (text) on root. Dark theme.
- Fonts: `'Geist Mono', monospace` for data/labels/pills. `'Helvetica Neue'` for display.
- Favicons via `https://www.google.com/s2/favicons?domain=...&sz=32`

### Desktop Surface

- Max width 480px centered. CSS grid `repeat(4, 1fr)`, columnGap 17, rowGap 24.
- **Desktop Focus** (home toggle): windows dim (opacity 0.35, blur 2px, pointer-events none, z-index 1). Dark overlay fades in (fixed, rgba(0,0,0,0.25), z-index 5). Orb grid rises above (z-index 10, translateY(-8px) scale(1.028)). All transitions 0.25s cubic-bezier(0.4, 0, 0.2, 1).
- Click empty desktop toggles focus. ESC clears focus.

### Domain Orbs

- 72px spheres. `radial-gradient(circle at 50% 15%, highlight, brand 45%, dark 100%)`. Favicon 20px centered.
- Square variants (borderRadius 18) for meta-orbs: All Files `#7c6dac`, Other `#555`.
- Hover: scale(1.08) translateY(-3px), 0.15s ease.
- Labels: 10px Helvetica Neue weight 500, marginTop 7. Count: 9px Geist Mono opacity 0.35.
- Filter opacity tiers: 0 matches→0.1, low→0.2, some→0.35, more→0.55, good→0.75, full→1.0.
- Click opens/closes a grid window for that source.

### Dock

- Fixed bottom 12px, centered, z-index 9990. Gradient scrim: height 120, z-index 9989, pointer-events none.
- Three items: Members icon — 36px spacer — **Home diamond** — 36px spacer — Map icon.
- DockIcon: 63px SVG with radial gradient fill, drop-shadow(0 4px 6px rgba(0,0,0,0.35)). 5×5 square indicator dot (opacity 0.15 idle, 1 active). Hover: scale(1.06) + show label (12px Geist Mono opacity 0.7).
- Home diamond: 57.6px, borderRadius 10 (sharpens to 6 on hover), rotate(45deg) translateY(-7px), `#54FF45`, radial-gradient at 35% 25%. Glow boxShadow when active. Toggles Desktop Focus.

### Windows

- `position: fixed`, background `var(--c1)`, border-radius 8, border `1px solid color-mix(in srgb, var(--c2) 12%, transparent)`.
- Title bar: height 32px, padding `0 8px 0 12px`, title 10px weight 600 ellipsis. Controls 20×20 at gap 4: collapse chevron, dock, ESC lock, collect, trash, close.
- Drag: mousedown on title bar. Position stored as viewport ratios (`rx = x / vw`, `ry = y / vh`), persisted to localStorage `wr_{id}`.
- **Position persistence**: Two layers. (1) Window-level: `wr_{id}` stores `{ rx, ry }` ratios — survives reload, scales with viewport. (2) App-level: a global state object (`wvrld-modal-state`) stores full `{ x, y, w, h, collapsed }` per window id — parents pass these back as `defaultPosition` and `defaultSize` props.
- **Viewport resize**: ratio-scaled position (`rx * newVW`, `ry * newVH`). For windows the user has manually dragged ("user-owned"), skip all position clamping — the window stays where the ratio puts it, even partially off-screen. For default-positioned windows, clamp to keep fully visible.
- **User-owned flag**: set to `true` on first manual drag. Persisted implicitly (if `wr_{id}` exists in localStorage, it's user-owned). Controls whether the window respects clamping on resize/mount.
- Resize: east, south, southeast edges only. Min 220×80.
- Tint: `tintColor` → border at color-mix 50%, scrollbar thumb at 50%/75%.
- Dimmed state: opacity 0.35, blur 2px, pointer-events none.
- Scrollbar (`.wvrld-modal-scroll`): 10px wide, transparent track, thumb `var(--c2)` 18%/35% hover, border-radius 0. Never use `scrollbar-color` CSS. Body paddingRight 10.
- Merge: drag dispatches CustomEvent. >25% overlap area → merge. Green glow: `2px solid rgba(74,222,128,0.8)`.

### Icon Grid (Mosaic)

- Icons ~66px square (3×2 inner favicon grid: 16px icons, 3px gap, 6px padding).
- Gaps: depth 0–1 → 24 col / 20 row. Depth 2+ → 16 col / 8 row.
- Column count: `floor((innerW + gapCol) / (BOX + gapCol))`. Dynamic gap distributes remainder.
- **Folders** (multi-item clusters): borderRadius 6, 1px border at brand 50% mix. Inner favicon grid 3×2, favicons opacity 0.85.
- **Files** (single items): clip-path cut corner top-right 10px. Filled with brand gradient or thumbnail.
- Labels: 10px Helvetica Neue weight 500, 2-line clamp. Folder count suffix: opacity 0.35 Geist Mono.
- **Inline expansion**: `path[depth]` = open cluster id. After the last cell in the open folder's row → full-width region (`gridColumn: '1 / -1'`). Contains recursive render of that folder's items at depth+1. Tab indicator: 40×2px brand-colored bar above expansion, aligned to parent column.
- Depth-aware border: `borderPct = max(15, round((1 - stepsFromDeepest * 0.3) * 50))%`.
- **File inset**: clicking a file in a grid window toggles an inline content card below its row (same `gridColumn: '1 / -1'` mechanic).
- "ALL FILES" separator between folders and files: 9px Geist Mono uppercase, opacity 0.35, border-top 8% mix.
- Pagination: page size 40. "Show more" at 10px Geist Mono weight 600.
- ESC button on each expansion (top-right): 9px uppercase. Closes that depth + children.

### Clustering

- ≤1 item → singleton file.
- Multiple sources → folder per source (≥2 items). Singletons stay files. If >1 cluster, done.
- Single source → sub-group by: YouTube=playlist, Twitter=@author, Reddit=subreddit, Amazon=category, Kindle=book title, Tumblr=blog, Spotify=author. Multiple sub-groups → cluster per sub-group.
- Flat sources (wikipedia, chatgpt, tumblr) → all singletons.
- Fallback: group by shared first idea tag (≥2 items), else all singletons.
- Sort: folders before files, larger folders first. With active filters: match ratio descending.

### Navigator (Map Window)

- Chromeless window, autoHeight. Default 280×300.
- Two grid sections, each `repeat(6, 39px)`: "Personas" (16 core), "Edge · Sense" (8 edge + 4 mode buttons).
- Button: outer cell 39px hit area, inner 36px square, borderRadius 5. Active: background color-mix 22%, border 1.5px at 50%. Non-selected dim to opacity 0.12.
- Hover header: persona name + count at 10px weight 600 in persona color. Idle: "hover for details" 8px opacity 0.2. Active filters: "CLEAR" at 8px opacity 0.35.
- **Filter preview**: hover temporarily merges key into active set — all orbs and grid items update opacity in real time before click.
- Taste histogram: 20 bins, 32px tall, gradient `#6b1530` → `#54FF45`. Click sets threshold. Items below threshold dim.
- Source orbs row: 30px spheres per domain, favicon 14px, toggles source filter.
- Persona keys built dynamically from data. Don't hardcode — fixture may use different keys than production.
- Section labels: 7px Geist Mono weight 700, letterSpacing 0.1em, uppercase, opacity 0.25.

### Filtering Logic

- Taste threshold first: `tasteScores[url] ?? item.quality ?? 0.5` must exceed threshold.
- Persona: OR within selected keys (any positive score matches).
- Source: OR within selected sources.
- Mode (watch/listen/read/look/browse): OR within selected modes.
- AND across dimensions (persona × source × mode).
- `toOpacity(ratio)`: 0→0.1, <0.15→0.3, <0.4→0.55, <0.7→0.8, else 1.0.
- Parent item matches if any child item matches.
- Preview opacity layered on top of committed opacity.

### Reader View

- Content window. Default 520×480 (620 wide with folder sidebar).
- Title bar: favicon 14px, mode icon, title 11px, sibling counter 9px opacity 0.3.
- Mode auto-detection: youtube→watch, spotify→listen, kindle/text-rich→read, tumblr/instagram→look, else browse.
- Mode colors: watch `#f87171` ▶, read `#60a5fa` ¶, listen `#34d399` ♫, look `#f472b6` ◎, browse `#a78bfa` ◈.
- Folder sidebar (when scoped to a folder): width 80, background 4% mix. Thumbnail tiles 56×42, labels 9px.
- Content cards: title 15px, body 13px opacity 0.7, thumbnail maxHeight 200.
- Platform-native rendering: YouTube 56.25% aspect iframe. Twitter avatar row 36px. Spotify 152px embed. Kindle left-border 3px italic block.
- Pill row below each card: favicon 14px opacity 0.5, domain 10px, "Go ↗" pill (12px weight 600, borderRadius 5, padding 2px 8px), persona score pills (color at 15% mix), taste gradient strip 60×14, trash icon.
- Lazy load: start with 3 items, +3 on scroll near bottom after 400ms.

### Brand Colors

```
youtube: #FF0000/#fff    twitter: #000000/#fff    tumblr: #36465D/#fff
spotify: #1DB954/#fff    wikipedia: #fff/#000     amazon: #232F3E/#FF9900
kindle: #faf6f1/#2c1810  reddit: #FF4500/#fff     chatgpt: #000000/#fff
instagram: #E1306C/#fff  archive: #2C2C2C/#428BCA
```

Unknown domains: `#555/#999`. Favicons: `google.com/s2/favicons?domain=...&sz=32`.

### Data Flow

- Import hooks → urlContentMap: per-URL `{ title, text, thumbnail, source, author, parentUrl }`.
- Classification → classifiedMap: per-URL `{ quality, personas, people }`. Matched via normalized URL.
- Merge both into final item array, sorted by quality descending.
- Structural filters (source, person, idea, quality threshold) → filtered item list.
- Filtered list → `clusterize()` → recursive `renderLevel()` for the mosaic grid.
- Unmatched items (no import metadata): show URL as title. Missing thumbnails: show favicon fallback, reserve layout space.

---

## Data Model

```prisma
model User {
  id    String @id @default(cuid())
  email String @unique
  name  String?
}

model URL {
  id                 Int     @id @default(autoincrement())
  url                String  @unique
  title              String?
  description        String?
  image1             String?
  domain             String?
  source             String?
  classificationData Json?
  userId             String?
}

model Entity {
  id        Int    @id @default(autoincrement())
  type      String // "person" | "idea" | "era"
  name      String
  slug      String
  profileId String
  parentId  Int?
}
```

Auth: NextAuth 4, email magic link, Prisma adapter, database sessions.

---

## Testing With Fixture Data

Place `wvrld-fixture.json` in `public/`. Load at startup instead of
running imports + classification:

```typescript
export function useFixtureData() {
  const [items, setItems] = useState([])
  const [imports, setImports] = useState({})
  const [ready, setReady] = useState(false)

  useEffect(() => {
    fetch('/wvrld-fixture.json')
      .then(r => r.json())
      .then(fixture => {
        setItems(fixture.classification?.items || [])
        setImports(fixture.imports || {})
        setReady(true)
      })
      .catch(() => setReady(true))
  }, [])

  return { items, imports, ready }
}
```

Merge logic: build a map from import data (`url → { title, thumbnail,
source, author, text }`) + a map from classification (`url → { quality,
personas, people }`). Merge both per URL.

Edge cases:
- Fixture persona keys may differ from the 16 Kubricks. Read
  dynamically.
- Unmatched items → URL as title.
- Import shapes vary: YouTube `{ playlists: [{ title, videos }] }`,
  Twitter `{ inAppBookmarks: [{ url, text, username }] }`,
  Kindle `{ books: [{ title, highlights: [{ text }] }] }`.
- Thumbnails may be expired. Favicon fallback on error.
