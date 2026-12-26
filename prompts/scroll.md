# Scroll

---

Build one self-contained, shareable **Scroll**: a single-page reading document where every verified link is its own full-viewport chapter. Same closed link collection as a Surf — no carousel player card. Readers scroll (or use the fixed side nav) from chapter to chapter; the document loops from the last chapter back to the first.

## Structure

1. **Fixed side nav** — plain numbers only (`1`, `2`, `3`… — no leading zero, no boxes, no thumbnails). Type alone on the open canvas. Active chapter is brighter.
2. **Content column** — left-aligned, not centered. Left inset is a % of the object pane width: `--scroll-inline-start: clamp(56px, 18%, 300px)` so a wide/no-nav stage gets ~300px of air, while a narrow pane (nav open) sits ~50–100px off the left edge. Column `width: min(600px, calc(100% - var(--scroll-inline-start) - 48px)); max-width: 600px`. Everything inside left-aligned.
3. **Chapters** — one viewport-tall section per PAGE entry (`min-height: 100vh` / `100dvh`), in verified order:
   - **Media** — embed the link as fully as possible:
     - **EMBED** → `<div data-embed="URL"></div>`
     - **IFRAME** → static `<iframe src="URL" loading="lazy">` scaled into the media window; prefer verified IMAGE as the visible hero when framing may blank out
     - **CARD** → image preview (`object-fit: cover`) or diamond-grid host tile; links out
   - Media preview: `width: 400px; max-width: 100%`, left-aligned (not full-bleed).
   - **Headline** — directly beneath the media preview: very large display title (PAGE TITLE, or host if untitled), about `clamp(31.5px, 5.25vw, 54px)`, weight 700, tight tracking, off-white. No horizontal stretch / scaleX.
   - Optional quiet collection eyebrow on the first chapter only when the collection name differs from that chapter's title.
   - Beneath the title: short description when useful, then host + `open ↗`.
4. **Loop** — after the last real chapter, include an identical clone of the first so continuous downward scrolling returns to the start; teleport scroll position to the real first with the same in-section offset (no visible jump).
5. **Scroll** — native scrolling only. No scroll-snap jacking and no wheel hijacking.

## Style

- Host paints a page wash behind a transparent document: black for the top ~80%, desaturated purple for the bottom ~20% (`#2c2436`). Do not cover it with an opaque body fill — nav and prompt panes stay transparent so the same wash reads across the shell.
- Editorial off-white type; one charcoal media surface per chapter; restrained lavender-grey secondary text.
- No Surf player card / index rows. Depth is the vertical sequence of full chapters.

## Asset rules

Identical closed-collection rules to Surf: only VERIFIED LINK ASSETS, exact URLs, static HTML for every unit (never script-created iframes), metadata vocabulary never leaks into visible copy.
