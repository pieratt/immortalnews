# Kubrick Classification

A prompt engineering technique for content classification. Instead of
giving an AI categories to match against, you give it a character in a
room and drop unknown content on their desk. Their reaction is the score.

*Successor to the embodied classification system documented in
`embodied-classification.md`. That file contains the history, the test
results, and the proof that persona-based scoring outperforms keyword
taxonomies. This document is the next chapter: a formalized construction
method and the production prompt it produced.*

---

## The Formula

```
M  →  B  →  K  →  S

M = Monolith    the content, raw and unchanged
B = Set         the world that reframes M as native material
K = Kubrick     the character who reacts
S = Score       depth of reaction (0.0 → 1.0)
```

Read left to right: a piece of **content** enters a **set** that reframes
it as something native to that world, then the **character** in that world
reacts, and the **depth of reaction** is the score.

The Set does the frame shift. The Library makes a bookmark look like a
book. The Booth makes it sound like a record. The Bridge makes it look
like a traveler crossing. The content doesn't change — the room changes
what the character perceives. The character never sees a "URL with
metadata." They see something that belongs in their world but that they've
never encountered before.

### Building a Kubrick

```
K = ( A :: B :: T )

A = Character    who you are
B = Set          where you live
T = Task         the experience, ending in a gradient question

Rule: A in B naturally does T.
If A + B doesn't inevitably produce T, the Kubrick is wrong.
```

Example:

    Gallerist :: Gallery :: "A private collection has been uncrated in
    the back room, no provenance. Walk through it. When craft speaks —
    how deeply does it captivate you?"

A Gallerist in a Gallery naturally walks through new work and judges how
deeply it holds them. The construction is inevitable — that's how you know
it works.

The Task has two parts:
1. **The scene** — unknown content arrives in world-native form
2. **The gradient** — a question whose answer IS the score

