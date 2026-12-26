# Kubrick Classification Validation Brief

*A shareable, skeptical guide for explaining and testing Aenternet's classification method.*

---

## The Short Version

Aenternet appears to be testing a useful idea: **classification works better when the primitive is an observer, not a topic**.

Most classifiers ask a model to match content against labels. Kubrick Classification asks the model to inhabit a character in a scene and report the depth of that character's response. The category is not `spirituality`; it is `Carl Jung at his desk, hunting for psychic alchemy in a stranger's bookmarks`. The output is not a binary label. It is a gradient of response.

The method is worth external testing because it makes several falsifiable claims:

1. Character-shaped prompts can classify content without hand-built keyword taxonomies.
2. More well-chosen dimensions can sharpen classification instead of exhausting the model.
3. Prompt writing quality is load-bearing: character, set, verb, and scoring question materially change the signal.
4. Cross-dimensional co-occurrence should reveal coherent structure that was not explicitly designed.

The prototype already works as a product. This brief is about whether the explanation survives contact with skeptical testing.

---

## What Was Built

The public-facing production classifier is `src/app/api/patterns/kubrick/route.ts`.
For compatibility, the private app still keeps the original implementation at
`src/app/api/patterns/embodied/route.ts`; the Kubrick route aliases that handler
while the naming transition settles.

It scores imported links across three groups:

| Group | Field | Count | Question |
|---|---:|---:|---|
| Elements | `metric` | 5 | What part of you responds? |
| Tools | `metric` | 7 | How is this content consumed? |
| Editors | `psycho` | 12 | Whose taste does this resemble? |

The current system asks GPT-4o to score each item from `0.0` to `1.0`, returning only dimensions that genuinely engage at `>= 0.2`. The client saves results to IndexedDB and localStorage, and `/pieratt` / `/network` turn those score vectors into a browsable social/taste interface.

The conceptual formula is documented in `docs/kubrick-classification.md`:

```text
K = ( A :: B :: T )

A = Character
B = Set
T = Task, ending in a gradient question

