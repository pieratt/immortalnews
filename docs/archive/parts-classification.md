# Parts Classification

A record of a discovery made during the development of WVRLD, a members-only link-sharing platform. This document captures the before state, the moment of insight, the after state, and the principles that emerged.

---

## The Problem (Before)

WVRLD used **topic-based classification** to organize ~1,366 imported links across YouTube, Twitter, Wikipedia, Amazon, Spotify, Reddit, ChatGPT, Tumblr, and Kindle. The system worked like every other classification system:

1. GPT-4o received batches of items and extracted keyword "ideas"
2. Ideas were deduplicated and normalized
3. Ideas were grouped into L2 subcategories (AI-generated)
4. Subcategories were grouped into L3 top-level categories (AI-generated)
5. Items were assigned to categories based on keyword overlap

**What went wrong:**

- Categories had no character. A subcategory called "Vacuum Flowers" contained sci-fi, mysticism, and environmental content — bound together only by shared atmosphere words like "God," "Earth," "science." The user called them "goofy sub-categories" with "no real character."
- Single-keyword connections created false groups. An item about Belial and archangels landed in "Future & Innovation" because it shared the word "God" with a sci-fi cluster.
- Categories fragmented at scale. More content meant more subcategories, more L3 categories, more reorganization. The taxonomy was divergent — it got messier as it grew.
- The AI produced "a bit of a mixed bag." Clusters were a "confused mess of ideas" that didn't reflect how the user actually related to their content.
- Atmosphere terms ("God," "science," "art," "nature") leaked across every cluster, creating thin connections everywhere and meaningful connections nowhere.

Multiple sessions were spent trying to fix this: atmosphere detection, frequency thresholds, specificity matching, client-side filtering. Each fix improved the edges but the core problem remained. The classification primitives were wrong.

---

## The Moment

April 2, 2026. The user had been staring at the Atlas view — clusters of organized links in the editorial flow. Then:

> "ok i just maybe had an insight about our categorization methods and I want to run it by you."
>
> "these giant groups of organized links aren't categories, they're personas. aspects of self with persistent AI engines. 💀🪦😭 the implications… the ui issues this solves… aghhhhh!!"
>
> "it's not religion science art health, it's mystic nerd artist jock"
>
> "it's a pokemon card for every user that shows their different sides, while also acting as a content filter, while also a more natural way for the AI to approach the pool. adopting a persona is a way better approach to prompt engineering than asking for assigned labels"

---

## The Technique

**Traditional classification:** Decompose the data into topics.
**Parts classification:** Decompose the observer into parts.

Instead of asking "what is this content about?", ask "which aspect of me reached for this?"

A fixed set of archetypal parts — Mystic, Nerd, Artist, Philosopher, Maker, Explorer, Poet, Gamer, Doctor, Analyst, Chef, Historian — are given to the AI as scoring lenses. For each item, each part scores its resonance (0.0–1.0). The AI is told to score based on the content's *tone and context*, not keyword matching: "A neuroscience paper about consciousness scores nerd, not mystic. A meditation guide about consciousness scores mystic, not nerd. The same word means different things to different inner selves."

Items are not assigned to a single category. They're claimed by the parts that resonate with them. A video about the philosophy of cooking scores both philosopher and chef, and the overlap is the signal.

### Why it works

1. **Convergent, not divergent.** More content makes persona profiles richer, never creates more personas. 12 parts cover the space regardless of library size. No subcategory drift, no taxonomy fragmentation.

2. **Implicit judgment criteria.** "Classify this as religion or science" forces brittle labels. "Evaluate this from the perspective of the inner Mystic" gives the AI a complete evaluative framework — what to value, what tone to recognize, what constitutes resonance. The AI is better at *being* something than *analyzing* something.

3. **Multi-dimensional by default.** Every item has a persona vector. Cross-persona overlaps are the most interesting items, not edge cases. The system encourages multiple claims rather than forcing single-label assignment.

