# Commentary System

Kubrick-voiced commentary on your saved content, drip-fed into the
`/network` feed over time.

---

## How It Works

Two personas — **Hofstadter** and **Jung** — look at the images attached
to your high-affinity content and write responses. Each persona has two
modes, so a qualifying item gets up to 4 comments:

| Persona    | Mode     | What it does                                     |
|------------|----------|--------------------------------------------------|
| Hofstadter | Open     | Reacts freely to the image                       |
| Hofstadter | Analogy  | Finds a structural isomorphism from another domain |
| Jung       | Open     | Reads the image as diagnostic of the collector    |
| Jung       | Fable    | Writes a fable that indirectly teaches a concept  |

The fable prompt is attributed to @AmandaAskell via @threeaus.

### Qualification Criteria

An item qualifies for commentary when all three conditions are met:

1. `metric.instructions >= 0.3` — the item has instructional content
2. `psycho.hofstadter >= 0.5` or `psycho.jung >= 0.5` — at least one
   persona has high affinity
3. The item has a non-avatar HTTP(S) image (thumbnail, mediaUrl, or
   images array)

Items that already have commentary are skipped.

### Generation

Commentary runs from the Import page (`useKubrickCommentary` hook).
The API route `POST /api/patterns/kubrick-commentary` sends each item's
image + text context to Claude Sonnet (with vision) and streams results
back via SSE. Both comment types for a persona run in parallel. Results
are saved incrementally every 3 items into the same `embodied_results`
blob in IDB.

Model: `claude-sonnet-4-20250514` (fallback: `claude-3-5-sonnet-20241022`).
Max tokens per comment: 2048. Rate limit backoff: 15s/30s. Credit
exhaustion aborts the stream.

---

## Drip Feed Schedule

Commentary is generated all at once but **released gradually** — 5
comments per day, spread across local waking hours. This turns a bulk
AI output into an ongoing stream of content to look forward to.

### Release Slots

| Slot | Local Time |
|------|------------|
| 1    | 9:00 AM    |
| 2    | 11:00 AM   |
| 3    | 1:00 PM    |
| 4    | 4:00 PM    |
| 5    | 7:00 PM    |

The first release starts the morning after the queue is built. If 200
comments are queued, they'll take 40 days to fully release.

### How the Queue Works

When commentary generation completes (or on first `/network` load if
commentary exists but no queue does), the system:

1. Extracts every individual comment from all classified items
2. Sorts deterministically by `url + kubrick + type`
3. Assigns `releaseAt` timestamps at 5/day across the slots above
4. Saves to IDB (`wvrld` DB, `classify` store, key `commentary_queue`)

On every `/network` feed load:

1. Reads the queue from IDB
2. Filters to items where `releaseAt <= Date.now()`
3. Creates standalone `FeedItem`s from released comments
4. Merges them into the feed at the top (newest first)

### "New Posts" Banner

Tracks `lastFeedVisitAt` in localStorage (`wvrld_commentary_last_visit`).
When the feed loads and there are released comments newer than the last
visit, a sticky blue banner appears: **"N new posts"**. Clicking it
scrolls to the top and updates the timestamp.

---

## Data Storage

### Commentary on classified items

Nested inside `embodied_results` in IDB:

```
ClassifiedItem.commentary = {
  hofstadter: { open: "...", structured: "..." },
  jung:       { open: "...", structured: "..." }
}
```

The API sends distinct `commentType` values (`open`, `analogy`, `fable`)
but the client stores `analogy` and `fable` both under `structured`.

### Commentary queue

IDB key: `commentary_queue` in the `classify` store.

```typescript
{
  items: CommentaryQueueItem[],
  builtAt: number  // when the queue was last built
}
```

Each queue item:

```typescript
{
  id: string              // "${url}::${kubrick}::${type}"
  url: string             // original item URL
  kubrick: string         // 'hofstadter' | 'jung'
  type: 'open' | 'structured'
  text: string            // the full commentary text
  releaseAt: number       // ms timestamp
  originalTitle: string
  originalThumbnail?: string
  originalDomain: string
}
```

### Last visit timestamp

localStorage key: `wvrld_commentary_last_visit` (ms timestamp string).

---

## Feed Integration

Released commentary appears as **standalone posts** in the `/network`
feed, not as inline annotations on the original item.

Each commentary post is attributed to its persona (Hofstadter or Jung)
as the "editor." The card shows:

- Persona avatar (gradient circle with emoji) + name in color + verb
- Compact reference to the original item (thumbnail, title, domain pill)
- Full commentary text in Inter 14px

The verb varies by type:
- Open: "left a comment"
- Hofstadter structured: "shared an analogy"
- Jung structured: "told a story"

Commentary posts sort by `releaseAt` (newest first) and appear above
the shuffled regular feed content.

---

## Key Files

| File | Role |
|------|------|
| `src/hooks/useCommentaryQueue.ts` | Queue management: build, load, new-count, visit tracking |
| `src/hooks/useKubrickCommentary.ts` | Commentary generation hook (calls API, saves to IDB, builds queue on complete) |
| `src/app/api/patterns/kubrick-commentary/route.ts` | Server-side Claude vision API with SSE streaming |
| `src/app/network/NetworkFeed.tsx` | Feed integration: `CommentaryPostCard`, `NewPostsBanner`, queue loading in `loadAllNetworkData` |

---

## Future Ideas

These are things to consider adding or changing. Nothing is decided.

- **More personas.** Any editor with a vision-capable prompt could
  generate commentary. Muir on nature photography. Rams on product
  design. Wintour on fashion. Each would need qualification criteria
  (which psycho/metric thresholds) and two prompt modes.

- **Configurable rate.** The 5/day rate is hardcoded in
  `useCommentaryQueue.ts` (`COMMENTS_PER_DAY` and `RELEASE_HOURS`).
  Could expose this in a settings UI or just tweak the constants.

- **Shuffle order.** Currently comments release in deterministic URL
  sort order. Could shuffle before assigning timestamps so the content
  variety per day is higher (mixing domains, mixing personas).

- **Interleave open and structured.** Right now both types for one
  item might release back-to-back (same URL, sorted by type). Could
  spread them apart so you get the open comment one day and the analogy
  or fable days later — a callback to something you've already read.

- **Reply threading.** Commentary posts could link back to the original
  post in the feed (not just a reference card). Clicking the reference
  could scroll to or highlight the original.

- **Server-side queue.** Moving the queue to the database would enable
  cross-device sync, push notifications, and true cron-based release
  independent of browser visits.

- **Quality filtering.** Some generated commentary is better than
  others. A quality score or manual curation step before queueing could
  ensure only the best comments make it into the drip feed.

- **Re-commentary.** Items that were commented on could be re-run with
  different prompts, or the same prompts after the underlying model
  improves. Would need a "version" field on the queue item.

- **Vision-only commentary.** Currently requires `instructions >= 0.3`.
  Some visually striking content (art, photography, design) might
  deserve commentary even without instructional scores. Could add an
  alternative qualification path based on `art` or `look` metrics.
