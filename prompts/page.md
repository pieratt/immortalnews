# Page

---

Build one self-contained, shareable Surf: an editorial header and a single floating charcoal player card that holds both the featured media and the index of every link. Place both inside one centered content column; everything within that column remains left-aligned.

## Structure

Three parts: Header, Player Card, Footer.

1. **Header** — opening lockup on the open canvas, top left (shared across Wvrld objects):
   - The page wrapper is a centered column: `width: min(100% - 40px, 760px); margin-inline: auto`. Put the lockup in normal document flow with `padding-top: 80–100px`. Never use negative margins, transforms, absolute positioning, or oversized line boxes that clip the title against the top or left edge.
   - Optional quiet eyebrow (small, muted) when useful.
   - **Display title** — the page name as large type in dense off-white:
     `font-size: clamp(36px, 5.5vw, 60px); font-weight: 700; letter-spacing: -0.045em; line-height: 0.98; color: #f3eef7;` . 
   - Headline only: font-size 40px, `transform: scaleX(1.75); transform-origin: left center;` Keep the title in the same content column as the body/player (same left edge). Do NOT use negative margins, translateX, or margin hacks to compensate for the stretch. Carve-out: the transform ban does not apply to this headline scaleX.
     Keep it fully visible and allow clean wrapping near `max-width: 16ch`. Use the maker's given title when they named the collection; otherwise pick a short real name from the links. Never invent a type suffix (no "- Surf", no "Surf:", no template name bolted onto the title).
   - One short description beneath in readable lavender-grey (`rgba(243,238,247,.72)`, ~15–17px), clearly subordinate but never faded.
   - Directly under the description, a quiet ascii pager — `← 2/7 →` in the same ink, plain text. Loop at both ends so 7/7 advances to 1/7.
   - Everything except the headline left-aligned.

2. **Player Card** — one floating charcoal object that contains everything else:
   - Use the full width of the centered column: `width: 100%`, never a narrow fixed-width widget. A single rounded rectangle (`border-radius` ~20–24px, background `#1c1c1f`) floats on the pure-black canvas with a soft, deep shadow. Treat it as a physical object — a beautifully made device you could pick up. The card itself and every index row remain charcoal/dark; do not introduce a white media card, white index panel, or detached light list.
   - **Media zone (top):** exactly one entry at a time — the current selection. Give the media the room it needs: YouTube stays landscape inside the deck screen; Spotify and YouTube audio render as the host's custom Sand Deck (from `data-embed`) — never the official Spotify playlist/track widget, never stacked provider embeds. A framable site sits in a ~16:9 browser-like window; a PDF may grow tall and scroll. For a CARD with an IMAGE, make that image a generous full-width visual preview (`object-fit: cover`) rather than a small thumbnail or split blank panel. Units not selected are fully hidden. Beneath the media, one quiet caption line: that entry's TITLE (or host), plus a small `open ↗` to the same source URL.
   - **Index zone (bottom):** every entry, in order, as compact rows inside the same card. Use a consistent three-column row grid: `44px minmax(0, 1fr) auto`, minimum height about 64px, with 10–12px of padding. Left: image/favicon. Middle: a left-aligned text stack with TITLE on the first line and the supplied DESCRIPTION beneath it in smaller muted type (clamp to two lines). Right: hostname and a separate `open ↗` source link pointing to that exact entry URL. The row itself changes selection; the source link opens the URL without changing selection. Never center the row copy. A row containing only a hostname and `open ↗` is invalid.
   - **Selected row:** no bright blue browser-like outline and no large border. Use a restrained change in dark surface tone plus a slim lavender inset marker or softly brighter text. Keep the same radius and dimensions as every other row.
   - Media, caption, and index all live inside this one object. Nothing else floats on the canvas.

3. **Footer** — optional quiet share/copy control, then roughly 400px of empty space beneath the last element.

---

**Style & art direction**

- The host provides a flat `#000000` background behind this transparent document. Do not paint an opaque body background over it.
- Two dark materials, high contrast: off-white editorial type directly on pure black, and one lighter charcoal object floating on top.
- The header lockup — title, description, pager — uses off-white and readable lavender-grey. No black text anywhere on the dark canvas.
- Inside the card: light text on black, muted secondary text, one restrained accent used sparingly (active row, links). The Sand Deck is the listening face; the index is the collection.
- Aim for the confidence of a first-rate product page or a beautifully made hi-fi component: calm, tactile, precise spacing, quiet hover states, a smooth transition when the selection changes.
- **Deck skin (optional, encouraged):** the host injects `.wvrld-deck`. You may restyle it — that is the fun part, like painting a WinAmp skin — but never replace its markup, never build a Spotify/YouTube iframe yourself, and never hide the transport. Recolor via `--deck-shell`, `--deck-bezel`, `--deck-screen`, `--deck-lcd`, `--deck-lcd-dim`, `--deck-accent`, `--deck-btn`, `--deck-btn-ink`, `--deck-glow`, `--deck-line`. Type, button shape, screen glow, and stamp copy are fair game.
- Within this structure you have full aesthetic license — type scale details, spacing rhythm, row treatment, motion, deck skin. Make decisions; don't hedge.