4. **Plays to LLM strengths.** LLMs are trained on human writing, which is full of perspective, voice, and point of view. Asking an LLM to adopt a persona and evaluate content through that lens aligns with what LLMs are actually good at. Asking them to produce objective topic labels works against their nature.

5. **Emotionally resonant.** "My inner nerd scored 94" means something. "Science/Technology: 0.94" doesn't.

---

## The Results (After)

The first classification run with persona scoring was done on April 2, 2026. GPT-4o, ~1,366 items, batches of 10. The original prompt is preserved in `docs/original-prompt.md`.

**Immediate observations:**

- Gordon Ramsay video → `chef: 0.8` (perfect)
- Donald Hoffman's "Death of SpaceTime" → `nerd: 0.7, philosopher: 0.6` (consciousness research correctly claimed by both)
- The AI autonomously suggested "historian" as an emergent persona — 3 items triggered it without it being in the fixed list. It was immediately added as the 12th part.

**User reaction after seeing results:**

> "the classification is done, the results are freaking me out"

> "this persona approach just one-shot our approach to classification to the point where its clear we've hit on something very important about the nature of data and AIs"

> "This feels a bit like pagerank for AI, both in terms of value and utility, like this is a New Way to find natural connections in massive amounts of data."

**What we lost:** Cluster quality degraded because the extract prompt got longer with persona instructions, diluting idea extraction. This turned out not to matter — personas were carrying most of the classification weight, making the expensive L2/L3 taxonomy phases potentially unnecessary.

**What we gained:** A stable, emotionally resonant, multi-dimensional classification that scaled without fragmenting, produced genuinely useful groupings, and unlocked an entire interaction model (Gallery Walk, Wish List, Chorus, Hofstadter) that topic labels could never support.

---

## What We Don't Have (Analytics Gap)

We didn't have analytics in place to capture rigorous before/after comparisons. What we know:

- **Before:** Multiple sessions spent fighting atmosphere terms, thin keyword connections, and "goofy" clusters. The user described results as "a mixed bag," "confused mess," clusters with "no real character."
- **After:** First-run persona results were immediately recognizable as correct. The user's reaction was visceral ("freaking me out"). No further classification tuning was needed for the core system.
- **We don't have:** Side-by-side precision/recall numbers, user satisfaction scores, or A/B test data. The evidence is qualitative but overwhelming — weeks of category debugging replaced by a single-shot success.

If we rebuild analytics, the metrics to capture would be:
- Per-item confidence: how many parts claim each item at >0.3?
- Overlap coherence: when two parts claim the same item, does the pairing make sense?
- Coverage: what percentage of items are claimed by at least one part?
- Stability: does reclassification produce the same persona vectors?

---

## Evolution After the Discovery

### Naming (April 2, 2026)

The personas were renamed "Parts" after extensive exploration of alternatives (Voices, Daemons, Facets, Chorus, Prism, Citizens, Aspects, Family, Kin). "Parts" won because it does four things at once:

1. **IFS** (Internal Family Systems) — "these are my parts"
2. **Theatre** — "she was cast in the part of the Mystic"
3. **Mechanical** — "the parts of a machine"
4. **Identity** — "a part of me loves this"

The technique was named: **Parts classification.** "Decompose the observer into parts" rather than "decompose the data into topics."

### Gallery Walk (April 2, 2026)

Each Part browses the library in a two-phase process:
1. **Observe:** Silent note-taking across the collection in batches of 50. The Part is told this library is "who you hope to become."
2. **Reflect:** After seeing everything, the Part generates structured conversation points — insights, questions, threads, observations, provocations, and gaps.

Key prompt principle discovered: **first person, always.** "Your library," "what you reach for," "who you hope to become." The disembodied observer frame ("this person's library") produced noticeably worse results. The AI outputs better when addressed as a person than when instructed to analyze.

### Wish List (April 2, 2026)

Each Part generates a list of content it wants to encounter next — specific, findable recommendations with real search links.

### Chorus (April 2, 2026)

