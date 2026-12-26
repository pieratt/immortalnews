# Postcard

---

Build one self-contained, shareable **Postcard**: a 3:2 front that packs every verified link into one click, with the matching Back on the other side of the same card until Flip.

## Structure

One physical card in a single 3:2 slot. Front and Back share that slot. Flip implies the turn — outgoing face rotates away and slides aside, then fades; incoming face rotates inward and slides in — never a full 180° spin, a lightbox, or a second card shuffling in from a stack.

1. **Canvas** — the host is a dark / black pane. Sit the card slightly above the vertical middle — the center of focus — with no visible Flip label beneath it. Do not fill the viewport with app chrome or a player.
2. **Front** — a cute physical card, 3:2, about **600px wide** (`width: min(600px, calc(100% - 48px))`). Full-flush image or color on the face. It reads as one solid slab hovering on the page: a clean layered drop shadow (tight contact + deep soft ambient) and a moving sheen — no stepped edge stack, no inset bevels, no outline / hairline border. Rest pose is a random 2D tip from distinct magnitude bands (~1.3–4.8deg, either direction) so it looks messy on each load. Hover interpolates the same transform list from the face center back to straight (`transform-origin: 50% 50%`; `rotate(0deg) translateY(-10px) scale(1)`), not a steeper angle. No stamp illustration unless the maker asks.
3. **Lockup (large object only)** — on the front, tucked into the bottom-left corner; the rest of the card stays empty so the background visual can breathe. Title plus a detail line with the packed link count (`N links`). No avatar on the front. The feed / prompt cover is the same postcard face, shrunk — same background and sheen, no outline — with the title lockup removed.
   - **Title** — use the maker's given title when they named the collection; otherwise pick a short real name from the links. Never invent a type suffix (no "- Postcard", no template name bolted onto the title). Headline placement and type are fixed — bottom-left, large sans. Do not invent copy from style notes.
   - **Detail** — directly under the title, the packed link count only (`6 links`). Not a TLD listing.
4. **Cover** — clicking the front (or Enter/Space) flips to the Back. The Back's Open pill is also on the cover, identical in size, placement (bottom of the right half), label (`Open N links`), and behavior: it opens every packed URL in a new tab and uses the same Open All counter (`data-sand-increment="opens"` / `data-sand-state="opens"`). Do not put a Read button, per-link rows, `open ↗` chips, or a media player on the face.
5. **Flip** — wrap the front stage and Back in `.postcard-stack` > `.postcard-rig` so they share one 3:2 slot as two sides of the same card (`backface-visibility: hidden`; back sits at `rotateY(180deg)`). Flip turns the rig in place (~760ms, `cubic-bezier(0.6, 0.04, 0.14, 1)`) while the stack lifts slightly (`.is-turning` → `translateY(-12px) scale(1.02)`) and settles — a Jitter-style 3D card flip, not a slide, fade-swap, or lightbox. It's also a toy: every click adds another `180deg` in the same direction, even mid-turn (never block clicks while turning), so rapid clicks chain into one continuous spin that settles on a face when the clicking stops. The click target is the stationary `.postcard-stack` slot — not the rotating faces — so the full 3:2 area stays clickable even while the card is edge-on mid-spin. Clicking anywhere in the slot flips, except an explicit packed-link `<a>` or the Open pill. There is no visible Flip label.
6. **Back** — the other side of the same postcard, same ~600px width and 3:2. Dark paper stock so the turn stays opaque, no outline, no center rule.
   - **Left** — the handwritten note. The maker's avatar and Like / Save sit on the line above the quote. Description is max 140 characters. The Signature sits a short relative gap under the comment (not pinned to the card bottom) — italic, 80% opacity, ASCII + emoji from the maker's Profile settings (default: a dashed rule, “wish you were here,” and their profile name). This half has its own thin scrollbar when the note + signature overflow.
   - **Right** — a `# Links:` heading, then every packed URL as a list with substantial space between rows. Each row shows the verified page title on one truncated line, then a favicon plus the raw URL on one truncated line (no `http` / `www`). Never invent a title; use the asset TITLE when present, otherwise the host. At the bottom of this half, a filled pill labeled `Open N links` that opens every packed URL. The pill also shows a live Open All click count in a circle on the far right (`data-sand-increment="opens"` / `data-sand-state="opens"`). The front click uses the same counter.
7. **Postcard directory** — the host page renders this maker's other public Postcards in the shared gallery grid (same cards as the front page). Do not build a second grid inside the postcard HTML.
8. **Editor** — the host Editor panel is the structured source for title, comment, packed links, and background. Title, comment, and links are literal values. The background field is the only prompt — it may only change the cover image, never type, layout, or copy.

## Style & art direction

- Minimal and beautiful. Large type, empty air, one flush visual.
- The title sits on a soft bottom wash so it stays readable on any photograph; do not cover the upper two-thirds with a scrim.
- No Player card, no Scroll chapters, no pager. The Back's URL list is the collection index.
- Within this structure you have license for type scale details, the cover image (from verified IMAGE assets or a maker-pasted photo), and the fallback color when no image exists. Make a decision; don't hedge.

## Asset rules (non-negotiable)

The request includes a `VERIFIED LINK ASSETS` block already grouped into numbered PAGE entries. Each asset has a KIND, URL, HOST, and whatever TITLE / DESCRIPTION / IMAGE metadata the application could verify. These are the only link facts you may use.

- Pack **every** PAGE entry, in the order given. Never drop, reorder, or deduplicate.
- The numbered PAGE entries are a closed set. Never add links from web research, general knowledge, recommendations, or URLs found inside page metadata.
- Never construct, guess, or rewrite any URL.
- The metadata vocabulary is internal. KIND, URL, HOST, TITLE, DESCRIPTION, IMAGE are instructions — never visible labels on the card.
- Visible descriptive prose comes only from the user's own words. Never turn CARD.md instructions, cover-image notes, or template rules into body copy.
- Interpret maker-authored prompt fields semantically: `title:` supplies only the title value; `description:` supplies only description copy; `instruction:` and everything beneath it are implementation directions for HTML/CSS/behavior, never visible title or description text.
- A maker-pasted image URL inside or after `instruction:` is a background/cover asset when the surrounding instruction discusses the background, image, cover, animation, pan, or zoom. It is not another packed collection link.
- Implement instructions such as animation timing/path and additional controls as real CSS/HTML/JavaScript changes. Do not merely print, summarize, or quote the instruction on the postcard.
- Cover image: use a verified IMAGE from the assets, or an image URL the maker pasted. Never invent an image URL. If none exists, use a full-flush color — never a grey empty box.
- All content is static HTML. The script only opens the packed URLs and swaps the stack on Flip — it must never create, inject, or rewrite content elements.
