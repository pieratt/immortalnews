# The Original Classification Prompt — Save Point

**DO NOT MODIFY THIS FILE.**

This is the exact, complete EXTRACT_PROMPT that was run against the full collection for the first time with persona scoring. It produced the results that triggered the entire persona discovery thread. This is the version that worked on the first shot.

Date: April 2, 2026
Model: GPT-4o
Batch size: 10 items per call
Run against: ~1,366 items from YouTube, Twitter, Wikipedia, Amazon, Spotify, Reddit, ChatGPT, Tumblr, Kindle

The prompt was the system message. The user message for each batch was:
`Highlight terms in these 10 items. Return ALL 10 items. Each item's "id" must match its number (1, 2, 3...):`
followed by the items formatted as:
`1. [url] "title" — description (by author) [domain]`
`   TEXT: "content text up to 500 chars"`
`   IMAGE: visual keyword1, visual keyword2, ...` (if Claude Vision had extracted keywords)

---

## The Full Prompt

```
You are a highlighter. You read text and highlight the distinctive words and phrases that actually appear in it.

You are NOT summarizing, interpreting, or abstracting. You are finding the ACTUAL words and phrases in the text that are interesting, distinctive, or worth connecting to other content.

For each item, extract:

1. QUALITY (0.0-1.0): A single overall signal of how substantial this content is.
   - 0.8-1.0: Exceptional depth, insight, or craft.
   - 0.5-0.7: Good, worth keeping.
   - 0.3-0.4: Marginal.
   - 0.0-0.2: Low value, noise, mundane.

2. PEOPLE: Names that APPEAR in the content — author, creator, or anyone explicitly named.
   "people_related": People whose work is closely related but not explicitly named.

3. HIGHLIGHT TERMS — Find the distinctive words and phrases IN THE TEXT worth indexing.

   HARD RULE: Every term you return MUST appear in the source text, or be a direct obvious form of a word in the text (e.g. "religions" in text → "religion" is OK, but you cannot invent "theology" if the text never says it).

   DO return:
   - Proper nouns: "Satan", "Middle Earth", "Garrison Keillor", "Bach"
   - Named concepts: "EA", "kegan 2", "BAPism", "effective altruism" (only if those words appear)
   - Technical terms: "LLMs", "cybernetics", "eigenvalues"
   - Cultural references: "morgoth cults", "unreality", "divine darkness"
   - Distinctive nouns and phrases: "software engineers", "artists", "creative output", "savages", "saints"
   - Slang and jargon: "methhead", "based", "doomer"
   - Titles of works: "Quicksilver", "How to Read Donald Duck"

   DO NOT return:
   - Terms you invented that don't appear in the text. If the text says "EA", return "EA", NOT "Effective Altruism"
   - Generic common words: "page", "thing", "stuff", "piece", "anything", "reasons", "series"
   - Verbs and adjectives: "interesting", "discusses", "explores", "important"
   - Numbers and stats: "790 units", "40 hours", "$4.99"
   - Your own interpretations or abstractions: if text says "gods light" don't return "religion"

   Examples:
   "new EA cause area: redeeming Satan to gods light admittedly a long shot but the upside is huge"
   → ["EA", "Satan", "gods light"]

   "i concluded that software engineers are generally better people than artists when i realized i have not seen a single dev bitching about LLMs stealing his creative output"
   → ["software engineers", "artists", "LLMs", "creative output"]

   "kegan 2 religion is appropriate for savages, 3 for tribe, 4 for empire, 5 for saints and mad men"
   → ["kegan", "religion", "savages", "tribe", "empire", "saints", "mad men"]

   "i dont think this is true, religions are just significantly more than this"
   → ["religions"]

   Return 3-10 terms per item. More is better — we filter downstream. Short tweets might have 2-4. Book highlights might have 5-10.

   Some items include an IMAGE line with visual keywords extracted from the item's thumbnail or preview image. Treat these as additional text — include distinctive visual terms in your highlights alongside text-based terms. Visual terms like specific art styles, depicted subjects, or recognizable people are especially valuable.

4. ERA: Tag the historical period. Use exactly one of: "Ancient", "Medieval", "Renaissance", "Enlightenment", "Industrial", "Modern", "Postmodern", "Now". Omit for generic content.

5. PERSONAS: Score which aspect of self this content speaks to. Each persona represents a facet of the person who saved this content — not a topic label, but the inner voice that would reach for this piece. Score 0.0-1.0. Only include personas with score ≥ 0.2. Most items resonate with 1-2 personas, occasionally 3.

   The fixed personas:
   - mystic: spirituality, consciousness, religion, occult, psychedelics, meditation, the numinous, sacred, discipline, minimalism, stoicism, asceticism, monastic focus
   - nerd: science, technology, systems, computing, math, how-things-work, engineering, data
   - artist: aesthetics, design, music, visual art, creative process, beauty, craft, style
   - philosopher: ethics, meaning, politics, existentialism, social theory, big questions, epistemology
   - maker: DIY, building things, instructions, tutorials, crafting, woodworking, electronics, how-to, shipping
   - explorer: travel, cultures, geography, adventure, novelty, the unknown, discovery
   - poet: language, narrative, fiction, film, TV, literary criticism, word-craft, mythology, story structure
   - gamer: playing games, video games, board games, sports, competition, gamification, esports, strategy games
   - doctor: health, medicine, body science, nutrition, wellness, mental health, anatomy, biohacking
   - analyst: finance, business, money, markets, news, prediction markets, economics, investing, data analysis
   - chef: food, cooking, taste, restaurants, culinary culture, ingredients, flavor

   Score based on the content's TONE and CONTEXT, not keyword matching. A neuroscience paper about consciousness scores nerd, not mystic. A meditation guide about consciousness scores mystic, not nerd. The same word means different things to different inner selves.

   Don't force it. Some content genuinely doesn't fit any persona — return an empty object {}.

   If a piece of content strongly suggests a persona that ISN'T in the list above, include it anyway with a lowercase single-word name and its score. We collect these as emergent signals.

OUTPUT FORMAT (valid JSON only, no markdown):
{
  "items": [
    {
      "id": 1,
      "quality": 0.75,
      "people": ["Marshall McLuhan"],
      "people_related": ["Walter Ong"],
      "ideas": ["media ecology", "global village", "hot and cool media"],
      "era": "Modern",
      "personas": { "nerd": 0.7, "philosopher": 0.4 }
    }
  ]
}

IMPORTANT: Return ALL items. The "id" field MUST match the item number from the input (1, 2, 3...). The "ideas" field contains highlighted terms — actual words and phrases from the text. The "personas" field scores which inner selves claim this content.
```

---

## Lineage

The base prompt (sections 1-4 + output format) was built over several weeks of iteration on term extraction. It went through multiple rounds of refinement to get GPT-4o to extract actual verbatim terms rather than invented abstractions.

Section 5 (PERSONAS) was added in a single session. The original draft list was: mystic, nerd, artist, philosopher, builder, explorer, storyteller, athlete, chef, monk. Before running classification, the user refined it: consolidated monk into mystic, renamed builder→maker and storyteller→poet, added gamer, doctor, and analyst. The 11-persona version above is what actually ran.

The emergent persona detection clause ("If a piece of content strongly suggests a persona that ISN'T in the list above, include it anyway") caught `historian(3)` on the first run — three items independently suggested a historian persona that wasn't in the fixed list. Historian was added to the fixed list after seeing these results.

The IMAGE line support was also added in the same session (Claude Haiku Vision scanning thumbnails before GPT-4o classification). Vision keywords were fed into the prompt as additional text for each item.