For any given item, all Parts react simultaneously. Like eavesdropping on what the crowd thinks. Engaged Parts give genuine reactions; disinterested ones respond with "..."

### The Nun (April 2, 2026)

An inverted Part: scores how *offensive* content is, not how resonant. High score = concern, not affinity. An internal tool for content filtering: "delete nun inbox" removes flagged content.

### The Hofstadter (April 2, 2026)

A meta-observer Part that runs after all other Parts have scored. Receives compressed summaries of what every Part found and surfaces:
- **Analogies** — structural isomorphisms between items from different domains
- **Gaps** — knowledge in one Part that implies missing knowledge in another
- **Strange Loops** — points of self-awareness in the collection

### Vision Reorientation (April 2, 2026)

Claude Vision was moved from first phase to last phase of classification, so it can match images against the freshly-extracted entity network (People, Ideas, Eras) rather than producing generic aesthetic keywords.

---

## The Core Insight, Compressed

The AI is better at *being* something than *analyzing* something.

When you ask an LLM to "classify this content," it produces labels. When you ask it to "be the Mystic and tell me if this speaks to you," it produces judgment. The judgment is more accurate, more stable, and more useful than the labels.

This appears to be universal. Wherever you have a classification problem and an LLM:

> **Old way:** Look at the data, assign it a label.
> **New way:** Look at the observer, assign it a part.

> **Old way:** Decompose the data into topics.
> **New way:** Decompose the observer into parts.

The parts don't come from the data. They come from the observer. And because certain observer-shapes are universal (everyone has an inner nerd, an inner artist, an inner philosopher), the taxonomy is both personal and sharable.

---

## Comparison to Karpathy's Approach

On the same day as the persona discovery, Andrej Karpathy tweeted about LLM knowledge bases — ingesting documents into a `raw/` directory, having an LLM "compile" a wiki organized by concepts, writing articles, linking them. "Categorizes data into concepts, writes articles for them, and links them all."

Same problem space. Conventional solution. Topic-based organization that will fragment as scale increases. No persona-based classification. No multi-dimensional scoring. No resonance lens. The exact scaling wall that Parts classification avoids.

---

## Current Parts List (14)

| Part | Icon | What it sees |
|------|------|-------------|
| Mystic | 🔮 | Spirituality, consciousness, the sacred, the numinous |
| Nerd | 🧪 | Systems, mechanisms, how things work |
| Artist | 🎨 | Beauty, form, composition, feeling |
| Philosopher | 📜 | Ethics, meaning, big questions |
| Maker | 🔧 | Building, DIY, instructions, how-to |
| Explorer | 🧭 | The unfamiliar, travel, discovery |
| Poet | ✒️ | Language, narrative, story, film |
| Gamer | 🎮 | Play, competition, strategy, rules |
| Doctor | 🩺 | Health, body, mind, wellness |
| Analyst | 📊 | Numbers, trends, markets, prediction |
| Chef | 🍳 | Food, cooking, taste, craft |
| Historian | 📜 | How we got here, eras, archives |
| Nun | ✝️ | Content filter — offense, vulgarity (inverse scoring) |
| Hofstadter | 🌀 | Meta-observer — analogies, gaps, strange loops (runs last) |

---

## Files

- `docs/original-prompt.md` — The exact prompt from the first persona classification run. DO NOT MODIFY.
- `docs/prompts.md` — All current human-language prompts (Parts voices, classification, Vision, contemplation).
- `src/app/api/patterns/route.ts` — Classification API with Parts scoring.
- `src/app/api/gallery/route.ts` — Gallery Walk (observe/reflect).
- `src/app/api/hofstadter/route.ts` — Hofstadter meta-observer.
- `src/app/api/persona-wishlist/route.ts` — Wish List generation.
- `src/app/api/persona-chorus/route.ts` — Chorus reactions.

---

*Discovered April 2, 2026, during the development of WVRLD.*
*"These giant groups of organized links aren't categories, they're personas."*
