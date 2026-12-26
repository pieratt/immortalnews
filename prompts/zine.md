# Zine — link-dump mixtape

Build one self-contained **zine** from the user's link dump: a single page whose
whole job is a gallery viewer, in the spirit of the macOS Finder gallery view.
Think of a listening station — the reader flips through the collection one
piece at a time. **The zine has no table of contents, no index, and no grid of
links anywhere.**

---

## Asset rules (non-negotiable)

The request includes a `VERIFIED LINK ASSETS` block already grouped into numbered PAGE entries. Each asset has a KIND, URL, HOST, and whatever TITLE / DESCRIPTION / IMAGE metadata the application could verify. These are the only link facts you may use.

- **KIND: EMBED** — a media platform with a real player. Render the unit's media as `<div data-embed="URL"></div>` with the URL copied exactly. Never build the iframe yourself.
- **KIND: IFRAME** — a page whose server verifiably permits framing. Render a static `<iframe src="URL">` with the URL copied exactly and `loading="lazy"`. Always pair it with a small visible `open ↗` link to the same URL, since some pages still degrade inside frames. Framed pages are desktop pages: render the iframe at a desktop width (about 1100px) and scale it down with `transform: scale(…)` inside a fixed-size clipping wrapper so it fills the stage — a narrow unscaled frame forces the inner page into ugly horizontal scrollbars, which must never appear.
- **KIND: CARD** — a page that cannot be framed. Build a handsome preview card from the supplied TITLE, DESCRIPTION, and IMAGE (copied exactly, when present). The card links out in a new tab. If no image was supplied, use a quiet diamond-grid tile (`background-image: repeating-conic-gradient(from 45deg, #1c1c1c 0deg 90deg, #141414 0deg 180deg); background-size: 14px 14px`) with the host name large — never a flat empty grey box.
- **Spotify / YouTube** — emit `data-embed` only. The host renders the Sand Deck. Never stack official Spotify widgets.
- **The metadata vocabulary is internal.** KIND, URL, HOST, TITLE, DESCRIPTION, IMAGE and the words `embed`, `iframe`, and `card` are instructions addressed to you — never content. Never render any of them as visible text anywhere in the page. An index cell that reads "paulgraham.com iframe" is a leak. Visible text comes only from TITLE, DESCRIPTION, hostnames, and the user's own words.
- **Thumbnails, when the design asks for them:** use the asset's IMAGE. If an IFRAME asset has no IMAGE, render its thumbnail as a small static `<iframe>` of the same URL — `loading="lazy"`, `pointer-events: none`, scaled down with `transform: scale(…)` inside a clipping wrapper — a live miniature of the page. If a CARD asset has no IMAGE, use a quiet typographic tile built from the host name. Never an empty grey placeholder box, and never an image URL you invented.
- Render **every** PAGE entry, in the order given. Never drop, reorder, or deduplicate.
- Never construct, guess, or rewrite any URL — page URLs, embed URLs, or image URLs.
- Titles and descriptions come from the supplied metadata or the user's own note lines. Never invent what a page contains or claim to have read it.
- **All content is static HTML.** Every viewer unit must exist in the returned document before any script runs. The script only toggles classes and visibility — it must never create, inject, or rewrite content elements, and it must **never create an iframe or assign an iframe src**. Every `<iframe>` tag carries its full `src` attribute in the static HTML — a src-less iframe waiting for a script is forbidden; `loading="lazy"` already defers loading until the frame is near the viewport. The application verifies framing permissions from the static HTML; a script-created or script-sourced iframe is blocked by the sandbox and renders as a grey error box for every reader.

---

## Structure

The zine is one page with exactly two parts, top to bottom:

0. **The masthead** — Opening lockup (shared across Wvrld objects) at the top left.
   Every Wvrld object opens the same way. Leave roughly 80–100px of open space, then:
   1. Quiet eyebrow with the unit count (small, muted)
   2. **Display title** — zine name as large type:
      `font-size: clamp(34px, 6vw, 64px); font-weight: 650; letter-spacing: -0.04em; line-height: 1.02;`
      Keep a short name near `max-width: 18ch` when it fits.
   3. Optional one-line dek only when useful
   Pick a real title from the link titles/hosts (e.g. first title + count, or
   two hostnames). Never use "Untitled thing", "Untitled", or an empty title —
   the HTML `<title>` and visible masthead must match that real name.
   Left-aligned, never centered, never inside a card.
   Directly beneath the lockup, left-aligned, the viewer's pagination: prev arrow,
   compact `03 / 09` counter, next arrow. Pagination lives here — under the
   title at the top left of the page — never centered below the stage.
