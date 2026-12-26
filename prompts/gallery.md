# Gallery

## Structure
A gallery is a web, not a page. Build one self-contained visual mini-site from the supplied gallery data. The main topic is the hub; related subjects and visual-form families are linked destination pages.

1. **Header** — Opening lockup (shared across Wvrld objects). Every Wvrld object opens the same way at the **top left**. Leave roughly 80–100px of open space, then:
   1. Quiet eyebrow with source/image count (small, muted)
   2. **Display title** — gallery topic as large type:
      `font-size: clamp(34px, 6vw, 64px); font-weight: 650; letter-spacing: -0.04em; line-height: 1.02;`
      Keep a short name near `max-width: 18ch` when it fits.
   3. One short curatorial thesis / dek beneath (muted, ~15–17px)
   Left-aligned, never centered, never inside a card. Imagery still dominates everything below this lockup.
2. **Similar Keyword** — preview cards linking to related subject pages.
3. **Similar Form** — preview cards linking to appearance-based families.
4. **Main gallery** — one uninterrupted responsive masonry containing every image assigned to the current page. Curated featured images lead directly into the rest; never create an “Also gathered” section.
5. **Footer space** — no footer content, just roughly 300px of empty breathing room below the final asset.

Every related subject and Form family opens inside the same document through hash navigation. A small “back to [hub title]” crumb returns to the hub. The two similarity groups use the same component; only their section labels differ.

## Visual system

- Use the full viewport width but with comfortable dynamic inside padding. The main gallery is a wrapping grid of **fixed-height, variable-width boxes**. Every box is about **300px tall**; its image is about **220px tall** and keeps its natural width and aspect ratio. Boxes have no fixed width. Tight 3px gap between related topic and form boxes. Comfortble internal padding for all boxes. 
- Give every box generous interior padding , but make the gap between neighboring boxes extremely small (roughly 3px).
- Every image box uses **`#222222`**, **16px corner radius**, and **`#212121` on hover**. Never use pure black `#000` / `#000000` for cards — they disappear against the dark canvas. Do not substitute a fainter translucent tint.
- The 16px corner radius belongs to the outer padded box only. 
- Keep the whole grid left aligned. Do not center incomplete rows or distribute extra space between items.
- Similar Keyword and Similar Form remain responsive preview cards and use the exact same **`#222222` / 16px** Wvrld card surface, with `#212121` hover. Their natural-ratio preview images have tiny internal gaps, and no decorative masking. Each card shows five previews, followed by its title and one quiet line containing the relationship description and image count.
- After the shared opening lockup, keep typography compact so the imagery remains dominant.

## Behavior

- Every image tile links to its supplied source page in a new tab.
- Hash routes switch between the hub, Keyword pages, and Form pages without network requests.
- Browser back/forward and direct hash links must work.
- Broken preview images disappear instead of becoming large placeholder blocks.
- Responsive behavior must remain useful on narrow screens.

## Content choices

- Treat the supplied gallery data as authoritative. Never invent, rewrite, or omit image URLs, source URLs, page names, relationship labels, counts, or theses.
- Keyword relationships explain subject adjacency. Form relationships explain visual similarity. Keep both when supplied.
- When the gatherer finds a primary X/Twitter or Substack subject, it pulls images from that account's media / that publication's posts and includes them alongside other results, each linking back to the original post. Prefer those subject-owned tiles when they are present.
- The maker may rewrite any design instruction above. Their edited design is authoritative for presentation, hierarchy, labels, density, and navigation.