Rule: A in B naturally does T.
If A + B does not inevitably produce T, the Kubrick is wrong.
```

The key move is **intrinsic classification**:

```text
Extrinsic: user defines categories -> model matches
Intrinsic: user defines character  -> model's knowledge defines criteria
```

You supply the compass, not the map.

---

## What Looks Most Interesting

### 1. The Classifier Uses Rejection, Not Just Recognition

The strongest theoretical contribution may be the **disgust reflex** finding: identities get sharper when they can reject what is not theirs.

In the exhaustion tests, adding dimensions did not simply spray more scores. From 10 to 27 dimensions, zero rate and score entropy rose while top score stayed stable. That suggests that additional well-written dimensions gave the model better homes for content, allowing every other dimension to say "not mine" more cleanly.

This is more interesting than "personas are good labels." It suggests a mechanism: **classification improves when every dimension has enough neighboring identities to define itself against**.

### 2. Copywriting Is a Measurement Instrument

The docs show several cases where small prompt changes moved results dramatically:

- Rewriting medium prompts from vague experiences to professional characters took medium coverage from near-zero to roughly 35%.
- The Dr. Weil prompt accidentally became text-only because the verbs and nouns told him to "meditate on each article."
- The podcast prompt lab showed that motivation, confidence, enumerated examples, and format gates each changed domain coverage.

This makes Kubrick prompts less like label definitions and more like instrument design. A bad prompt is not merely unclear; it measures the wrong thing.

### 3. Cross-Tabs Are The Best Evidence

The most persuasive existing evidence is not individual examples. It is the cross-dimensional structure:

- Jung co-occurs with soul/mystic.
- Hofstadter co-occurs with mind/nerd and longform.
- Nigo and Wintour co-occur with look/products/art.
- Chomsky-style punk co-occurs with longform and politics-adjacent content.
- Tools serve multiple Elements instead of collapsing into one identity axis.

These relationships were not hand-coded into the UI. They emerge after independent scoring. That makes them better evidence than cherry-picked "this link looks right" examples.

### 4. The Product Is Already The Demo

The method is not sitting in a notebook. It is already wired into import, health checks, persistence, score aggregation, profile navigation, filters, and the feed. That matters because the claim is not just academic accuracy. The claim is **navigability**: after classification, can a person move through their library in ways that feel truer than topic folders?

For a designer-builder audience, that may be the most honest validation target.

---

## What Is Not Proven Yet

The current evidence is promising, but it does not yet prove that Kubrick Classification is generally better than alternatives.

Known gaps:

- The strongest tests are mostly one corpus, one user, and one primary model.
- There is no item-level human ground truth set.
- Some counts in older docs were read from visualizations rather than recomputed.
- Character names and examples can behave as soft keywords.
- Prompt changes can improve a dimension, but they can also overfit to the author's library.
- The `>= 0.2` threshold catches very weak signal and may force weak affiliation in product views.
- Tools may partially learn platform priors rather than true format detection.

These are not fatal. They are the next test plan.

---

## The Validation Program

The goal is not to prove the method is "true." The goal is to make it easy for others to verify, falsify, or improve the explanation.

### Test 1: Blind Disagreement Review

**Question:** When Kubrick and keyword classifiers disagree, which output do humans prefer?

Method:

1. Select 100 items where keyword and Kubrick outputs diverge.
2. Hide method names.
3. Show each item with two competing classifications.
4. Ask 3-5 reviewers: "Which classification better explains why someone saved this?"
5. Track preference rate, confidence, and comments.

Success signal:

- Reviewers prefer Kubrick classifications above chance.
- Reviewer explanations mention tone, purpose, or identity, not just topic words.

Failure signal:

- Reviewers cannot tell the difference.
- Keyword outputs are preferred on practical retrieval tasks.

### Test 2: Prompt Ablation

**Question:** Are characters doing real work, or are names/examples acting as disguised keywords?

Run the same stratified item sample through variants:

| Variant | Prompt Shape | Purpose |
|---|---|---|
| Names only | `jung`, `nigo`, `muir` | Tests model priors |
| Generic roles | `psychologist`, `designer`, `naturalist` | Tests role priors |
| Full Kubricks | Character + set + task | Tests current method |
| No proper nouns | Same scenes, celebrity names removed | Tests name dependence |
| Keyword lists | Explicit topics | Baseline |

Metrics:

- Per-dimension correlation.
- Top-dimension agreement.
- Coverage.
- Zero rate.
- Score entropy.
- Human preference on disagreement items.

Success signal:

- Full Kubricks outperform names-only and generic-role prompts.
- Removing proper nouns weakens but does not destroy signal.
- Keyword lists win on obvious topic matching but lose on ambiguous resonance.

Failure signal:

- Names or keywords perform as well as full Kubricks.
- Full Kubricks only work when famous proper nouns are present.

### Test 3: Cross-Model Stability

**Question:** Is the signal specific to GPT-4o, or does it survive across model families?

Run a fixed 200-item public test set through:

- GPT-4o or current OpenAI production model.
- Claude Sonnet/Haiku class model.
- Gemini class model, if available.
- A smaller cheaper model.

Metrics:

- Top-3 overlap per item.
- Per-dimension Spearman correlation.
- Distribution shape by dimension.
- Cross-tab preservation.

Success signal:

- Exact scores vary, but major relationships survive.
- Strong dimensions stay strong; narrow dimensions stay narrow.

Failure signal:

- Every model produces a different ontology.
- Cross-tabs collapse or invert.

### Test 4: Dimension Addition Stress Test

**Question:** Does adding good dimensions sharpen scores, or did the original corpus happen to behave that way?

Run staged dimension sets:

1. Elements only.
2. Elements + Tools.
3. Elements + Tools + Editors.
4. Full set + plausible new Editors.
5. Full set + intentionally redundant Editors.

Metrics:

- Zero rate.
- Score entropy.
- Average top score.
- Average dimensions per item.
- Correlations above `0.85`.
- Human review of migration examples.

Success signal:

- Good new dimensions increase rejection and clarify migrated items.
- Redundant dimensions correlate strongly and can be cut.

Failure signal:

- More dimensions mostly create noise or score spray.
- Migration examples feel arbitrary to humans.

### Test 5: Public Rater Pack

**Question:** Can outsiders reproduce the intuition without seeing the Aenternet UI?

Create a static pack:

- 50 public URLs or archived metadata cards.
- A one-page description of each Kubrick dimension.
- No Aenternet scores.
- A simple form where reviewers choose which dimensions should fire and why.

Compare human-selected dimensions to model scores.

Success signal:

- Human raters independently reproduce the broad shape.
- Disagreements reveal useful prompt edits rather than random failure.

Failure signal:

- Humans interpret dimensions so differently that the taxonomy is not communicable.

---

## Suggested Shareable Experience

Build a small route called **The Trial Room**.

It should feel less like a dashboard and more like an experiment people can finish in ten minutes.

Prototype note: a first internal version now lives at `/kubrick-lab`. It reads the local Kubrick classification cache (`wvrld_embodied_results`, the legacy storage key) and shows live rejection rate, score distribution, dimension spread, editor cross-tabs, and weird-case panels for unclaimed, overloaded, bridge, and shadow-flagged items.

### Flow

1. **Thesis Card**
   - "Aenternet classifies links by asking characters to react, not topics to match."
   - Show the formula: `Character :: Set :: Task -> Score`.

2. **Blind Round**
   - Show a link card.
   - Show two unlabeled classification outputs: `A` and `B`.
   - Ask: "Which one better explains why this might have been saved?"
   - Optional: "Why?"

3. **Reveal**
   - Reveal which output was Kubrick and which was baseline.
   - Show the top characters and their scores.
   - Show one sentence explaining the character's reaction.

4. **Break It Round**
   - Let the participant choose a link they think will fool the system.
   - Run the classifier or show precomputed results.
   - Ask whether the miss is a bad score, bad prompt, missing dimension, or ambiguous content.

5. **Results**
   - Show preference rate.
   - Show which dimensions humans agreed with most.
   - Show where the system failed.
   - Export a small markdown report.

### Why This Works

The best validation target is not "can an academic approve the philosophy of taste?" It is simpler:

> Given the same content, does a Kubrick score vector help humans understand and navigate a library better than topic labels?

If yes, the method is useful even before the theory is complete. If no, the theory needs revision.

---

## Minimum Data To Publish

To make this credible, publish one small reproducible bundle:

```text
data/
  items-100.json
  kubrick-scores-gpt4o.json
  baseline-keyword-scores.json
  human-ratings-anonymized.csv