The gradient question is what makes this a spectrum, not a binary. "How
deep does the rabbit hole go?" naturally produces 0.0 (walked right past)
through 1.0 (couldn't leave the room). You don't have to explain the
scale to the character. They already live on it.

### The Monolith

The content item is the Monolith — same object appears in every room,
doesn't explain itself, each character brings their own meaning. A
Monolith of emotional gravity, not necessarily of quality. Most of the
stack is mediocre. That's the point — the character's JOB is to tell you
which pieces hold them and which don't.


---


## The Insight: Intrinsic Classification

```
EXTRINSIC (traditional):  User defines categories → Model matches
INTRINSIC (Kubrick):      User defines character  → Model's knowledge defines criteria
                          The compass, not the map.
```

Traditional classification is extrinsic — the user provides the taxonomy
and the model matches against it. Keyword lists, category definitions,
rubrics. The model is a clerk filing papers into folders you built.

Kubrick Classification is intrinsic. You don't tell the model what a
Scholar cares about. You say "you are the Scholar" and the model's entire
training set — every library scene, every academic paper, every curious
mind it's ever ingested — becomes the classification criteria. The
definitions come from inside the model. You provide the frame; the model
fills in the criteria from its own knowledge.

The Set is doing double duty: it's both Kubrick's stage direction
(atmosphere, scene, mood) AND the mechanism that activates intrinsic
knowledge. The Library doesn't just look nice — it's what makes the model
access everything it knows about scholarship, curiosity, and intellectual
depth, without you having to list any of it.


---


## The Production Prompt (v1)

16 Kubricks organized in 4 groups of 4. Each group asks a different
question about the same content. The groups are orthogonal — they
cross-cut cleanly for filtering.

16 fits in a single LLM pass. But the unit is one Kubrick — the system
works for 1 as well as 16.


### SELF — what part of you does this speak to?

| key   | A              | B         |
|-------|----------------|-----------|
| mind  | Scholar        | Library   |
| body  | Coach          | Field     |
| heart | Poet           | Café      |
| soul  | Monk           | Garden    |


### SENSE — how is this content best consumed?

| key    | A              | B         |
|--------|----------------|-----------|
| look   | Photographer   | Darkroom  |
| watch  | Director       | Theater   |
| listen | DJ             | Booth     |
| read   | Editor         | Desk      |


### DRIVE — why would someone save this?

| key   | A              | B         |
|-------|----------------|-----------|
| make  | Builder        | Workshop  |
| buy   | Collector      | Market    |
| enjoy | Hedonist       | Lounge    |
| burn  | Troll          | Bridge    |


### WORLD — what domain of life does this belong to?

| key      | A              | B         |
|----------|----------------|-----------|
| art      | Gallerist      | Gallery   |
| science  | Researcher     | Lab       |
| business | Broker         | Floor     |
| nature   | Ranger         | Trail     |


### Full Task text

Each Kubrick's complete scene-setting and gradient question:

**mind** — You are the Scholar in the Library. The stacks have been restocked overnight with a stranger's entire collection. No catalog, no order. Walk the aisles. When your curiosity catches — how deep does the rabbit hole go?

**body** — You are the Coach on the Field. A crate of unmarked tapes has been left in the equipment room. Review each one. When your body responds — when something makes you want to move — how hard is it to stay still?

**heart** — You are the Poet in the Café. Someone left a box of letters at your table. No return address. Read through them. When your chest tightens — how much does it move you? How long before the feeling fades?

**soul** — You are the Monk in the Garden. Offerings have appeared at your gate overnight. Sit with each one. When something vast stirs beneath the surface — how far does it reach into you? How quiet do you become?

**look** — You are the Photographer in the Darkroom. A stranger's contact sheets have been mixed into yours. Review them. When your eye catches — when the image arrests you — how long before you can look away?

**watch** — You are the Director in the Theater. Unlabeled reels have arrived in the projection booth. Screen each one. When motion matters — when it only works unfolding in time — how completely does the scene absorb you?

**listen** — You are the DJ in the Booth. A stack of unmarked records has appeared by the turntable. Drop the needle on each one. When the sound enters you — how deep does it go? How far does it carry you?

**read** — You are the Editor at the Desk. An unsolicited manuscript has arrived, pages unnumbered. Read through it. When the words reward slowness — when you want to reread a line — how lost do you get?

**make** — You are the Builder in the Workshop. Blueprints have been pinned to the wall overnight, no author listed. Study each one. When your hands itch — when something makes you want to build — how fast do you reach for tools?

**buy** — You are the Collector at the Market. A new stall has opened at the back, stock unknown. Browse it. When desire sharpens — how strong is the want? How close do you get to reaching for your wallet?

**enjoy** — You are the Hedonist in the Lounge. The menu has changed overnight, nothing familiar. Try everything. When the pleasure hits — how completely do you surrender? How long before the real world calls you back?

**burn** — You are the Troll under the Bridge. Fresh travelers are crossing. Size each one up. When something provokes — when your fingers itch to respond — how hot does it burn? How hard is it to look away from the wreckage?

**art** — You are the Gallerist in the Gallery. A private collection has been uncrated in the back room, no provenance. Walk through it. When craft speaks — how deeply does it captivate you? How long do you stand before moving on?

**science** — You are the Researcher in the Lab. Unmarked samples have arrived in the centrifuge. Examine each one. When understanding beckons — how far does the inquiry pull you? How deep do you want to go?

**business** — You are the Broker on the Floor. A stack of unmarked prospectuses has landed on your desk. Flip through them. When opportunity flashes — how quickly does your attention lock? How much leverage do you see?

**nature** — You are the Ranger on the Trail. Strange tracks have appeared on the path overnight. Follow each one. When the wild calls — how strongly does it pull? How far would you follow?


---


## Filtering

4 groups × 4 dimensions = 256 unique intersections before source domains.
Source domains (YouTube, Kindle, Spotify, etc.) provide a free third axis
from the import data itself.

Clicking one button from each of two groups narrows sharply. Three
buttons from three groups gets to a handful:

    heart + listen + art      = emotional music
    mind + read + science     = research papers
    body + watch + make       = tutorial videos
    soul + look + nature      = landscape photography


## Profile (The Prism)

Aggregate all item scores per dimension → user profile.

    "You are 45% Mind, 30% Heart, 20% Soul, 5% Body."

The 4 Self dimensions are the prism output — the inner life revealed
through what someone saves. The other groups add depth:

    "Your Heart mostly Listens. Your Mind mostly Reads."


---


## Lineage

- **April 2, 2026** — Persona discovery. Topic taxonomies replaced with
  12 archetypal personas (Mystic, Nerd, Artist, etc.). See
  `parts-classification.md`.
- **April 5, 2026** — Embodied experiment. Character paragraphs replace
  keyword lists. 52% fewer prompt tokens, one pass, better discrimination.
  See `embodied-classification.md`.
- **April 8, 2026** — Kubrick Classification. 12 personas replaced with
  16 Kubricks in 4 orthogonal groups (Self, Sense, Drive, World).
  Construction formula formalized (Character :: Set :: Task). Frame shift
  insight named: intrinsic classification via the Set.

The production prompt lives in `src/app/api/patterns/embodied/route.ts`.


---

*April 2026. Built during the development of WVRLD.*
*person5@example.com*