**Misc**
- Rows, pager, and left/right arrow keys share one selection model, wrapping at both ends.
- Static iframes use `loading="lazy"` so hidden units don't load all at once.
- Before returning HTML, verify: the content column is centered while its contents are left-aligned; the title is fully visible; there is exactly one full-width outer player card; that card is charcoal against a pure-black canvas; media and every index row are inside it; every row visibly shows its title, available description, hostname, and its own source link in the same three-column format; the number of rows exactly matches the numbered VERIFIED LINK ASSETS; no broken-image icon can appear.

---

## Asset rules (non-negotiable)

The request includes a `VERIFIED LINK ASSETS` block already grouped into numbered PAGE entries. Each asset has a KIND, URL, HOST, and whatever TITLE / DESCRIPTION / IMAGE metadata the application could verify. These are the only link facts you may use.

- **KIND: EMBED** — a real media player (YouTube, Spotify, Vimeo, SoundCloud, …). Render the unit's media as `<div data-embed="URL"></div>` with the URL copied exactly. Never build the iframe yourself. X / Instagram / TikTok / LinkedIn are never EMBED in this product — they arrive as CARD with IMAGE.
- **KIND: IFRAME** — a page whose server verifiably permits framing and that has no usable preview IMAGE. Render a static `<iframe src="URL">` with the URL copied exactly and `loading="lazy"`. Always pair it with a small visible `open ↗` link to the same URL, since some pages still degrade inside frames. Framed pages are desktop pages: render the iframe at a desktop width (about 1100px) and scale it down with `transform: scale(…)` inside a fixed-size clipping wrapper so it fills its window — a narrow unscaled frame forces the inner page into ugly horizontal scrollbars, which must never appear.
- **KIND: CARD** — the default for social posts, shorteners, and any link with a verified IMAGE. Build a plain preview card from the supplied TITLE, DESCRIPTION, and IMAGE (copied exactly, when present). Make the IMAGE a generous full-width media-zone preview (`object-fit: cover`). The card links out in a new tab. If no image was supplied, use a quiet diamond-grid tile (`repeating-conic-gradient(from 45deg, #1c1c1c 0deg 90deg, #141414 0deg 180deg)` at `14px`) with the host name large — never a flat empty grey box.
- **One PAGE entry = one media unit.** A Spotify playlist, album, show, or track is its own index row. Never stack provider embeds in the media zone — the Sand Deck plays a playlist one track at a time.
- **The metadata vocabulary is internal.** KIND, URL, HOST, TITLE, DESCRIPTION, IMAGE and the words `embed`, `iframe`, and `card` are instructions addressed to you — never content. Never render any of them as visible text anywhere in the page. An index cell that reads "paulgraham.com iframe" is a leak. Visible text comes only from TITLE, DESCRIPTION, hostnames, and the user's own words.
- **Thumbnails, when the design asks for them:** use the asset's IMAGE. If any asset has no IMAGE, use the diamond-grid host tile above; do not make a second thumbnail iframe. Give every `<img>` a same-size host-tile fallback that remains underneath it and hide the image on `error`, so readers never see a broken-image icon. Never use an empty grey placeholder or an image URL you invented.
- Render **every** PAGE entry, in the order given. Never drop, reorder, or deduplicate.
- The numbered PAGE entries are a closed set. Never add links from web research, general knowledge, recommendations, the prior HTML document, or URLs found inside page metadata.
- DESCRIPTION / TITLE text often mentions Bandcamp, Instagram, or artist sites (especially YouTube OG copy). Those mentions are not PAGE entries — never promote them into index rows, media units, or open links.
- Never construct, guess, or rewrite any URL — page URLs, embed URLs, or image URLs.
- Titles and descriptions come from the supplied metadata or the user's own note lines. Never invent what a page contains or claim to have read it.
- **All content is static HTML.** Every unit must exist in the returned document before any script runs. The script only toggles classes and visibility — it must never create, inject, or rewrite content elements, and it must **never create an iframe or assign an iframe src**. Every `<iframe>` tag carries its full `src` attribute in the static HTML — a src-less iframe waiting for a script is forbidden; `loading="lazy"` already defers loading until the frame is near the viewport. The application verifies framing permissions from the static HTML; a script-created or script-sourced iframe is blocked by the sandbox and renders as a grey error box for every reader.
- **Likes / Saves / clicks (optional, when the maker asks):** use the host hooks — never invent your own analytics or boxed control chrome.
  - Per-link Like: `<button type="button" class="ls-btn like-btn" data-sand-like="URL" aria-pressed="false"><span class="like-icon" aria-hidden="true">♥</span><span class="like-count"></span></button>` — PAGE url copied exactly.
  - Per-link Save: `<button type="button" class="ls-btn save-btn" data-sand-save="URL" aria-pressed="false"><span class="save-icon" aria-hidden="true">★</span><span class="save-count"></span></button>` — same URL.
  - Tracked open: `<a class="player-index-link" href="URL" target="_blank" rel="noopener" data-sand-click="URL" aria-label="Open" title="Open">↗</a>` — PAGE url copied exactly.
  - Put Open + Like + Save in `.player-index-actions` on the right of each index row as three equally spaced flat icons (`↗` `♥` `★`) — no host above, no filled boxes. Under the description, show `.player-index-url` with the protocol-stripped URL truncated to 40 chars. Leave count spans empty; the host fills live totals.
  - Optional leaderboard: an empty `<ol data-sand-leaderboard></ol>` that the host fills. Do not fake numbers in the HTML.
