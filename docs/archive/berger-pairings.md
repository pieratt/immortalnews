# Berger Pairings

A meta-process that runs **after** imports and **independently of**
classification. It cross-references the user's saved images against the
user's saved text passages, producing defensible image↔text pairings
that are rendered on a dedicated, media-rich `/berger` page.

Berger is **not a Kubrick / not an editor / not a voice.** He does not
appear in the network sidebar, the filter rail, the editor avatars, or
the post reply chooser. He is a thorough cross-referencer with a
discerning filter — closer to a research librarian than a critic.

The system is named "Berger" only as an internal handle. The prompt
itself is intentionally clinical and avoids first-person voice or
essayistic flourish.

---

## Why It Exists

The 12 editors each have an opinion. They each look at one item and
score it through their own taste. Berger is the inverse: he holds no
preference for any single item, and his job is exhaustive rather than
inspired. He absorbs every image and every passage, then reports the
connections he can defend.

The connections matter because they are tenuous. Most images speak to
nothing in the user's reading. A few rhyme with one passage. A small
number open onto two or three. The selectivity is the point — the page
becomes valuable in proportion to how much it refuses to pad.

---

## How It Works

### Inputs
- **Images.** Walked directly from imports (YouTube thumbnails, Twitter
  media, Instagram, Tumblr photos). No classification gate. Avatars and
  data: URIs are skipped. Same image URL across multiple posts
  is deduplicated.
- **Corpus.** Kindle highlights, loaded directly from the
  `kindle-highlights` import. Each highlight ≥ 30 chars becomes one
  entry with a stable id (`kindle-1`, `kindle-2`, ...).

### Process
For each image, the API sends Claude Sonnet vision a single image plus
a rotating window of up to 60 corpus entries. The system prompt is a
clinical "research librarian" with strict criteria for what counts as a
defensible link (structural, symbolic, thematic, ideological,
compositional). It is told to prune ruthlessly and that empty is a
correct answer.

Because the per-call corpus is windowed, image `i` sees corpus quotes
`[i*60 .. i*60+60] mod N`. Over many runs the windows rotate so every
quote eventually meets every image — but a single batch is cheap.

### Output
Per image, 0–3 `{ quoteId, note }` pairings. The note is 2–4 sentences
of plain prose explaining the link in concrete terms.

---

## Storage

IndexedDB key: `berger_pairings` in the `wvrld` DB / `classify` store.

```ts
{
  builtAt: number,
  corpus: BergerCorpusEntry[],
  images: BergerImageRecord[]
}
```

Each `BergerImageRecord` keeps the original URL, image URL, and the
pairings produced for it (which may be empty — empty records still get
saved so we don't re-process them in the next batch).

`useBergerPairings` is the only consumer. It loads on mount, surveys
the available image/corpus counts, and exposes:

- `surveyAvailable(items)` — refresh counts
- `run(items, batchSize)` — process the next N un-paired images
- `cancel()` — abort the in-flight stream
- `clear()` — wipe everything and start fresh

---

## UI

The `/berger` page is the entire surface:

- **Masthead:** Berger as a meta-process. Serif title, small uppercase
  "meta · pairings" eyebrow, italic explanatory paragraph.
- **Status bar:** corpus size, paired count, skipped (no rhyme),
  remaining queue, batch size input, run / cancel button, optional
  "clear all pairings" link.
- **Stream:** for each image with at least one pairing, a card with the
  full-width image, a source meta line, and a vertical stack of
  blockquote + author/title + Berger's note.

The Import page has a single discreet `→ berger pairings` link that
opens this page.

---

## Files

| File | Role |
|------|------|
| `src/app/api/patterns/berger-pairings/route.ts` | SSE endpoint. One Claude vision call per image. |
| `src/hooks/useBergerPairings.ts` | Orchestration: corpus building, image queue, IDB persistence, batch runs. |
| `src/app/berger/page.tsx` | The media-rich page. Walks imports directly to seed the queue. |
| `src/components/desktop/ImportPage.tsx` | Tiny `→ berger pairings` link in the import readout. |

---

## Cost & Limits

- One Claude Sonnet vision call per image. Roughly $0.02–0.04 per image
  with a ~60-quote window.
- Default batch size 25; user can adjust 1–500. Cancel works mid-batch.
- The route hard-caps pairings at 3 per image even if the model returns
  more.
- Rate limits are retried with backoff. Credit exhaustion aborts the
  stream cleanly.

---

## Future Ideas

These are not committed; just notes.

- **Wider corpus.** Add Tumblr text posts, longform article excerpts,
  ChatGPT conversations as additional `BergerCorpusEntry` sources.
- **Multi-pass pruning.** After the first pass, optionally re-run the
  N strongest pairings against the full corpus (not the rotating
  window) to catch better matches the model didn't see the first time.
- **Per-pairing confidence.** Ask the model to emit a 0–1 strength
  score along with the note, and let the page filter by it.
- **Per-image detail page.** Right now it's one stream. A
  `/berger/[imageHash]` page could show a single image with all of its
  paired passages and adjacent images that share quotes.
- **Reverse view.** Pivot the same data the other way: per passage,
  show every image that paired with it. The text becomes the index.