docs/
  prompt-kubrick.md
  prompt-keyword-baseline.md
  scoring-metrics.md
  results-summary.md
```

The public artifact should include misses. Especially misses.

The most trustworthy version of this project says: here is what works, here is where it breaks, here is how to test it yourself.

---

## Current Best Claims

These claims look supportable now:

- **Kubrick Classification is a real product technique**, not just a metaphor. It powers an existing import and navigation system.
- **Character prompts are more than decorative labels.** Existing ablations show that prompt shape materially changes coverage and discrimination.
- **More dimensions can improve selectivity** when those dimensions give content better homes and allow other dimensions to reject cleanly.
- **Cross-tabs are the strongest internal validation method** because they reveal coherent relationships not explicitly specified in the output.
- **The method is especially suited to taste, libraries, and personal archives**, where the goal is not objective topic truth but meaningful navigation through why something was saved.

These should stay framed as hypotheses:

- Kubrick Classification is generally more accurate than keyword classification.
- LLMs contain universal archetypes that can serve as stable measurement instruments.
- Taste is literally the count of dimensions along which content communicates.
- The current 24/25 dimensions are close to an optimal taxonomy.

The public posture should be confident about the prototype and humble about the theory:

> I built a working classifier by replacing topics with observers. It produced a navigable shape of taste in my own library. Here are the tests that made me believe something real is happening. Here are the tests that would prove me wrong.

---

## Recommended Next Step

Create a frozen 100-item validation set and run **Test 1: Blind Disagreement Review** first.

It is the shortest path to outside signal because it does not require anyone to accept the theory. Reviewers only need to answer one practical question:

> Which classification helps you understand this link better?

If Kubrick wins there, the rest of the research program has something solid to stand on. If it loses, that is useful too: the product may still work for the author, but the general claim needs narrowing.

