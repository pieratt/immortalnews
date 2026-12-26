# aenternet Tests Prompt

Use this as the portable testing and calibration plan for an aenternet-style importer, classifier, and interface.

## Goal

Do not only test whether the app runs. Test whether the system preserves taste.

aenternet has four risks:

1. Importers silently miss or lose data.
2. The classifier becomes keyword routing instead of embodied scoring.
3. The UI breaks object permanence and makes the library feel unstable.
4. Editor comments confuse authorship, context, or reply order.

The tests should catch those failures early.

## Importer Tests

For every source, create a small fixture and run the same behavioral checks.

Test:

- Starts from idle and enters running.
- Streams progress logs before completion.
- Handles login-required without pretending it failed.
- Can cancel mid-import.
- Saves completed data to IndexedDB.
- Reloads from IndexedDB before localStorage.
- Survives localStorage quota failure.
- Deduplicates repeated URLs.
- Normalizes source-specific data into the shared item shape.
- Preserves text-heavy content for Kindle, tweets, notes, and posts.
- Reserves thumbnails/images without requiring them.

Manual browser-extension checks:

- Fresh install.
- Extension reload while app is open.
- User not logged into target site.
- Target site opened in a stale/discarded tab.
- Slow network.
- API pagination with retry.
- DOM scraper on a virtualized list.

The pass condition is not "all items imported". The pass condition is "the user always knows what happened, partial data is not lost, and the next run can recover."

## Classification Tests

Use a stratified sample across sources. Do not test only the prettiest data.

Run prompt variants on the same items:

1. Current embodied prompt.
2. Pure names with minimal definitions.
3. Keyword-heavy definitions.
4. A deliberately weaker prompt to expose drift.

Measure:

- Coverage: items with at least one score.
- Average dimensions per item.
- Score distribution.
- Per-dimension counts.
- Per-dimension correlation between variants.
- Top-dimension agreement.
- Empty-score rate.
- False positives on known traps.

Important traps:

- `shadow` must not fire on literal shadows, dark design, gothic mood, occult imagery, black clothing, or weird art unless the content is actually offensive.
- `music` must not fire on every podcast or every post about a musician.
- `video` must not fire on static images.
- `longform` must not fire on short posts or product pages.
- `products` must require a real purchase path.
- Editors must not collapse into topic labels.

A good classifier is not maximal. It is discriminating. Lower coverage can be correct if empty items really do not call any character.

## Prompt Exhaustion Tests

Test whether adding dimensions makes the model worse.

Run increasing dimension counts:

```text
5 -> 12 -> 17 -> 25 -> 35+
```

Watch for:

- Score compression: everything becomes 0.4-0.6.
- Zero-rate collapse: almost every item gets something.
- Dimension bleed: nearby characters claim the same evidence.
- Format confusion: tools become platform labels.
- Editor confusion: celebrity taste becomes biography/topic matching.

If more dimensions improve discrimination, keep them. If they create mush, split passes or cut dimensions. Copywriting quality matters more than taxonomy ambition.

## UI Tests

Use fixture data first, then real imports.

Fixture should include:

- 100-200 mixed-source items.
- Text-only posts.
- Image-heavy posts.
- Missing thumbnails.
- Duplicate URLs across sources.
- Kindle/book notes.
- High editor scores.
- Low/no-score items.
- Generated editor replies.
- Follow-up user questions.
- Stable marginalia assignments.

Check:

- List and Grid reflect the same active collection.
- Filters combine correctly: mutually exclusive within group, AND across groups.
- Filtered pages sort by active relevance before reply/history promotion.
- Sidebar row order does not jump after filter changes.
- Domain/filter counts remain visible and plausible.
- Inactive controls are dimmed but readable.
- No auto-scroll steals the user's position.
- Grid images are not cropped into arbitrary masks.
- Missing thumbnails do not collapse layout.
- Clicking posts and marginalia navigates internally as expected.
- Load more or pagination does not duplicate items.

## Editor Reply Tests

Create cases with:

- A source post.
- One generated editor reply.
- One user follow-up question.
- One generated answer to that question.
- Two editor modes for the same editor.

Verify:

- Generated replies render full length.
- The source post bumps on unfiltered home/list pages.
- Filtered dimension pages still sort by filter relevance first.
- User questions render as user-authored reply items.
- Editors do not appear to ask themselves the user's question.
- Reply caches invalidate after generation.
- Post pages and list pages agree about reply state.

## Marginalia Tests

Verify:

- Each post's marginalia assignment persists across reload.
- Adjacent posts avoid repeating the same side reference.
- Kindle posts receive note-text marginalia.
- Marginalia click opens the internal related post page.
- Refresh does not churn the side column.

Marginalia should feel like memory, not recommendations changing underneath the user.

## Acceptance Test

Run this final scenario:

1. Load a fixture with mixed sources.
2. Import or simulate one source.
3. Classify a stratified sample.
4. Open the main UI.
5. Toggle an element, a tool, an editor, and a domain.
6. Open a post from List and one from Grid.
7. Generate or load an editor reply.
8. Ask a follow-up.
9. Reload.

The system passes if the user's world remains recognizable after reload: imports persist, filters make sense, replies keep authorship, marginalia stays stable, and the same library can be seen as both a feed and a shape.

## What To Think About

The most dangerous bugs are not crashes. They are subtle betrayals: losing a user's import, inventing a taste signal, moving the sidebar under their eyes, changing marginalia every refresh, or making an editor speak in the user's place. Test for those.
