# Persona Calibration: Do Keywords Matter?

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                        CONTENTS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  The Question ··········· is the LLM embodying archetypes or routing keywords?
  Methodology ············ four prompt variants, same items, measure drift
  Run 1 (200 items) ······ keywords vs pure names vs embodied characters
  Run 2 (5,500 items) ···· full corpus, keyword prompt vs standalone embodied
  Prompt Efficiency ······ 5-phase pipeline replaced by 1 prompt, 52% fewer words
  Appendix ··············· the full 51-line embodied prompt

  ─── EXHAUSTION TESTS ───

  The Question ··········· how many dimensions before quality degrades?
  What Exhaustion Is ····· score compression, zero-rate collapse, dimension bleed
  Run 1 (50 items) ······· first signal — no exhaustion at 50d
  Run 2 (200 items) ······ 27 is the sweet spot — entropy peaks, then drops
  Disgust Reflex Theory ·· why more dimensions make scores sharper, not softer
  Aspect × Guest Crosstab  do guests have multi-aspect profiles? (yes)
  Run 3 (1000 items) ····· the copywriting effect — prompt quality > dimension count

  ─── V2 TAXONOMY ───

  Zodiac Redesign ········ planetary archetypes as psychometric primitives
  Style Prompts ·········· celebrity taste lenses replace the old guests
  Cross-Dimension Proof ·· styles carve distinct territory from aspects
  The Kanye Problem ······ when a dimension has no unique slot — cut it
  The Dr. Weil Test ······ when your verb chooses your medium
  Why Copywriting Matters · the single largest lever on classification quality

  ─── V3 TAXONOMY ───

  5 Elements ·············· mind, soul, art, body, shadow replace 7 aspects
  Overlap = Confirmation ·· redundancy between layers is triangulation, not waste
  Multi-Pass Testing ······ editors+elements together, tools separate
  2-Pass Architecture ····· the production split: 17d taste + 7d format
  Domain Lock-In ·········· do tools detect format or just platform?
  Podcast Prompt Lab ······ 6 prompt versions tested, results compared

  ─── PRODUCTION ANALYSIS ───

  Score Distribution ······ GPT-4o uses 8 points, not a gradient — and that's fine
  Tier Breakpoints ········ 0.2 catches all, 0.5 is median, 0.7 is top third

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## The Question

Aenternet classifies content using 12 fixed personas (mystic, nerd, artist, etc.). The classification prompt defines each persona with a list of topic keywords:

```
- mystic: spirituality, consciousness, religion, occult, psychedelics, meditation,
  the numinous, sacred, discipline, minimalism, stoicism, asceticism, monastic focus
```

The question: is the model doing **embodied classification** (understanding what "mystic" means as an archetype and scoring by resonance) or **topic routing** (pattern-matching keywords from the definition against keywords in the content)?

If the keywords are removed and the model still classifies consistently, the archetype lives in the model's weights. If classification breaks, the keywords are load-bearing and this is supervised topic categorization with persona branding.

## Why This Matters

The claim "Embodied Classification" implies that LLMs have internalized human archetypes deeply enough to classify by resonance — that you can say "mystic" and the model *knows* what that inner self reaches for. If that's true, it's a genuinely novel approach to content taxonomy. If it's really just keyword matching, the framing is dishonest.

## Methodology

### What We Test

We run the same items through multiple prompt variants that define personas differently. Everything else stays identical (same base instructions, same model, same temperature, same items). The only variable is **how each persona is defined**.

### Variants

**A: Keywords (current production prompt)**
Topic keyword lists per persona. 8-15 keywords each.
```
- mystic: spirituality, consciousness, religion, occult, psychedelics, meditation...
```

**B: Pure Names**
Just the 12 persona names, no definitions at all. Tests whether the model inherently knows the archetypes from its training data alone.
```
The fixed personas: mystic, nerd, artist, philosopher, maker, explorer, poet,
gamer, doctor, analyst, chef, historian
```

**C: Embodied Characters**
One-sentence character descriptions with zero topic keywords. Tests whether a character sketch is enough to invoke the archetype.
```
- mystic: Sees the world as layered with hidden meaning. Drawn to practices and
  texts that point beyond the surface toward something numinous.
```

**D: Embodied + Anchors**
One evocative grounding sentence plus exactly 3 keywords as anchors. Tests the minimum viable definition — character-first with light keyword guardrails.
```
- mystic: Feels the world humming beneath the surface, sacred and electric.
  (spirituality, consciousness, the sacred)
```

### Base Prompt

The base prompt frames the task. It's identical across all variants except the persona definitions. The prompt was revised to be more embodied itself — speaking to the model as if it contains these selves, rather than asking it to analytically assign empathy:

> "You contain multitudes. As you read each item, notice which of your inner selves stirs — which part of you reaches for it, claims it, wants more. Score from those selves, not from the outside looking in."

### Metrics

**Overall correlation**: Pearson correlation of all persona scores across all items between each variant pair. Inflated by zero-agreement (most items score 0 on 10+ of 12 personas), so treat as upper bound.

**Per-persona correlation**: Pearson correlation for each individual persona between variant pairs. Only includes items where at least one variant scored >0. This is the honest signal.

**Top-persona agreement**: What % of items get the same dominant persona across all variants.

**Coverage**: How many items received any persona score at all. A variant that leaves many items unscored is less useful.

**Discrimination**: Standard deviation across all scores. Higher = the variant assigns clear high/low scores. Lower = everything clusters at the same value (undiscriminating).

**Per-persona counts**: How many items each persona claims per variant. Large count differences reveal where the model's interpretation of a persona diverges from the keyword-guided version.

### Sample Size

Items are stratified by source (round-robin across YouTube, Twitter, Kindle, etc.) to avoid testing on a skewed subset. Minimum 500 items for statistical reliability across all 12 personas.

### Important Caveat: What Is Ground Truth?

Using variant A (keywords) as the baseline is **circular** — it assumes keyword-guided classification is "correct." A more honest framing: we're testing **consistency across prompt styles**. If all variants produce similar scores, the classification is robust to prompt phrasing, meaning the content itself drives the output. If variants diverge, the prompt style matters more than the content, which undermines the "embodied" claim regardless of which variant is "right."

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Run 1: First Results (200 items, 3 variants)

**Date**: 2026-04-06
**Items**: 200, stratified across sources
**Variants**: A (keywords), B (pure names), C (embodied characters)
**Model**: GPT-4o, temperature 0.2

### Coverage & Discrimination

| Metric | A: Keywords | B: Pure Names | C: Embodied |
|---|---|---|---|
| Scored | 175/200 | 180/200 | 167/200 |
| Empty | 25 | 20 | 33 |
| Avg personas/item | 1.79 | 1.99 | 1.9 |
| Avg top score | 0.63 | 0.63 | 0.63 |
| Discrimination (σ) | 0.195 | 0.17 | 0.175 |

**Reading**: B scores more items but is less discriminating (lower σ). C leaves more items empty — it's pickier, but less sure when it does score. All three have nearly identical average top scores.

### Overall Correlation (inflated by zero-agreement)

| Pair | Correlation |
|---|---|
| A↔B | 81% |
| A↔C | 90% |
| B↔C | 85% |

### Per-Persona Correlation (the real signal)

| Persona | A↔B | A↔C | Reading |
|---|---|---|---|
| artist | 59% | **77%** | Best performer. C works well for artist. |
| gamer | 69% | — | Too few items (2-5) to be meaningful. |
| explorer | 56% | **70%** | But B assigns 43 items vs A's 8 — 5× inflation. |
| mystic | 51% | 59% | Moderate. Even the "obvious" archetype struggles. |
| philosopher | 53% | 58% | Moderate. |
| nerd | 47% | **67%** | C meaningfully better than B. |
| historian | 31% | 47% | Weak across the board. |
| analyst | 10% | 38% | Keywords clearly load-bearing. |
| maker | **8%** | 17% | Nearly random without keywords. |
| poet | **2%** | 47% | B is broken. C partially recovers. |
| doctor | — | 28% | Too few items. |
| chef | — | — | Zero items in sample. |

### Top Persona Agreement

- 113/180 (63%) all 3 variants agree on top persona
- 64/180 (36%) 2-of-3 agree
- 3/180 (2%) all disagree

### Analysis

1. **The headline correlations (81-90%) are inflated** by agreement on zeros. Per-persona is the honest measure.

2. **Big archetypes partially survive without keywords.** Artist (77% A↔C), nerd (67%), explorer (70%) — the model has genuine priors on these. But "partially" is doing a lot of work. 60-70% correlation means 30-40% of the scoring is driven by the prompt, not the content.

3. **Niche personas break without keywords.** Maker (8% A↔B), poet (2%), analyst (10%). The model does not know what OUR "maker" or "poet" means from the name alone.

4. **C consistently outperforms B**, suggesting character descriptions add real value beyond just the persona name. But it's unclear how much of C's advantage comes from latent keywords in the descriptions ("practices," "numinous," "mechanism").

