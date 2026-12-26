# aenternet UI Prompt

Use this as the original interface prompt for an aenternet-style personal internet surface. It is written for a coding agent or product designer who needs orientation more than an exhaustive spec.

## North Star

You are not building a dashboard. You are building a personal internet surface: a small operating system for someone's saved life online.

The user has imported thousands of links, highlights, posts, products, songs, videos, images, and notes. An AI has scored each item across elements, tools, and editors. The interface should let the user feel that their taste has shape.

Make it scannable before beautiful. Make it personal before clever. Preserve object permanence: things can dim, fill, expand, bump, or annotate, but they should not randomly move or disappear.

## Core Surfaces

Build three mutually reinforcing views:

1. **List**: the history-first reading feed.
2. **Grid**: the visual reflection of the same collection.
3. **Post Page**: a focused page for one item, with context around it.

List and Grid are not separate products. They are two ways of seeing the same library. Filters, generated replies, and marginalia should make sense across both.

## Layout

Use a centered single-page layout with a calm black background. Keep the page readable, not cramped.

- Header: centered avatar or mark, then domain/app icons below it.
- Left rail: fixed near the left edge, vertically centered, text-first, low ceremony.
- Main content: List and Grid side by side on wide screens.
- Feed column: posts, replies, filters, and text.
- Grid column: image-heavy visual map of the same active collection.

The left rail is navigation, not content. It should include the product name, short subtitle, member/link metadata, elements, tools, domains, and footer links like home/about/login. Counts should be small and stable.

Do not add a separate top-left home link on post pages. Let the spatial model stay simple.

## Navigation

The nav should feel like a control surface, not a marketing menu.

- Elements and tools are filters.
- Domains are filters.
- Editor names can be identity pages and filters.
- Domain icons are clickable app icons with brand colors.
- Active filters brighten; inactive peers dim but remain visible.
- Counts stay visible and should match the current filter universe.

Within each filter group, selection is mutually exclusive. Across groups, filters combine with AND logic. Element + tool means "mind and podcast", not "mind or podcast". A domain filter narrows the same universe.

Filtered pages should sort by relevance to the active filter before history bumps or generated replies. If the user is on a dimension page, the best matches must win.

## List

The List is history-first, not history-only.

At the top, show posts bumped by generated editor replies. Then show the persistent feed history. Then show the rest of the library. Browser reload may introduce one unseen post; normal navigation should preserve the stack.

Each post should be readable at a glance:

- Source/domain line.
- Title or native text block.
- Thumbnail or reserved media space.
- Inline action row.
- Marginalia beside it when available.
- Replies below it when opened or generated.

Do not truncate generated replies. If an editor spoke, let the full answer live inline.

## Grid

The Grid is the visual override of the List.

Use a responsive image grid with generous gaps. Images should never be masked into arbitrary crops. If an image is too tall, shrink the whole image to fit the row. Center rows by actual fitted image width, not fixed boxes.

Clicking a grid item opens a floating read card or navigates to the post, depending on the local mode. The grid should reflect filters immediately, and changing filters should force a fresh row layout.

## Marginalia

Marginalia is the quiet magic.

For each post, assign a stable side reference that helps the post feel connected to the rest of the user's library: a related image, a note, a visual echo, a neighboring idea. Persist the assignment so it does not churn on refresh.

Avoid repeating the same marginalia on adjacent posts. Kindle notes should get note-text marginalia, not generic book covers. Clicking marginalia should navigate internally to the related post page, not eject the user to an external URL.

Marginalia is not decoration. It is the system whispering: "this belongs near that."

## Editors And Comments

Editors are taste lenses first and social presences second.

Classification gives each item `psycho` scores. High-affinity editors can later comment on items, appear as post authors, or answer follow-up questions. A generated editor reply should bump the source post to the top of the List, but the reply still belongs under the source item unless it is intentionally released as a standalone drip-feed post.

Inline reply threading matters:

- The original item appears first.
- The editor's answer appears under it.
- If the user asks a follow-up, render the user's question as a first-class reply with the user's avatar/name.
- Then render the editor's answer.
- Do not make editors appear to talk to themselves when the user asked the intervening question.

Some editors can have multiple reply modes. For example, one mode can be open commentary and another can be a structured analogy or fable. The buttons should be inline and specific, not hidden behind a generic "AI" action.

## Filters

Filters should change relevance, not erase the world.

Use object permanence:

- Sidebar rows keep their order after initial load.
- Items that no longer match can dim when previewing or browsing.
- Counts and bar fills update without reshuffling the sidebar.
- Empty or low-count rows remain visible at lower opacity.

Use hover previews where possible. When the user hovers a filter, temporarily apply its visual effect before click. This makes filtering feel like touching an instrument.

Quality sliders and histograms are optional. If they exist, do not let them dominate the UI. Taste dimensions, domains, and editors are the main controls.

## Action Row

Every readable content card should have one compact action row:

```text
[favicon] [domain] [Go] [editor note pills...] [spacer] [collect] [cut]
```

Keep this row boring and consistent. `Go` opens the original URL. Editor note pills open notes/replies. Collect and cut sit at the far right. Do not scatter actions into separate corners.

## Windows And Dock

If you include floating windows, make them feel like small desktop objects:

- Draggable and resizable.
- Stable z-order.
- Persisted position.
- Optional docked state.
- Tinted scrollbars.
- ESC closes or unfocuses predictably.
- Clicking empty desktop can return attention to the home surface.

The dock should be empty unless something is docked, or it should be a minimal spatial control with only truly global items. Do not build a permanent toolbar full of ghosts. If a Home control exists, it should dim windows and lift the desktop rather than navigate away.

## Visual Rules

- Use Inter or another clean sans for the network UI.
- Use monospace only for small data, counts, labels, and progress.
- Text opacity must stay readable: inactive controls should still be visible.
- Source/domain pills should use brand colors.
- Green means confirmed success, not generic emphasis.
- Thumbnails reserve space even when missing.
- Text-heavy sources render as text, not fake article cards.
- Avoid auto-scrolling. The user's scroll position is part of their memory.

## Data Flow

The UI consumes three merged streams:

```text
imports -> normalized content metadata
classification -> metric, psycho, people, quality
commentary/replies -> editor-authored annotations and threads
```

Merge by normalized URL. Keep original source metadata. Keep user scores and generated replies separate enough that reclassification does not erase them.

## What To Think About

The interface should not explain the taxonomy so much as let the user recognize themselves in it. Editors are not labels; they are reactions. Filters are not database queries; they are ways of holding attention. Marginalia is not recommendation; it is memory. The grid is not a gallery; it is the silhouette of a library.

Build the experience so that the user keeps saying: "I forgot I saved this, but of course this is mine."