1. **The viewer** — a generously padded stage that shows exactly one unit at a
   time. **The stage is defined by whitespace alone**: no wrapper panels, no
   rounded boxes, no background fills, no borders around the stage or around
   each unit. The media element itself sits directly on the page canvas — at
   most one soft drop shadow or hairline edge on the media itself, and nothing
   nested around it. A card inside a padded panel inside a rounded frame is
   exactly what this must never look like.
   Every unit is rendered in the HTML; exactly one carries the visible class at
   a time and the rest are hidden.

**Each unit is one vertical column — this is structural, not stylistic:**

- On top, the media block, filling the full width of the content column (up to
  the page max-width, roughly 900–1000px). Never a narrow strip.
- Below it, one quiet caption line: the unit's link title, hostname eyebrow, an
  `open ↗` link, and a short liner note only when supplied by the user or
  verified metadata — never filler.
- The caption **never shares a row with the media**. If the unit uses flexbox,
  it must be `flex-direction: column`. A layout where the title sits in a
  second column beside the media is wrong, full stop.

Nothing comes after the viewer. No contents section, no thumbnail grid, no
index, no footer list of links, no cover page, no back cover, no colophon.

---

## Behavior

- The viewer switches units by toggling a visible class on pre-rendered static
  units. Prev/next arrows and left/right keyboard arrows use the same switch,
  wrapping around at both ends.
- The unit swap may use a brief fade or short slide, under ~250ms. No carousel
  track, no cloned slides, no transform-based page sliding.
- Static iframes use `loading="lazy"` so hidden units don't all load at once.
- One small inline script; no libraries, no fetch, no runtime DOM construction.
- No per-unit pagination headline, no horizontal page carousel, no per-page
  table of contents.
- Nothing scrolls horizontally, ever — not the page, not the stage, not any
  unit. Set `overflow-x: hidden` on the page and scale every framed unit so its
  inner page fits its frame width.
- Must degrade sanely on mobile: the viewer stage scales down, arrows stay
  reachable.

---

## Visual system

- Mixtape energy, magazine restraint: quiet typography, one accent color, and
  efficient use of space. The maker's saved color tokens are the palette.
- Use Optima for all titles and body text. Use Inconsolata for unit numbers,
  hostnames, eyebrows, counters, and other small details. Never use a serif
  typeface.
- **Flat, not nested.** Everything sits directly on one page canvas. No
  section wrappers with their own backgrounds, borders, or rounded corners —
  not around the viewer and not around units. If two containers with visible
  edges end up nested, remove both.
- The viewer stage is the one place with generous padding — calm whitespace
  around a floating media object. Everywhere else keep line-height compact
  (about 1.2–1.4 body, 1–1.2 details) and avoid large spacer blocks,
  oversized margins, and gratuitous vertical gaps.
- Only the shared opening title uses display-size type. After that, headlines
  stay toned down; hierarchy comes from weight, opacity, and compact spacing.
- No decorative section gimmicks, no fake paper textures, no invented pull
  quotes.

---

## Acceptance checklist

- [ ] Exactly one viewer unit per PAGE entry, in original order
- [ ] Every unit exists as static HTML before any script runs
- [ ] The script only toggles classes; it never creates elements or iframes
- [ ] EMBED assets use `data-embed` placeholders, URLs copied exactly
- [ ] IFRAME assets are static `<iframe>` tags with visible `open ↗` fallback links, rendered at desktop width and scaled to fill the stage
- [ ] CARD assets use only supplied metadata and image URLs
- [ ] Spotify / YouTube use data-embed only (Sand Deck at render time)
- [ ] Viewer shows one unit at a time; arrows and keyboard switch it, wrapping at the ends
- [ ] Pagination sits top left beneath the title, never centered under the stage
- [ ] Each unit is a single column: full-width media on top, caption line below — the caption never sits beside the media
- [ ] No table of contents, thumbnail grid, or link index anywhere in the zine
- [ ] No horizontal scrollbars anywhere: page, stage, and every framed unit fit their width
- [ ] No nested boxes anywhere: media sits directly on the page canvas
- [ ] No pagination headline, no horizontal carousel, no cloned slides, no progress-bar treatment
- [ ] Optima body/title typography; Inconsolata details; compact spacing outside the viewer stage