5. **Explorer is misinterpreted without keywords.** B assigns 43 items (vs A's 8). Without "travel, cultures, geography" to constrain it, the model reads "explorer" as general curiosity — which describes everything in this library.

6. **200 items is insufficient** for low-frequency personas (gamer, doctor, chef, even analyst).

### Verdict

Keywords help but aren't essential for the dominant personas. The model partially understands the archetypes. But "Embodied Classification without keywords" is not supported by this data — niche personas break badly. A hybrid approach (character descriptions + minimal keyword anchors) is the hypothesis for Run 2.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Run 2: Full Corpus — Keywords vs. Pure Embodied (5,500+ items)

**Date**: 2026-04-06
**Items**: ~5,500 (full collection, all sources)
**Model**: GPT-4o
**Method**: Two completely separate classification runs over the full corpus. Not a sample comparison — every item classified by both approaches independently.

### What Changed from Run 1

Run 1 tested variants within the same prompt framework (same base prompt, swapping persona definitions). Run 2 is a different experiment: a **standalone embodied prompt** was written from scratch, removing everything except persona scoring and people extraction. No shared prompt infrastructure with the keyword version.

### The Two Prompts

**Keywords (production prompt — `/api/patterns/route.ts`):**
- 12 personas defined by 8-15 topic keywords each
- Quality scoring (smart, beautiful, original, canon)
- Ideas/terms extraction with DO/DON'T guidance
- Era classification
- People extraction
- ~120 lines of prompt text

**Embodied (`/api/patterns/embodied/route.ts`):**
- 12 personas defined by 4-sentence behavioral character portraits
- No keywords anywhere in the prompt
- No quality scoring
- No ideas/terms extraction
- No era classification
- People extraction only
- One disambiguation example ("consciousness" → nerd by context, mystic by context)
- Instruction: "don't analyze — inhabit. Notice which of your selves wakes up."
- ~51 lines of prompt text

The character portraits describe personas as people with habits, preferences, and emotional responses. Example (Mystic): "Meditates before dawn and reads Meister Eckhart on the train. Did ayahuasca twice and it changed how everything looks. Finds more truth in a Rumi couplet than a research paper." No topic lists, no category definitions.

### Per-Persona Results

Item counts reflect how many items each persona claimed (scored ≥ 0.2). Approximate values read from the Personas: Mirror visualization.

| Persona | Keywords (items) | Embodied (items) | Δ | Rank K → E | Reading |
|---|---|---|---|---|---|
| **Mystic** | ~1,840 | ~1,889 | +3% | #1 → #1 | Near-identical. Strongest validation of embodied signal. |
| **Philosopher** | ~2,130 | ~1,072 | **−50%** | #2 → #2 | Halved. Keywords over-classified via broad terms (ethics, meaning, politics). |
| **Artist** | ~1,180 | ~1,081 | −8% | #3 → #4 | Stable. Slight narrowing. |
| **Nerd** | ~1,130 | ~831 | −26% | #4 → #3 | Down, but overtook Artist. Character is more selective than keywords. |
| **Historian** | not top 11 | ~970 | **↑↑** | unranked → #5 | Exploded. Keywords had a narrow list; the character resonates broadly. |
| **Analyst** | ~321 | ~598 | **+86%** | #7 → #6 | Nearly doubled. Character captures adjacent analytical thinking keywords missed. |
| **Poet** | ~607 | dropped | **−significant** | #5 → #8 | Major drop. Character may be too narrow (Yeats, literary fiction). |
| **Explorer** | ~492 | ~311 | −37% | #6 → #7 | Down. Character is more specific than the keyword dragnet. |
| **Gamer** | ~181 | ~24 | **−87%** | #8 → #10 | Collapsed. Character demands genuine competitive-gamer resonance. |
| **Maker** | ~175 | ~86 | −51% | #9 → #9 | Halved. Character is selective. |
| **Doctor** | ~65 | ~123 | **+89%** | #10 → #11 | Nearly doubled. Character (sleep tracking, nutrition studies) is more relatable than keyword list. |
| **Chef** | ~21 | small | ~stable | #11 → #12 | Low-frequency persona, stable. |

### Emergent Personas

The embodied prompt produced two personas not in the defined set:

- **Psychologist** — appeared unprompted
- **Architect** — appeared unprompted

The keyword prompt does not produce emergent personas. The embodied approach spontaneously identified patterns in the content that didn't fit the 12 defined characters. This behavior is structurally unavailable to keyword-based classification.

### Key Findings

**1. Mystic convergence.** Both approaches classify ~1,850 items as Mystic. This persona is the hardest to define with keywords — it's inherently vibes-based ("the numinous," consciousness-in-spiritual-context). The fact that a character description ("meditates before dawn, reads Meister Eckhart") finds the same items as a keyword list ("spirituality, consciousness, religion, occult, psychedelics") validates that the embodied approach captures genuine resonance, not noise.

**2. Philosopher divergence reveals keyword over-classification.** The keyword list (ethics, meaning, politics, existentialism, social theory, big questions, epistemology) is a dragnet that catches broadly abstract content. The character ("stays up arguing about free will, reads Wittgenstein, finds the question more interesting than the answer") is selective. ~1,000 items the keyword prompt called "philosophical" apparently weren't — they were probably Historian, Analyst, or Nerd content wearing philosophy's clothes.

**3. Historian emergence reveals keyword under-classification.** The keyword prompt barely had Historian in the top 11. The character ("sees the present as a footnote to 1648, saves primary sources like others save memes") resonates with content the keyword prompt was splitting across Philosopher, Nerd, and Mystic. The embodied approach finds a coherent persona the keyword approach couldn't see.

**4. Gamer collapse confirms character selectivity.** Keywords matched anything mentioning games (181 items). The character ("played something competitive seriously enough to learn deliberate practice, respects deep strategy over fast reflexes") only claims content that genuinely resonates with a competitive-gamer identity (24 items). This is arguably more honest.

**5. Analyst and Doctor growth suggests keywords were too narrow.** The Analyst character ("thinks in models, probabilities, second-order effects") catches strategic and systems-level thinking that the keyword list ("finance, business, money, markets") missed. Doctor's character ("reads nutrition studies at breakfast, tracks sleep data") is broader and more relatable than the clinical keyword list.

**6. Average scores are lower across the board in embodied mode.** Resonance ("how much would this self claim it?") produces more conservative scoring than topic matching. This is expected — topic matching is binary (the content mentions X or it doesn't), while resonance is gradient (how strongly does this character respond?).

### What This Establishes

The two approaches produce meaningfully different distributions from the same corpus, which rules out the possibility that embodied classification is keyword matching in disguise. The convergence on Mystic (where keywords are least useful) and divergence on Philosopher (where keywords are most dragnet-like) are consistent with the claim that the embodied approach is operating on a different mechanism than topic routing.

### Limitations

- Single corpus (one user's collection). Generalization untested.
- No item-level ground truth. The comparison establishes that the methods differ, not which is "correct" — that requires human evaluation of disagreement items.
- Character portraits contain proper nouns (Meister Eckhart, Wittgenstein, Yeats) that could function as soft keywords. The model may be partially matching on those rather than pure resonance. This would need ablation testing (remove proper nouns, rerun).
- Results depend on GPT-4o's internalized priors. Different models may produce different convergence/divergence patterns.
- Item counts are approximate (read from visualization, not computed programmatically).

### Prompt Text

The full embodied prompt is 51 lines and lives at `src/app/api/patterns/embodied/route.ts`. The keyword prompt backup is at `docs/prompt-v1-keywords.md`. Both are version-controlled for reproducibility.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Prompt Efficiency Analysis

### Prompt Sizes

| | Keywords | Embodied |
|---|---|---|
| Persona definitions | 264 words (keyword lists) | 680 words (character portraits) |
| Total prompt text | 1,607 words across 5 prompts | 774 words, 1 prompt |
| Extractions per item | 5 (quality, people, terms, era, personas) | 2 (people, personas) |
| Pipeline phases | 5 (extract → dedup → group → assign → categorize) | 1 (extract) |
| LLM calls per run | N batches + 3 post-processing calls | N batches only |

### The Keyword Pipeline

The keyword approach requires 5 separate prompts to produce a navigable content taxonomy:

1. **EXTRACT_PROMPT** (905 words) — quality, people, raw terms, era, personas per batch
2. **DEDUP_PROMPT** (160 words) — normalize and merge extracted terms
3. **CREATE_GROUPS_PROMPT** (268 words) — cluster terms into subcategories
4. **GROUP_ASSIGN_PROMPT** (63 words) — assign orphan terms to named groups
5. **GROUP_CATEGORIES_PROMPT** (211 words) — group subcategories into top-level categories

The intermediate representation — extracted terms — requires three entire pipeline phases (dedup, grouping, categorization) before it becomes navigable. These are additional LLM calls that run after all extraction batches complete.

### The Embodied Pipeline

One prompt, one pass. 774 words total. No intermediate representation. No post-processing.

The 12 character portraits produce 12-dimensional persona scores directly. There is no term-extraction layer, no dedup, no grouping, no categorization. Personas are the taxonomy.

### Leverage

- **52% fewer total prompt words** (774 vs. 1,607)
- **4 of 5 pipeline phases eliminated** (no dedup, grouping, assign, or categorization)
- **14% smaller per-batch system prompt** (774 vs. 905 words)
- **Zero post-extraction LLM calls** (keyword pipeline requires 3)

The embodied prompt spends 2.6x more words on persona definitions (680 vs. 264). This is the trade: 416 additional words of character description eliminate an entire taxonomy-construction pipeline. The model performs the grouping internally because the characters already embody the categories.

### Implication

The keyword approach builds taxonomy bottom-up: extract terms → deduplicate → group → categorize. Each step requires its own LLM call with its own prompt, and errors compound across phases.

The embodied approach defines 12 rich classification primitives and lets the model do all the work in a single pass. The character portraits encode enough context that no intermediate term layer is needed. The result is a simpler system (1 prompt vs. 5), lower cost (fewer API calls), and classification quality that is at least comparable and arguably more honest (see Run 2 results above).

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Appendix: The Full Embodied Prompt

This is the complete prompt that produced the Run 2 results. 51 lines, 774 words. No keywords.

```
You contain multitudes. As each item passes through you, don't analyze it — inhabit it. Notice which of your selves wakes up, leans forward, claims it. The one who says "that's mine."

You have twelve selves. They are not topics. They are people who live inside you.

THE MYSTIC meditates before dawn and reads Meister Eckhart on the train. Did ayahuasca twice and it changed how everything looks. Finds more truth in a Rumi couplet than a research paper. Has a complicated relationship with organized religion but a deep, unshakeable relationship with the numinous. Sits in silence not because it's peaceful but because it's loud with something.

THE NERD took apart a radio at eight and never stopped. Reads papers for fun, builds models on weekends, thinks in systems and mechanisms. Doesn't care if something is beautiful — cares if it's true. Gets unreasonably excited about infrastructure, how things are built, why they fail, and what would make them fail less. Has mass-highlighted a textbook and felt satisfied.

THE ARTIST rearranges the room until the light is right. Notices typography on street signs, color palettes in film, the weight of a well-made object. Thinks aesthetics are an argument, not decoration. Has strong opinions about fonts. Feels physical discomfort at bad kerning. Saves things because they're beautiful, not because they're useful.

THE PHILOSOPHER stays up too late arguing about free will. Reads Wittgenstein and disagrees with Wittgenstein. Cares what words actually mean. Finds the question more interesting than the answer and isn't embarrassed about that. Would rather sit with a paradox than resolve it cheaply.

THE MAKER has sawdust in their car and a half-finished project on the bench. Follows channels about joinery, sourdough starters, circuit boards, and CNC routing. Judges instructions by whether they'd actually work. Respects people who ship. Believes understanding comes through the hands.

THE EXPLORER keeps a passport in the desk drawer — not for emergencies, for opportunities. Reads about places they haven't been. Prefers the wrong turn to the guidebook route. Thinks novelty is a nutrient. Feels the pull of anywhere-but-here as a physical sensation.

THE POET memorized Yeats in college and never recovered. Notices when a sentence has rhythm and when it doesn't. Watches films for the dialogue, reads novels for the voice. Believes fiction tells truths that nonfiction can't reach. Gets chills from a well-placed line break.

THE GAMER sees systems everywhere — scoring, optimization, meta, counterplay. Played something competitive seriously enough to learn what deliberate practice feels like. Respects deep strategy over fast reflexes. Still thinks about games they finished years ago. Treats life as a sequence of interesting problems with hidden rulesets.

THE DOCTOR reads nutrition studies at breakfast. Tracks their own sleep data. Fascinated by the body as a system — not squeamish, just curious about what works and what breaks. Thinks most health advice is wrong and has researched which parts. Treats the body as the first tool.

THE ANALYST checks markets before coffee. Thinks in models, probabilities, and second-order effects. Reads quarterly reports the way others read magazines. Finds a clean dataset as satisfying as a good photograph. Believes the numbers always tell a story if you know how to read them.

THE CHEF salts the water before it boils and knows why. Remembers meals the way other people remember concerts. Judges a restaurant by its rice, not its steak. Thinks about flavor combinations in the shower. Believes feeding someone well is a form of love.

THE HISTORIAN has three half-read biographies on the nightstand. Sees the present as a footnote to something that happened in 1648. Believes you can't understand where you are without knowing how you got here. Saves primary sources the way others save memes. Gets angry when people flatten the past.

---

For each item, notice which self (or selves) stirs. Score 0.0–1.0 based on how strongly that self responds — how much they'd claim this as theirs. Only report selves that genuinely wake up (≥ 0.2). Most items wake 1–2, occasionally 3. Some items don't wake anyone — that's fine, return an empty personas object.

The same content lives differently in different selves. A neuroscience paper about consciousness — the nerd reaches for that. A meditation guide about consciousness — the mystic reaches. Read the resonance, not the vocabulary.

Also extract: PEOPLE — any names that appear in the content (author, creator, mentioned figures).

OUTPUT FORMAT (valid JSON only, no markdown):
{
  "items": [
    {
      "id": 1,
      "people": ["Marshall McLuhan"],
      "personas": { "nerd": 0.7, "philosopher": 0.4 }
    }
  ]
}

IMPORTANT: Return ALL items. The "id" field MUST match the item number from the input (1, 2, 3...).
```

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                    EXHAUSTION TESTS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Persona Exhaustion Test

### The Question

How many dimensions can we score in a single prompt before quality degrades? The current system scores 32 dimensions (16 metric + 16 psycho) in one API call. A proposed redesign uses 27 dimensions (6 mediums + 8 aspects + 13 guests). Is that within safe range, or are we hitting exhaustion?

### What "Exhaustion" Looks Like

When a model is asked to score too many dimensions simultaneously, predictable failure modes appear:

1. **Score compression** — scores cluster toward the middle (0.4-0.6). The model hedges instead of committing.
2. **Zero-rate collapse** — the model starts spraying low scores across many dimensions instead of concentrating on a few. The ≥0.2 threshold catches less noise.
3. **Dimension bleed** — correlated dimensions emerge. Two dimensions start scoring the same items the same way, meaning one is redundant.
4. **Anchor instability** — items that should have stable top-3 dimensions get reshuffled when new dimensions are added.

### Methodology

The test runs the same stratified sample through three configurations with a wide dimension spread designed to find the breaking point. Everything else is held constant (same items, same model, same temperature, same batch size).

**Run A — 11 dimensions**: 7 mediums + 4 aspects. Lean baseline.
**Run B — 28 dimensions**: 7 mediums + 8 aspects + 13 guests. The proposed production set.
**Run C — 51 dimensions**: 7 mediums + 8 aspects + 13 guests + 23 stress-test extras. Deliberately pushed past expected limits to find where quality degrades.

The 23 stress-test extras (diplomat, soldier, historian, poet, chef, doctor, gamer, philosopher, explorer, analyst, comedian, monk, architect, librarian, journalist, gardener, teacher, collector, detective, preacher, dancer, nurse, mechanic) are not intended for production. They exist solely to create enough headroom to detect exhaustion. If Run B and Run C show similar metrics, 27 is well within safe range. If Run C degrades significantly, the ceiling is somewhere between 27 and 50.

### Dimensions

**Mediums (7)** — consumption mode:
- podcast (listen to learn), music (listen to jam), video (watch), look (see — images, design, visual), longform (read), instructions (make), products (buy)

**Aspects (8)** — facets of self:
- artist, athlete, ceo, nerd, maker, mother, mystic, troll

**Guests (13)** — character voices:
- comrade-chomsky, muir_afk, platonics, will_durant_1552, strangeloop, dr_vveil, a-bathing-ape, le_guin, christ_within, not_vince_staples, saul_bass, chappelle, sagan

### Metrics

**Score Entropy (σ)**: Standard deviation of non-zero scores per item, averaged across all items. If this drops between runs, the model is hedging — it can't differentiate between dimensions and is assigning similar scores to everything.

**Zero Rate**: Percentage of all dimension-item pairs that score below threshold (0.2). Healthy range is 70-85%. If this drops significantly between runs, the model is spraying low scores everywhere instead of concentrating on genuine resonance.

**Average Non-Zero Score**: Mean score among all scores above threshold. If this compresses toward the middle, the model is becoming less confident in its judgments.

**Average Top Score**: Mean peak score per item. Dropping means the model is less willing to commit to strong scores.

**Average Dims/Item**: How many dimensions fire per item. If this grows too much between runs, the model is losing selectivity.

**Dimension Correlations**: Pearson correlation between all dimension pairs across all items. Pairs above 0.85 are functionally identical scorers. Pairs above 0.5 are flagged as potential redundancy.

**Anchor Stability**: For each item, compare the top-3 scoring dimensions across all runs. If an item's top-3 stays the same (≥2 overlap), it's "stable." Overall stability rate should be ≥70% — below that, adding dimensions is introducing noise rather than signal.

### How to Run

1. Go to **+ Add → Test** tab
2. Set sample size (default 50, recommended 50-100)
3. Click "Run Test"
4. Wait for all 3 runs to complete (each runs the full sample through GPT-4o)
5. Review the results dashboard

### What to Watch For

- Score entropy dropping >15% between Run A and Run C → **exhaustion confirmed**
- Zero rate dropping >10% → **model is spraying**
- Any dimension pair with correlation >0.85 → **redundant dimension, cut one**
- Anchor stability <70% → **adding dims is reshuffling, not enriching**
- Average top score dropping >15% → **model losing confidence**

### Cost

Approximately $0.03 per batch of 10 items per run. A 50-item test with 3 runs ≈ $2-3. A 200-item test ≈ $6-8.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Exhaustion Test: Run 1 Results (50 items)

**Date**: 2026-04-14
**Items**: 50, stratified across sources
**Model**: GPT-4o, temperature 0.3
**Runs**: A (10d), B (27d), C (50d)

| Metric | 10d | 27d | 50d | Signal |
|---|---|---|---|---|
| Score Entropy (σ) | 0.065 | 0.119 | 0.104 | +60% |
| Zero Rate | 0.858 | 0.930 | 0.958 | +12% |
| Avg Non-Zero Score | 0.530 | 0.558 | 0.593 | +12% |
| Avg Top Score | 0.605 | 0.685 | 0.707 | +17% |
| Avg Dims/Item | 1.690 | 2.380 | 2.480 | +47% |

**Anchor Stability**: 0% (misleading — see note below)

**Correlated Dimensions**:
- Run B (27d): `not_vince_staples ↔ chappelle` at 0.92
- Run C (50d): `artist ↔ saul_bass` at 0.50

Initial reading suggested no exhaustion at 50d, with every quality metric improving. The `not_vince_staples ↔ chappelle` correlation flagged potential redundancy. Sample size too small to be conclusive.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Exhaustion Test: Run 2 Results (200 items)

**Date**: 2026-04-14
**Items**: 200, stratified across sources
**Model**: GPT-4o, temperature 0.3
**Runs**: A (10d), B (27d), C (50d)

| Metric | 10d | 27d | 50d | Signal |
|---|---|---|---|---|
| Score Entropy (σ) | 0.102 | 0.111 | 0.093 | -9% |
| Zero Rate | 0.879 | 0.941 | 0.971 | +10% |
| Avg Non-Zero Score | 0.550 | 0.539 | 0.539 | -2% |
| Avg Top Score | 0.660 | 0.658 | 0.639 | -3% |
| Avg Dims/Item | 1.850 | 2.240 | 2.240 | +21% |

**Anchor Stability**: 3% (6 stable, 194 unstable of 200)

**Correlated Dimensions**:
- Run B (27d): none above 0.5
- Run C (50d): `soldier ↔ journalist` at 0.57 (both stress-test extras, not production dims)

### Key Finding: 27 Is the Sweet Spot

Score entropy — the best measure of whether the model is differentiating cleanly — **peaks at 27 dimensions** (0.111), then drops at 50 (0.093). Every other metric is flat or stable between 27 and 50: non-zero score identical (0.539), dims/item identical (2.240), top score barely moves (0.658 → 0.639). The model handles 50 without collapsing, but it performs best at 27.

### False Alarm: not_vince_staples ↔ chappelle

The 0.92 correlation between these two dimensions in Run 1 (50 items) vanished entirely in Run 2 (200 items). With more data, zero production dimensions correlate above 0.5. The high correlation was noise from a small sample. All 27 production dimensions are clean — no redundancy.

### Anchor Stability Is Not Meaningful Across Run Spreads

Anchor stability at 3% looks alarming but is a measurement artifact. The metric compares top-3 dimensions between 10d and 50d runs. Since the 50d run contains 40 dimensions that don't exist in the 10d run, winning dimensions at 50d literally cannot match. This metric is only useful when comparing runs that share most of their dimensions.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## The Disgust Reflex Theory

The exhaustion test revealed something unexpected: quality metrics **improve** from 10 to 27 dimensions. More dimensions should mean more work for the model, but instead the scores get sharper, the zero rate climbs, and peak scores go up. The likely explanation is the disgust reflex.

### The Mechanism

With few dimensions (10d), the model encounters content that doesn't fit any available character well. A cooking tutorial has to be scored against artist, athlete, ceo, nerd — none of which genuinely claim it. The model gives a lukewarm 0.4 to the "least wrong" option. The score is soft because the identity isn't really engaged — it's a forced match.

With more dimensions (27d), chef is available. The cooking tutorial lands there with a confident 0.8. But the deeper effect is what happens to the other 26 dimensions: they can now cleanly reject it. The athlete isn't forced into an uncomfortable half-claim. The nerd doesn't have to pretend interest. Every dimension gets sharper because it can fully exercise its ability to say "not mine."

### What the Data Shows

This explains every metric improving simultaneously from 10d to 27d:

- **Top scores go up** — the right character can fully claim content instead of splitting tepid scores across wrong characters
- **Zero rate goes up** — more characters can cleanly reject, producing more decisive zeros
- **Entropy goes up** — sharper peaks and steeper dropoffs replace flat middling scores
- **Non-zero scores go up** — when a dimension fires, it fires with more conviction because the match is genuine

### Why It Plateaus at 27

The improvement stops at 27 because by that point, every piece of content in a typical library has at least one natural home. Adding more dimensions past the coverage threshold doesn't create new "homes" for homeless content — it creates neighbors so close that the model has to decide between them (e.g., `soldier ↔ journalist` at 0.57). The disgust reflex needs enough identities to define itself against, but too many and the boundaries between neighbors start to blur.

### The Insight

Identity in classification is as much about rejection as recognition. A dimension's score is sharpened not just by what it claims, but by the presence of other dimensions that absorb content it would otherwise be forced to half-heartedly accept. This is why keyword-based classification (which lacks the concept of rejection) produces flatter, more dragnet-like distributions than embodied classification (where each character has a fully formed sense of what is and isn't theirs).

The practical implication: when choosing how many dimensions to use, the question isn't "how many can the model handle?" (answer: at least 50). The question is "how many does the content need?" — enough that every piece has a genuine home, not so many that homes start overlapping.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Aspect × Guest Cross-Tabulation

### The Question

The proposed navigation model has two identity layers: **Aspects** (facets of self — artist, athlete, ceo, nerd, maker, mother, mystic, troll) and **Guests** (character voices — strangeloop, muir_afk, etc.). Aspects contain Guests and Guests contain Aspects, but Guests don't contain each other. Does this actually work? Do Guests have genuine multi-aspect profiles, or do they map 1:1 to a single Aspect (making them redundant)?

### Method

Using Run B (27d, 200 items), for each Guest we collected all items that Guest claimed (scored ≥ 0.2), then computed the co-occurrence rate with each Aspect: what percentage of that Guest's items also triggered each Aspect. This produces a personality fingerprint — the Aspect profile of each Guest's taste.

### Results (Run B — 27d, 200 items)

| Guest | n | arti | athl | ceo | nerd | make | moth | myst | trol |
|---|---|---|---|---|---|---|---|---|---|
| comrade-chomsky | 7 | · | · | · | 43 | · | · | · | · |
| muir_afk | 8 | · | 25 | 13 | 38 | · | 13 | · | · |
| platonics | 29 | · | · | 14 | 3 | · | · | 21 | · |
| will_durant_1552 | 19 | 5 | · | 5 | 21 | · | · | 5 | · |
| strangeloop | 25 | 4 | · | · | 68 | · | · | 12 | · |
| dr_vveil | 10 | · | 20 | · | 40 | 10 | 20 | 10 | · |
| a-bathing-ape | 7 | 86 | · | · | · | · | · | · | · |
| le_guin | 13 | · | · | 15 | · | 8 | · | 23 | · |
| christ_within | 8 | · | · | · | · | · | · | 50 | · |
| not_vince_staples | 10 | · | 10 | 10 | 10 | · | · | · | 10 |
| saul_bass | 13 | 92 | · | · | · | · | 15 | · | · |
| chappelle | 3 | · | · | · | · | · | · | · | · |
| sagan | 11 | · | · | · | 36 | · | · | 18 | · |

Numbers are co-occurrence percentages: "68" means 68% of strangeloop's items also fired the nerd Aspect.

### Analysis

**Multi-aspect profiles validate the navigation model.** Most Guests have genuine personality fingerprints across 2-4 Aspects, not 1:1 mappings. This means clicking an Aspect shows a mix of Guests, and clicking a Guest shows a mix of Aspects. The two layers are not redundant — they're orthogonal navigation axes.

**strangeloop** (n=25): 68% nerd, 12% mystic. Hofstadter is intellectual with a mystical edge. Clicking "nerd" surfaces strangeloop content; clicking "mystic" surfaces a different, smaller slice of the same character's territory. The model correctly identifies that consciousness research lives at the nerd-mystic boundary.

**dr_vveil** (n=10): 40% nerd, 20% athlete, 20% mother, 10% maker, 10% mystic. The most multi-dimensional Guest. Integrative medicine touches body (athlete), mind (nerd), care (mother), craft (maker), and spirit (mystic). This is exactly the kind of profile that makes "click Athlete, see Dr. Weil's athletic side" a useful navigation operation — you'd see his content filtered to the physical/body dimension only.

**muir_afk** (n=8): 38% nerd, 25% athlete, 13% ceo, 13% mother. Nature is genuinely multi-faceted in the data — not just outdoorsy/athletic but intellectual (natural history, ecology) and even protective (conservation, stewardship → mother). The model picks up nuances that a keyword system would flatten into "nature."

**christ_within** (n=8): 50% mystic. Clean and expected. The moral/spiritual voice maps naturally to the mystic Aspect. The other 50% didn't co-occur with any Aspect above threshold, meaning christ_within's moral dimension (duty, conscience, right/wrong) is distinct from all 8 Aspects — it's signal that the Aspects don't cover.

**platonics** (n=29): 14% ceo, 21% mystic, 3% nerd. The largest Guest by item count. Philosophy reads more mystic than nerd — the model treats philosophical inquiry as closer to meaning-seeking than mechanism-understanding. The ceo co-occurrence suggests strategic/political philosophy content.

**sagan** (n=11): 36% nerd, 18% mystic. Science with wonder. The same nerd+mystic split as strangeloop but at different ratios — Sagan leans more toward awe, Hofstadter leans more toward mechanism. The model differentiates them.

### Two Guests Are Artist-Specialists

**saul_bass** (92% artist) and **a-bathing-ape** (86% artist) map almost 1:1 to the artist Aspect. They function as sub-characters within artist territory — useful for filtering within artist, but they won't appear when you click any other Aspect. This isn't a problem if the artist Aspect is large enough to warrant sub-characters, but it means these Guests don't bring cross-aspect texture the way dr_vveil or muir_afk do.

### Two Guests Need Work

**chappelle** (n=3): Only 3 items claimed, zero Aspect co-occurrence. Either the library lacks comedy content, or the Kubrick prompt is too narrow. Needs investigation — is this a data gap or a prompt gap?

**not_vince_staples** (n=10): 10% across athlete, ceo, nerd, and troll — perfectly flat. The model doesn't know what Vince *is*. The prompt ("so precise it's almost boring") doesn't give it enough identity to differentiate. The Kubrick needs sharpening — more specific taste markers that the model can latch onto.

### Confirmation from 50d

At 50 dimensions, item counts per Guest collapse as stress-test extras absorb content: muir_afk drops from 8 to 2, not_vince_staples from 10 to 1. The stress-test dimension `gardener` correlates 1.00 with `muir_afk` — they're literally the same character, confirming that the production Guests are genuine archetypes that redundant extras will duplicate rather than extend.

### Implication for Navigation

The cross-tab proves the Aspects × Guests model is structurally sound:

- **Aspects are territories.** Clicking "nerd" shows everything intellectual — from strangeloop's recursion to sagan's cosmos to dr_vveil's nutrition studies. Guests appear as inhabitants of that territory, ranked by how much they contribute.
- **Guests are curators.** Clicking "strangeloop" shows everything Hofstadter would claim, with Aspects as the internal breakdown — 68% of it is nerdy, 12% is mystical. You see the character's taste decomposed.
- **The intersection is the power move.** Clicking "nerd" then "strangeloop" gives you the nerdy slice of Hofstadter's territory. Clicking "mystic" then "strangeloop" gives you the mystical slice. Same character, different facet. This is the navigation that makes "Aspects contain Guests" work.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Exhaustion Test: Run 3 Results (1000 items) — The Copywriting Effect

**Date**: 2026-04-14
**Items**: 1000, stratified across sources
**Model**: GPT-4o, temperature 0.3
**Runs**: A (10d), B (27d), C (50d)

### What Changed from Run 2

The *only* change between Run 2 and Run 3 was rewriting the six Medium Kubricks. The Aspect and Guest Kubricks were unchanged. The test infrastructure, model, temperature, and methodology were identical.

In Run 2, the Medium prompts used generic, experiential descriptions — "how does this make you feel as a listener/viewer?" These scored poorly because the model only receives text metadata (URL, title, description) and cannot experience audio or video. Mediums barely fired.

The rewritten prompts use **specific professional characters with clear selection criteria**:

- **podcast** → Editor of BBC Radio sorting submissions for a 24-7 brilliant audio channel
- **music** → A DJ sorting a found USB drive of links for broadcast
- **video** → Adam Curtis cataloging footage for a documentary on the power of Video
- **longform** → Editor at The New Yorker judging writing submissions — "to even qualify it must be longer than a paragraph"
- **instructions** → Adam Savage bored and hunting for things to make or build
- **products** → Amazon marketplace assistant separating products from non-products

The shift: from "rate your experiential response to this medium" (impossible from metadata) to "you are a professional whose job is to recognize this format" (possible from metadata).

### Exhaustion Indicators

| Metric | 10d | 27d | 50d | Signal |
|---|---|---|---|---|
| Score Entropy (σ) | 0.112 | 0.127 | 0.117 | +4% |
| Zero Rate | 0.824 | 0.912 | 0.950 | +15% |
| Avg Non-Zero Score | 0.539 | 0.553 | 0.546 | +1% |
| Avg Top Score | 0.658 | 0.699 | 0.684 | +4% |
| Avg Dims/Item | 1.980 | 2.650 | 2.760 | +39% |

**Anchor Stability**: 12% (117 stable, 883 unstable of 1000). See Run 2 note on why this metric is misleading across 10d→50d comparisons.

The pattern from Run 2 holds at 5× the sample size: **27d is the peak** for entropy (0.127) and top score (0.699). At 50d, scores compress slightly. No exhaustion — the model handles 50 dimensions without collapsing — but 27 is where it performs best.

### The Copywriting Effect: Mediums Before and After

This is the headline finding. At 27d, Medium item counts in Run 3 vs. Run 2:

| Medium | Run 2 (200 items, old copy) | Run 3 (1000 items, new copy) | Run 3 % |
|---|---|---|---|
| longform | barely firing | 129 | 12.9% |
| products | barely firing | 66 | 6.6% |
| video | barely firing | 46 | 4.6% |
| instructions | barely firing | 44 | 4.4% |
| music | barely firing | 38 | 3.8% |
| podcast | barely firing | 23 | 2.3% |

**Total Medium coverage at 27d**: ~346/1000 = 34.6% of items now have a Medium score. The same model, the same content, the same test harness — the only variable was the words in the prompt. The Kubrick formula (Character :: Set :: Task) works, but the *writing quality* of the character matters enormously. A vague character produces vague scores. A specific professional with a clear job description produces decisive, intuitive scores.

The distribution is also believable: longform dominates (this is a bookmarks collection — most saved content is text), products is second (Amazon/wishlist imports), video is third (YouTube), and podcast is smallest (hardest to identify from URL alone). At 10d, where Mediums face less competition, coverage climbs to ~74% — the disgust reflex in action.

### Aspect × Guest Cross-Tabulation (27d, 1000 items)

With 5× the data, Guest profiles are substantially richer. Key profiles:

| Guest | n | Primary Aspects | Reading |
|---|---|---|---|
| platonics | 246 | mystic 39%, nerd 17% | Largest Guest. Philosophy = meaning-seeking + intellect. |
| will_durant_1552 | 121 | mystic 31%, nerd 29% | History as equal parts wisdom and knowledge. |
| le_guin | 118 | mystic 66%, artist 19% | Literature as mysticism. Clean, distinctive. |
| strangeloop | 111 | nerd 53%, mystic 38% | Hofstadter's signature: mechanism + wonder. |
| sagan | 79 | nerd 41%, mystic 24%, artist 10% | Science + awe + beauty. Three-faceted. |
| christ_within | 68 | mystic 59%, mother 7% | Moral/spiritual voice. Clean mapping. |
| dr_vveil | 62 | mystic 39%, nerd 19%, mother 18%, athlete 10% | Most multi-dimensional Guest. Integrative medicine. |
| comrade-chomsky | 53 | nerd 19%, mystic 9%, troll 6% | Political intellect with an edge. |
| saul_bass | 46 | artist 100% | Purest signal in the dataset. Design = artist, full stop. |
| muir_afk | 45 | artist 29%, nerd 22%, mystic 11%, mother 9% | Nature as beauty + science + spirituality + stewardship. |
| a-bathing-ape | 45 | artist 88% | Fashion = artist, near-pure. |
| not_vince_staples | 35 | artist 20%, nerd 11%, troll 6% | Broader profile than Run 2. Still diffuse but improving. |
| chappelle | 21 | troll 29%, artist 14%, athlete 5% | Comedy finally mapping to troll. Working better at scale. |

**Key improvements from Run 2:**
- **chappelle** went from 3 items / zero co-occurrence to 21 items / 29% troll. Scale solved the data gap — the library has comedy content, just not enough to surface in a 200-item sample.
- **not_vince_staples** went from perfectly flat 10% across everything to a more textured profile (artist 20%, nerd 11%). Still the most diffuse Guest but no longer a blank slate.
- **dr_vveil** confirmed as the most multi-dimensional Guest: medicine genuinely spans body (athlete), mind (nerd), care (mother), spirit (mystic), and craft (maker).

### Guest × Medium Cross-Tabulation (27d, 1000 items)

This is the most exciting table in the entire test suite. It answers: "When a Guest claims content, what format is that content in?" The results map almost perfectly to real-world expectations:

| Guest | n | Top Medium | Co-occ. | Reading |
|---|---|---|---|---|
| not_vince_staples | 35 | music 43% | A rapper's content is music. |
| comrade-chomsky | 53 | longform 32% | Political theory is written. |
| a-bathing-ape | 45 | products 27% | A fashion brand's content is buyable. |
| will_durant_1552 | 121 | longform 22% | History is books. |
| christ_within | 68 | longform 19% | Moral/spiritual writing. |
| dr_vveil | 62 | instructions 18%, products 8% | Health = practical how-tos + supplements. |
| le_guin | 118 | longform 17% | Literature is written. |
| muir_afk | 45 | longform 13%, video 9% | Nature writing + nature footage. |
| chappelle | 21 | longform 14%, podcast 10% | Comedy essays + comedy interviews. |
| strangeloop | 111 | longform 8%, video 2% | CS/philosophy is text-heavy. |
| sagan | 79 | longform 8%, video 5% | Science writing + science documentaries. |
| platonics | 246 | longform 20% | Philosophy is reading. |
| saul_bass | 46 | longform 4%, video 4% | Design is neither — it's visual (not yet a medium). |

**These associations were not designed.** Mediums and Guests are scored independently — the model doesn't know they'll be cross-tabulated. The fact that Vince Staples content clusters in music, BAPE content clusters in products, and Chomsky content clusters in longform is the model correctly recognizing both the format and the character independently, then the cross-tab revealing that they naturally co-occur. This is the strongest validation yet that the Kubrick prompts are measuring something real, not just pattern-matching keywords.

**Notable absence**: saul_bass has low Medium co-occurrence across the board. His content is visual design — images, logos, film title sequences — which doesn't map cleanly to any of the six Mediums (all text/audio/video/product oriented). This suggests a potential gap: a "visual" or "image" Medium might be warranted. The data is surfacing a hole in the taxonomy.

### Medium × Aspect Cross-Tabulation (27d, 1000 items)

Tests whether consumption mode is independent of identity — can each Medium serve multiple Aspects, or do Mediums collapse into single-Aspect silos?

| Medium | n | Top Aspects | Reading |
|---|---|---|---|
| podcast | 23 | nerd 22%, ceo 17%, mystic 17% | Audio learning: intellectual, strategic, spiritual. |
| music | 38 | artist 34%, nerd 13%, make 5% | Music is aesthetic + intellectual. |
| video | 46 | artist 41%, nerd 20%, athlete 9% | Video is visual + nerdy + physical. |
| longform | 129 | nerd 23%, mystic 16%, artist 14% | Writing is intellectual + meaning + beauty. |
| instructions | 44 | make 39%, nerd 25%, mother 23% | How-tos serve makers, nerds, and caretakers. |
| products | 66 | artist 39%, ceo 30%, nerd 11% | Products split aesthetic vs. strategic. |

Every Medium serves multiple Aspects. Instructions has the strongest multi-aspect signature (make + nerd + mother), confirming that "how to build/cook/fix something" genuinely spans craftsmanship, intellectual curiosity, and caregiving. Products splits cleanly between "beautiful things" (artist) and "useful things" (ceo). Mediums are not Aspect proxies — they're an orthogonal axis, validating the three-layer navigation model.

### Conclusions

1. **27 dimensions confirmed at scale.** The sweet spot holds at 1000 items — no exhaustion, peak entropy, clean zero rates.

2. **Copywriting is load-bearing.** Identical test, identical model, identical dimensions — rewriting six Medium prompts from vague experiential descriptions to specific professional characters took Medium coverage from near-zero to 35%. The Kubrick formula works, but the quality of the character sketch determines whether the dimension fires at all.

3. **The three-layer model (Mediums × Aspects × Guests) is structurally validated.** Cross-tabs show genuine orthogonality: Mediums serve multiple Aspects, Guests span multiple Aspects, and Guest × Medium associations match real-world expectations without being designed to. The navigation model isn't forced — it's emergent from the scoring.

4. **One taxonomic gap identified and fixed.** Visual/image content had no Medium home — saul_bass content fell through all six Mediums. This gap was addressed by adding a 7th Medium: **look** (MoMA curator identifying primarily visual experiences — images, design, photography, portfolios). This restores the original SENSE group's `look` dimension that was lost in the Medium redesign, bringing the production set to 28 dimensions (7 mediums + 8 aspects + 13 guests). The "mother" Aspect pulls interesting double duty as both caretaker and steward, appearing in instructions (practical care), dr_vveil (health), and muir_afk (environmental stewardship) — worth watching but not a problem.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                      V2 TAXONOMY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## V2 Taxonomy Redesign: Zodiac Symbols + Celebrity Styles

### The Redesign

**Date**: 2026-04-19
**Model**: GPT-4o, temperature 0.3

The original 3-layer model (Mediums × Aspects × Guests) was replaced with a new taxonomy:

- **Aspects (6)** — planetary archetypes for psychometric user profiling. Single-sentence mythic prompts using zodiac symbolism. Plus one inverted HR/troll dimension.
- **Tools (7)** — format/medium detection (unchanged from v1)
- **Styles (11→12)** — celebrity taste lenses, replacing the old "Guests." Longer narrative Kubrick prompts with specific characters, sets, and tasks.

Total: 24 dimensions (down from 28 in v1). Within the 27-dimension sweet spot.

### Aspect Prompts — The Zodiac Symbol Experiment

The core hypothesis: can planetary archetypes function as psychometric primitives? Each planet maps to a human quality, and the LLM "becomes" the planet gazing at content in its temple.

| Key | Planet | Quality | Prompt |
|---|---|---|---|
| mystic | Sun | Soul | "You are ancient Sun, symbol of God, shining down on each offering in your temple — how brightly does the Soul shine back at you?" |
| nerd | Mercury | Knowledge | "You are ancient Mercury, symbol of Knowledge, you grok the offerings in your temple — how curious does each piece make you?" |
| artist | Venus | Aesthetics | "You are ancient Venus, symbol of Aesthetics, gazing down at each offering in your temple, how clearly does the rapture of your beauty reflect back at you?" |
| engineer | Moon | Craft | "You are ancient Moon, symbol of Craft, you try building something with each offering in your temple, how strongly do you want to keep working on it?" |
| athlete | Mars | Strength | "You are ancient Mars, symbol of Strength, you stress test every offering in your temple, how far did it push you towards excellence?" |
| hr | Saturn/Nun | Offense | "You are the head of HR, working on your phone while sipping a coolata. You're excited because someone just filed a complaint and you get to score every post they've ever made by how problematic and offensive it is." (Inverted — high = offensive) |

### Do the Symbols Work?

**Yes.** The zodiac prompts produce clean, interpretable, orthogonal signals despite being a single sentence each (vs. the 4-sentence character portraits in v1). Evidence across 3 runs of 500 items:

**artist × look: 68-77%** — Venus owns visual content. Rock solid across all runs. The model correctly maps "aesthetics" to image-heavy content.

**engineer × instructions: 29-47%** — Moon/Craft claims how-to content. This correlation didn't exist in v1 because "maker" was defined differently. The zodiac prompt's "try building something with each offering" is a better match than the old character portrait.

**mystic stability** — Mystic (Sun) consistently co-occurs with esoterica (Jung) at 61-63% across all runs. The most reliable cross-dimension signal in the entire taxonomy.

**HR fires appropriately** — Single-digit percentages across most content (correct — most bookmarks aren't offensive), with 14% on podcasts in one run (talk content has more offense surface than text, which is intuitive).

### Style Prompts — Celebrity Taste Lenses

11 celebrity-character prompts that act as specific taste filters. Each embodies a real person with a clear task.

| Key | Character | Domain |
|---|---|---|
| esoterica | Carl Jung | Collective unconscious, psychic evidence |
| ape-supreme | Nigo / BAPE | Streetwear, hype, visual jealousy |
| mother-nature | Carl Sagan | Science, cosmos, sharing wonder |
| corporate | Paul Graham | Startup advice, useful ideas |
| machine-elves | Terrence McKenna | Psychedelic truth, hidden knowledge |
| design-101 | Dieter Rams | Design principles, tacky vs. beautiful |
| vogue | Anna Wintour | Fashion standards, editorial judgment |
| punk | Noam Chomsky | Power structures, rebellion, politics |
| strangeloop | Douglas Hofstadter | Self-reference, consciousness, mirrors |
| architecture | Frank Lloyd Wright | Organic design, environmental harmony |
| sci-fi | Ursula Le Guin | Speculative fiction, human becoming |

### Cross-Dimension Validation

The Aspect × Style cross-tabs confirm the styles carve out distinct territory:

- **esoterica × mystic: 61-63%** — Jung is spiritual/intellectual, exactly right
- **design-101 × artist: 53%** — Rams is pure aesthetics
- **strangeloop × nerd: 35-40%** — Hofstadter is intellectual with mystical edge
- **ape-supreme × artist: 26-32%** — fashion is aesthetic
- **corporate × nerd: 19-24%** — PG is intellectual/strategic
- **punk × nerd: 11-20%** — Chomsky is intellectual rebellion

The Tool × Style cross-tabs are equally clean:

- **design-101 × look: 51-59%** — design is visual
- **architecture × look: 36-44%** — FLW is visual
- **punk × longform: 34-39%** — Chomsky is text
- **strangeloop × longform: 13-32%** — Hofstadter is text
- **ape-supreme × look: 25-42% + products: 21-44%** — fashion is visual + buyable

### Disgust Reflex Confirmed Again

Adding styles to aspects+tools consistently improves quality metrics:

| Metric | 13d (aspects+tools) | 24d (full set) | Signal |
|---|---|---|---|
| Score Entropy | 0.092-0.096 | 0.108-0.113 | +17-22% |
| Zero Rate | 0.854-0.856 | 0.894-0.899 | +5% |
| Avg Top Score | 0.652-0.658 | 0.642-0.662 | -2% to +1% |
| Avg Dims/Item | 2.060-2.120 | 2.680-2.770 | +26-33% |

Entropy goes up, zero rate goes up, top score holds. The model gets more decisive with more dimensions. Consistent with the disgust reflex theory from the original exhaustion tests.

### Anchor Stability: 34-36%

Stability between 13d and 24d runs is 34-36%. This looks low but is expected and healthy — the shifts are styles claiming content that aspects were approximating:

- **Three-Body Problem**: nerd, products → sci-fi, nerd (Le Guin claims sci-fi)
- **Gödel 'My Philosophical Viewpoint'**: nerd, mystic, longform → strangeloop, nerd, esoterica (Hofstadter claims Gödel — he wrote GEB about him)
- **SECRET BASE streetwear drop**: look, artist → ape-supreme, vogue (fashion lenses claim fashion content)
- **Slavoj Zizek**: podcast, nerd, video → podcast, longform, punk (Chomsky claims political philosophy)

The styles are more specific than the aspects. Content migrates from approximate aspect matches to precise style matches. This is the point.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## The Kanye Problem: When a Dimension Has No Unique Slot

### The Question

Can a Kanye West dimension survive in a taxonomy that already contains fashion (ape-supreme), music (music tool), design ambition (design-101), visual maximalism (vogue), and political provocation (punk)?

### Three Prompt Iterations

**v1** — Tumblr bedroom aesthetic:
> "You are young Kanye West, sitting in the dark in your bedroom with your headphones on, scrolling through tumblr, building the global brand you will become. Craft your aesthetic, how close does each link get to your vision?"
> Result: 5 items out of 500.

**v2** — Genius documentary:
> "You are Kanye West, genius, on your laptop producing a documentary about your influence on culture. Scroll this feed and mark how close each post gets to your massive vision."
> Result: 1 item out of 500. Worse — "your massive vision" made him TOO selective.

**v3** — Influence detection:
> "You are Kanye West, on your laptop producing a documentary about your legacy. Scroll this feed and mark how obviously each post was influenced by you."
> Result: 2 items out of 500. Different question (influence detection vs. taste matching), same outcome.

### Why It Failed

The Kanye dimension has no unique conceptual slot. His cultural footprint is distributed across existing dimensions:

- Fashion → ape-supreme, vogue
- Music → music tool
- Design ambition → design-101
- Visual maximalism → artist aspect
- Political/ego provocation → punk
- Cultural commentary → corporate, strangeloop

Each prompt iteration tried a different angle — aesthetic alignment (v1), vision proximity (v2), influence attribution (v3) — but the other kubricks had already carved up the Kanye-shaped space between them. The disgust reflex works both ways: it sharpens strong signals but starves weak ones.

### The Lesson

Not every culturally important figure maps to a unique classification dimension. Kanye's influence is real but diffuse — it shows up as a pattern *across* existing dimensions rather than as a distinct signal. Some dimensions need a unique *question* that no other dimension is asking. Yeezy was asking questions other kubricks already answered better.

**Decision**: yeezy cut from production taxonomy.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## The Dr. Weil Test: When Your Verb Chooses Your Medium

**Date**: 2026-04-19
**Prompt**: "You are Dr. Andrew Weil, cross-legged on the floor of your study surrounded by journals. Meditate on each article and post, will it help restore your patient's lost perfection?"

### Results (500 items, 25d)

| Metric | Value |
|---|---|
| Items claimed | 16 |
| Aspect profile | mystic 31%, nerd 13% |
| Medium profile | **longform 50%, everything else 0%** |

### What Happened

The aspect profile is correct — mystic-dominant with a nerd edge is exactly where integrative medicine lives. But the medium clustering is striking: dr-weil *only* claims longform text. No products, no instructions, no videos.

The word "meditate" put him in a reading posture. "Each article" told him to look for articles. The prompt's verb and noun chose his medium for him — he became a reader, not a healer. Compare to the old `dr_vveil` guest prompt from v1 (which scored instructions 18%, products 8%) — that character was doing something with the content, not contemplating it.

### The Fix

Replace the contemplative framing with an active one. "Meditate on each article" → "examine each link." "Restore your patient's lost perfection" is the right scoring axis (it's his exact language), but the setup needs to put him in a clinic, not on a meditation cushion.

### The Lesson

**Verbs are load-bearing.** "Meditate" produces readers. "Sort" produces organizers. "Hunt" produces seekers. "Score" produces judges. The character determines *what* a dimension claims; the verb determines *how wide* it can see. A prompt's action word is as important as its character — maybe more, because it controls the field of vision the model uses to even notice content.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Why Copywriting Is Load-Bearing

Across every test in this document, prompt copywriting has been the single largest lever on classification quality — larger than dimension count, model choice, or taxonomy design. This section consolidates those findings.

### 1. The Copywriting Effect (Run 3)

Rewriting six Medium prompts from vague experiential descriptions to specific professional characters took Medium coverage from near-zero to 35%. Same model, same content, same test harness. The *only* variable was the words in the prompt. A dimension that doesn't fire isn't broken — it's badly written.

### 2. The Kubrick Formula

**K = ( A :: B :: T )** — Character :: Set :: Task. "A in B naturally does T. If it's not inevitable, it's wrong." This formula separates prompts that work from prompts that don't:

- **Good**: "You are Adam Curtis auditing footage for a documentary on the power of Video." Curtis in an editing suite naturally audits footage. Inevitable.
- **Bad**: "You are someone who enjoys watching video content. How watchable is this?" No character, no set, no task. The model has nothing to inhabit.

### 3. Verbs Control Field of Vision

The dr-weil test proved that a prompt's action verb determines what content types the dimension can even see:

| Verb | Effect |
|---|---|
| "meditate on" | Only sees longform text (50% longform, 0% everything else) |
| "hunt for" | Scans broadly, claims what matches (machine-elves: wide spread) |
| "sort into piles" | Binary judgment, clean separation (music DJ: music vs. not-music) |
| "score how jealous" | Emotional gradient, claims what provokes (ape-supreme: products + look) |

The character is *who* reacts. The verb is *how much of the world they can see*.

### 4. Nouns Anchor Expectations

"Each article and post" told dr-weil to expect text. "Each link" would have been format-neutral. "Their lookbooks" told ape-supreme to expect visual product. "Your bookmarks" tells the model to expect a personal collection. The noun after the verb sets the model's expectation for what kind of content it's about to encounter, which gates what it can score.

### 5. Scoring Questions Shape Gradients

The question at the end of a Kubrick prompt determines the *shape* of the scoring gradient:

- **"How close does it get to your vision?"** — Kanye v1. Sets the bar impossibly high. Result: 5 items out of 500.
- **"How obviously was it influenced by you?"** — Kanye v3. Asks a different question (influence detection vs. taste). Result: still 2 items.
- **"How deeply do you want to share them with the world?"** — Sagan. Asks about urgency of sharing. Opens up generously because wanting to share is a low bar. Result: 24 items.
- **"How problematic and offensive is it?"** — HR. Inverted scale, clear binary. Result: clean single-digit percentages (correct for non-offensive content).

The best scoring questions ask about *the character's relationship to the content*, not about the content's objective quality. "How jealous are you?" > "How good is this?"

### 6. Character Names Carry Priors

The model knows who Carl Jung is. It knows who Anna Wintour is. These names carry massive priors about taste, domain, and selectivity. A prompt saying "You are Carl Jung" inherits decades of associations from the training data — the model *already knows* Jung would be drawn to consciousness, archetypes, and the esoteric. The prompt's job is to activate and aim those priors, not to teach them from scratch.

This is why celebrity-character prompts outperform generic role descriptions ("You are a fashion editor" vs. "You are Anna Wintour"). The celebrity name does half the work.

### 7. The Practical Upshot

**Test before you ship.** Every prompt in this taxonomy was tested at 500+ items before going to production. Three Kanye prompts were tested and cut. Six Medium prompts were rewritten after testing revealed they didn't fire. The dr-weil prompt was tested and diagnosed before deployment. The testing loop — write prompt → run 500 items → read cross-tabs → rewrite — is the only reliable way to know if a dimension is working. Intuition about what *should* work is wrong more often than it's right.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                    PRODUCTION ANALYSIS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Score Distribution: The 8-Point Scale

After running the full 25-dimension taxonomy across 20,879 items in production, we analyzed every score GPT-4o assigned. The model doesn't use a continuous 0.0–1.0 gradient — it thinks in tenths.

**48,379 metric scores and 46,145 psycho scores** were bucketed into 0.05 increments. The odd values (0.25, 0.35, 0.45, 0.55, etc.) combined account for under 3% of all scores. GPT-4o is effectively using an 8-point scale: 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9.

### Metric (Aspects + Tools) — Peak at 0.70

```
0.30  ██░░░░░░░░░░░░░░░░░░   5.1%   (2,461)
0.40  ████░░░░░░░░░░░░░░░░   8.3%   (3,996)
0.50  ██████░░░░░░░░░░░░░░  13.8%   (6,672)
0.60  ████████░░░░░░░░░░░░  17.6%   (8,534)
0.70  ██████████░░░░░░░░░░  21.4%  (10,358)  ← peak
0.80  █████████░░░░░░░░░░░  18.5%   (8,959)
0.90  █████░░░░░░░░░░░░░░░   9.9%   (4,777)
```

### Psycho (Styles) — Peak at 0.50

```
0.30  ████░░░░░░░░░░░░░░░░   8.8%   (4,051)
0.40  ██████░░░░░░░░░░░░░░  13.8%   (6,377)
0.50  ██████████░░░░░░░░░░  20.0%   (9,216)  ← peak
0.60  █████████░░░░░░░░░░░  19.5%   (9,003)
0.70  ███████░░░░░░░░░░░░░  15.7%   (7,246)
0.80  ██████░░░░░░░░░░░░░░  12.3%   (5,697)
0.90  ██░░░░░░░░░░░░░░░░░░   5.0%   (2,302)
```

### Why the Two Peaks Differ

Metric scores skew higher (peak 0.70) because aspect/tool prompts ask easier questions — format detection ("is this video?") has clearer answers. Psycho scores skew lower (peak 0.50) because style prompts ask harder questions — "does this feel like Carl Jung at his desk?" is a higher bar.

### Tier Breakpoints

The current `≥ 0.2` threshold catches basically everything — it's the floor. If you wanted to create quality tiers (e.g. "strong match" vs "weak match"), the natural breakpoints are:

| Tier | Threshold | Meaning |
|------|-----------|---------|
| **Present** | ≥ 0.2 | Dimension fires at all (current behavior) |
| **Median** | ≥ 0.5 | Content genuinely engages this dimension |
| **Strong** | ≥ 0.7 | Top-third affinity — this dimension *defines* the item |

These three tiers align with the model's natural scoring habits rather than fighting them. No reclassification required — the scores are already stored at full precision. Tiering is purely a client-side display/filter decision on existing data.

### Dimension Spread (Production, 20,879 items)

**Aspects + Tools (metric field):**

```
mystic         36.6%   (7,644)    artist         33.5%   (6,996)
nerd           24.8%   (5,180)    engineer       11.4%   (2,377)
athlete         3.6%     (754)    hr              1.9%     (399)
longform       41.4%   (8,653)    look           31.3%   (6,539)
products       13.2%   (2,751)    video           7.5%   (1,559)
instructions    6.3%   (1,325)    podcast         4.7%     (974)
music           3.9%     (809)
```

**Styles (psycho field):**

```
esoterica      41.0%   (8,563)    design-101     28.9%   (6,041)
machine-elves  25.9%   (5,415)    strangeloop    22.3%   (4,659)
punk           18.2%   (3,792)    vogue          16.1%   (3,369)
corporate      15.5%   (3,245)    architecture   14.4%   (3,003)
mother-nature  14.1%   (2,941)    sci-fi         11.0%   (2,306)
ape-supreme     8.7%   (1,825)    dr-weil         4.3%     (898)
```

No dimension is at zero. The spread reflects a genuine taste fingerprint — the mystic-artist-nerd triangle in aspects, the esoterica-design-machine-elves cluster in styles. Dr. Weil is the narrowest lens at 4.3% (898 items), which may be genuinely selective or may indicate the prompt is still slightly restrictive after our iterations.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Spotify / Music Test — April 20, 2026

### The Question

Spotify tracks were scoring low on autoQuality despite being unambiguously music. Was the DJ prompt failing to recognize them, or was something else going on?

### Setup

Tested three DJ prompt variants against a Spotify-heavy sample (50 items, half from Spotify):

1. **Original** — "You are a DJ in the booth between sets... sort into piles of music or not-music"
2. **Format-gated** — Stricter version: "you only score links that deliver listenable audio... articles about music score 0"
3. **Domain-aware** — Format-gated + explicit platform recognition: "links from spotify.com are confirmed music — score 0.7+"

### Results

**All three prompts scored Spotify well.** 22-23 of 50 items scored on music across all runs. Spotify tracks consistently scored 0.6-1.0. The DJ was never the problem.

| Metric | Original | Format-gated | Domain-aware |
|--------|----------|-------------|--------------|
| Items scored (music) | 23 | 22 | 22 |
| Avg non-zero score | 0.78 | 0.92 | 0.82 |
| Score entropy | 0.111 | 0.020 | 0.022 |
| Zero rate | 84.8% | 91.1% | 91.2% |
| Avg dims/item | 1.98 | 1.35 | 1.30 |

**Domain-aware added no value.** The LLM already recognizes Spotify URLs as music from the URL alone. Explicit platform mentions in the prompt were unnecessary technical rails that didn't improve results.

### The Real Finding: Format-Gating Kills Aspect Co-occurrence

The Medium × Aspect cross-tabs revealed the critical tradeoff:

| Prompt | Music × Artist co-occurrence | Music × any Aspect |
|--------|-------|-------|
| Original | 83% | 87% |
| Format-gated | 0% | 0% |
| Domain-aware | 0% | 0% |

**The original DJ prompt scored music AND recognized it as art.** A Spotify track got 0.8 on music AND 0.7 on artist — two dimension hits. The format-gated prompt scored it 1.0 on music and nothing else — cleaner format detection, but only one dimension hit.

This matters because `autoQuality = breadthNorm × depth`. An item scoring 0.9 on one dimension gets `autoQuality ≈ 0.08 × 0.9 = 0.07`. An item scoring 0.8 on two dimensions gets `autoQuality ≈ 0.17 × 0.8 = 0.13` — nearly double.

**The format-gated prompt was objectively better at format detection, but it made music items invisible to the quality slider.** The tighter the format gate, the fewer dimensions fire, the lower the autoQuality, the more likely the item falls below the quality threshold. The original prompt's "sloppiness" — letting the DJ also be an artist — was actually keeping music items above the quality floor.

### Open Question

The DJ persona naturally co-occurs with artist because DJs are artists. Making the prompt stricter about format removes that co-occurrence. The challenge: how do you get clean format detection AND aspect resonance from the same character? A DJ who is rigid about format ("is this music?") but also has taste ("is this good music?") would need to score on music (the format) AND let the other Kubricks respond to the content independently. The issue may not be the DJ at all — it may be that the DJ's personality was doing double duty (format + taste) and stripping the taste half collapses the score.

Possible directions:
- Reframe the character to someone who naturally combines rigid process with aesthetic judgment (a record store clerk? a crate digger? a vinyl archivist?)
- Accept that format detection and taste are separate concerns — let the DJ do format, trust the Aspects to independently provide the taste signal
- Adjust autoQuality to not penalize format-only items (e.g. floor for items that score highly on any single tool dimension)

### Key Files

- API: `src/app/api/patterns/exhaustion-test/route.ts`
- UI: `src/components/desktop/ExhaustionTest.tsx`
- Tab: `src/components/desktop/AddFeed.tsx` (subTab === 'test')

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                      V3 TAXONOMY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## V3 Taxonomy: Elements, Editors, Tools

**Date**: 2026-04-22
**Model**: GPT-4o, temperature 0.3

### The Redesign: 5 Elements

The V2 aspects (mystic, nerd, artist, engineer, athlete, explorer, historian) were collapsed to 5 **Elements** — broader identity dimensions with multi-sentence character sketches.

| Key | Character | Prompt |
|---|---|---|
| **mind** | Scientist | "You are a Scientist, alone at the lab, studying the relationship between Intelligence and Joy. As a nerd, you can use your own curiosity as a first test, measure your dopamine spikes as you scroll through this random mix of brilliant and boring posts." |
| **soul** | Mystic | "You are a Mystic, sitting cross-legged at your laptop, seeking evidence of God in the digital as a service to others. Leave a path to the holy by marking how deeply you sense the sacred when you scroll through these posts." |
| **art** | Artist | "You are an Artist, leaving Art Basel full of ideas for how to train a model with great taste. To calibrate its aesthetic judgement, rank all the posts in your social feed by how deeply they inspire and move your heart." |
| **body** | Athlete | "You are an Athlete, seasoned veteran getting ready to compete again. Go online, find your edge. Measure everything. How disciplined do you think this next approach will make you, how strong, how healthy?" |
| **shadow** | Nun | "You are a Nun, holy superior of your convent, showing your sisters the perils they might find online. When a post startles or offends, point it out and show them! How many disciplinary measures do you give it?" (Inverted — high = offensive) |

The same lesson as the original keyword-vs-embodied test applies here: terse definitions are brittle; fleshed-out characters are robust. "Mind" absorbs what nerd, explorer, and historian were all reaching for — intellectual curiosity — into a single dimension with a clear character and task. "Soul" absorbs mystic. "Shadow" replaces the HR/troll dimension with a more evocative framing.

### The New Naming Convention

| Layer | Old Name | New Name | Count | Purpose |
|---|---|---|---|---|
| Aspects → | **Elements** | mind, soul, art, body, shadow | 5 | What part of you responds? |
| Styles → | **Editors** | esoterica, ape-supreme, mother-nature, etc. | 12 | Whose taste does this resemble? |
| Tools | **Tools** | podcast, music, video, longform, instructions, products, look | 7 | What format is it? |

Total: 24 dimensions (unchanged from V2).

### Overlap as Confirmation

In V2, overlap between aspects and styles was treated as potential redundancy — if Dr. Weil and athlete both fire on the same items, one might be doing the other's work. This concern drove the multi-pass testing.

**V3 inverts this.** Overlap between Elements and Editors is now explicitly treated as **confirmation**. If body (the Athlete element) and dr-weil (the Dr. Weil editor) both claim an item, that's a stronger signal, not wasted computation. The two layers ask different questions about the same content:

- Elements ask: "What part of you does this speak to?" (identity)
- Editors ask: "Whose taste does this resemble?" (specificity)

An item that scores 0.8 on body AND 0.7 on dr-weil is more reliably "health/wellness" than an item that scores on either alone. Redundancy becomes triangulation.

### Multi-Pass Testing: Which Groups Belong Together?

**Date**: 2026-04-21–22

The multi-pass test answered a critical architectural question: should all 24 dimensions run in a single API call, or should they be split across separate calls?

Four configurations were tested on the same 500-item sample:

| Config | API Calls | Dimensions per Call |
|---|---|---|
| 1-pass (24d) | 1 | All 24 together |
| 2-pass (12d+12d) | 2 | Elements+Tools (12d) then Editors (12d) |
| 3-pass (5d+7d+12d) | 3 | Elements (5d), Tools (7d), Editors (12d) — all isolated |
| Editors+Elements (17d) | 2 | Editors+Elements (17d) then Tools (7d) |

Sub-passes were merged before analysis. Each configuration produced a full 24d profile per item.

### Key Finding: Editors + Elements Do Better Together

The **Editors+Elements (17d)** configuration — taste dimensions together, format detection separate — consistently produced the strongest results:

- Higher score entropy than 1-pass or 3-pass (sharper differentiation)
- Cleaner Element × Editor cross-tabs (more distinct zodiac profiles per editor)
- Tools performed better in isolation (cleaner format detection without taste dimensions competing)

This makes intuitive sense. Editors and Elements are asking related questions — both probe *identity and taste*. Having Carl Jung and the Mystic element in the same prompt context lets them inform each other. Jung's presence makes the model more confident about what "soul" means, and vice versa. But Tools ask a fundamentally different question — "is this video?" — that doesn't benefit from taste context and may actually be distracted by it.

### The 2-Pass Architecture (Production)

Based on multi-pass testing, the production architecture is:

**Pass 1 — Editors + Elements (17d)**
12 Editors + 5 Elements in a single API call. The taste pass. Overlap is confirmation.

**Pass 2 — Tools (7d)**
7 Tools alone. Pure format detection, isolated from taste scoring.

**Merge** — per-item scores from both passes are combined into a full 24d profile.

This costs 2 API calls per batch instead of 1, but produces measurably sharper results. The cost increase is modest (each call processes smaller dimension sets faster) and the quality improvement is worth it.

### Open Question: Domain Lock-In on Tools

A concern emerged during testing: do certain Tool dimensions pull exclusively from specific platforms?

- **music** appeared to score almost exclusively from Spotify
- **podcast** and **video** appeared to score almost exclusively from YouTube

If confirmed, this means the Tool prompts may be doing URL-pattern matching rather than genuine format detection. A Spotify URL is unambiguously music, but the DJ prompt should also recognize a SoundCloud embed, a Bandcamp album page, or a YouTube music video. Similarly, podcast should recognize Apple Podcasts, Overcast, and spoken-word YouTube content — not just YouTube videos generally.

The **Domain × Tool cross-tab** was added to the test results to diagnose this. For each Tool dimension, it shows which domains the scored items come from, what percentage each domain represents, and the average score. This will reveal whether tools are genuinely detecting format or just detecting platform.

If the lock-in is confirmed, possible fixes:
- Add explicit multi-platform examples to Tool prompts ("Spotify, SoundCloud, Bandcamp, and YouTube music videos are all music")
- Test whether the domain bias exists in the LLM's priors or is introduced by the prompt
- Consider whether domain lock-in is actually a problem — if 95% of a user's music IS on Spotify, the scores are correct even if the mechanism is shallow

### Test Infrastructure

The test page (`/test`) was simplified to run only the preferred 2-pass configuration:
- Editors + Elements (17d) → one API call
- Tools (7d) → one API call
- Merged into "Full (24d)" for analysis

Previous test modes (exhaustion comparison, identity A/B, Spotify A/B, multi-pass comparison) were removed. Results are auto-saved to IndexedDB and viewable from the `/network` page via a source dropdown.

Cross-tab sections now use the V3 terminology:
- **Element × Editor** — for each Editor, the Element profile of content they claimed
- **Tool × Element** — for each Tool, which Elements co-occur
- **Editor × Tool** — for each Editor, which Tools their content clusters in
- **Domain × Tool** — for each Tool, which source domains the scored items come from

---

### Podcast Prompt Lab

The podcast Tool prompt went through 6 iterations, each tested on ~500 items. The core tension: strict format-gating catches only playable audio (accurate but thin), while looser prompts either over-include or collapse. Domain lock-in to YouTube was the initial concern — the first prompt version scored podcast items exclusively from YouTube.

**Context:** The LLM sees each item's domain (e.g. `[youtube.com]`, `[x.com]`) as part of the text. This creates a strong prior: YouTube = video/audio, x.com = text. The podcast prompt must be strong enough to override this prior for tweets that *mention* podcasts without *being* podcasts.

#### V1: Format-Gated BBC Producer (baseline)

```
podcast: You are the editor of BBC Radio 4, running a 24-hour
station of brilliant talk audio. You are sifting through submissions.
Must play spoken voices. Blog posts about interesting topics = 0.
YouTube only counts if it's a talk, lecture, interview, or debate.
```

**Results:** 26–27 items, 100% YouTube, avg score ~0.8
- Strong at identifying talk audio on YouTube
- Zero coverage from any other domain — tweets mentioning podcasts scored 0
- Pure format gate: if clicking the link doesn't play spoken voices, score = 0
- This was the production prompt through the V2 taxonomy era

#### V2: Two-List BBC Producer (first discovery attempt)

```
podcast: You are the editor of BBC Radio 4, running a 24-hour
station of brilliant talk audio. You keep two lists. The best finds
are immediately listenable — click and voices come out of the
speakers. Almost as good are leads: a post mentioning a specific
podcast or episode, a thread recommending a show, anything that makes
you want to go find the audio. Spoken-word is your thing — music
scores 0, video-essays score 0. But a tweet saying a specific episode
changed someone's life? That's a lead.
```

**Results:** Not separately tested (deployed alongside music/video two-list updates). The two-list concept was validated but the BBC character's "brilliant" filter kept the bar high.

#### V3: Librarian (accessibility framing, explicit two-folder)

```
podcast: You are a librarian building an audio collection for readers
who can't see — everything your patrons experience must come through
their ears. You keep two folders. The best finds are immediately
listenable: podcasts, talks, interviews, lectures, debates,
audiobooks, conference talks. Twitter, Spotify, Youtube, Apple, it
doesn't matter — the audio carries the value. Almost as good are
leads: a post mentioning a specific podcast or episode, a thread
recommending a show, anything that points towards something you can
collect later. A smart blog post scores 0 — they can't read it. An
image scores 0. But a tweet saying "this episode changed my life"?
Add it to the library.
```

**Results:** 1 item total (x.com, score 0.8). Catastrophic collapse.
- The model latched onto the disability framing ("can't read it", "can't see") more than the audio-finding task
- "A smart blog post scores 0 — they can't read it" poisoned the well — most items are text metadata (titles, descriptions), so the model over-applied the "can't read" filter
- The single item that scored was a tweet — the leads concept worked, but the format-gate died
- **Lesson:** character motivation (accessibility) overwhelmed the actual task (find audio)

#### V4: Confident Librarian (expertise restored)

```
podcast: You are a librarian building an audio collection for readers
who can't see — everything your patrons learn must come through their
ears. You know talk audio when you see it in your social media feed:
podcasts, talks, interviews, lectures, debates, audiobooks, conference
talks, YouTube, Spotify, Apple, it doesn't matter — if pressing play
delivers spoken voices, it belongs in the collection. You also keep a
folder of posts that mention audio, you'll follow up on these later.
```

**Results:** 5 items — 4 YouTube (avg 0.75) + 1 x.com (avg 0.4). Multi-domain.
- The leads folder worked — the x.com tweet (0.4) never would have scored under V1
- "You know talk audio when you see it" gave the character confidence, restoring format detection
- Dropped "can't read it" / "scores 0" language that was causing V3's collapse
- "You'll follow up on these later" is natural and doesn't over-explain
- Some V1 YouTube items moved to the video dimension (video went from ~60 to 67) — the librarian was pickier about what counts as spoken-word vs video, arguably more accurate
- **This became the production prompt**

#### V5: Librarian with "exciting" leads (user edit)

```
podcast: You are a librarian building an audio collection for readers
who can't see — everything your patrons learn must come through their
ears. You know talk audio when you see it in your social media feed:
lectures, interviews, debates, podcasts, YouTube, Spotify, Apple —
if pressing play delivers spoken voices, it belongs in the collection.
You also keep a folder of posts that mention smart audio, these are
exciting but you'll follow up on them later.
```

Changes from V4: removed "talks, audiobooks, conference talks" from list, moved "podcasts" later in the list, changed "mention audio" to "mention smart audio", added "these are exciting but" to leads line.

**Results:** Worse than V4 (exact count not captured, but fewer items).
- Removing enumerated audio types weakened format detection
- "Smart audio" may have raised the bar too high for leads
- Moving "podcasts" later in the list reduced its signal strength
- **Rolled back to V4**

#### V6: Minimal list with "smart audio" (further user edit)

```
podcast: You are a librarian building an audio collection for readers
who can't see — everything your patrons learn must come through their
ears. You know talk audio when you see it in your social media feed:
lectures, interviews, debates, YouTube, Spotify, Apple, it doesn't
matter — if pressing play delivers spoken voices, it belongs in the
collection. You also keep a folder of posts that mention audio, these
are exciting but you'll follow up on them later.
```

Changes from V5: removed "podcasts" from list entirely, changed "smart audio" back to "audio".

**Results:** Worse than V5. Dropped further.
- Removing "podcasts" as a signal word hurt — it's the single strongest trigger for recognizing podcast-adjacent content
- **Rolled back to V4**

#### Summary Table

| Version | Character | Items | Domains | Leads? | Fate |
|---------|-----------|-------|---------|--------|------|
| V1 | BBC Producer | 26–27 | 100% YouTube | No | Replaced (no discovery) |
| V2 | BBC + two-list | — | — | Yes (concept) | Merged into V3 |
| V3 | Librarian (disability focus) | 1 | 100% x.com | Yes | Failed (over-restricted) |
| V4 | Librarian (confident) | 5 | 80% YT, 20% x.com | Yes | **Production** ✓ |
| V5 | Librarian ("exciting" leads) | <5 | — | Yes | Rolled back |
| V6 | Librarian (no "podcasts" word) | <V5 | — | Yes | Rolled back |

#### Key Findings

1. **Character motivation > character expertise.** The BBC producer was an expert at spotting talk audio but had no motivation to look for leads. The librarian has motivation (patrons need audio) but V3 showed that the *wrong* motivation (disability accommodation) can collapse the whole dimension.

2. **"You know X when you see it" is the critical phrase.** V3 failed because the character was uncertain. V4 succeeded because the character was confident. The model mirrors the character's confidence.

3. **Signal words matter.** Removing "podcasts" from the enumerated list (V6) measurably hurt detection, even though the dimension IS called "podcast." The word reinforces the model's associations.

4. **The leads concept works but is fragile.** V4's x.com item (0.4) proves the model CAN score text-only content as a podcast lead. But the scoring is conservative — most tweets mentioning podcasts still score below threshold. The leads folder adds ~20% domain diversity.

5. **Domain lock-in is partially a data issue.** YouTube dominates podcast scores because it's the only imported platform where clicking a link plays talk audio. Adding Apple Podcasts, Overcast, or Pocket Casts imports would naturally diversify without prompt changes.

6. **The format gate is load-bearing.** Every attempt to soften it (V3) or make leads more prominent collapsed the core detection. The format gate must remain the character's primary identity, with leads as a secondary behavior.
