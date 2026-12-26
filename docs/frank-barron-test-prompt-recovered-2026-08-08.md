# Frank Barron — recovered Test prompt

Recovered from ArtifactGenerationAttempt `e2f13f67-1c53-44fd-8d19-98d34c8784fb`
(Test run at 2026-08-08T12:38:31.045Z, status=succeeded, resultRevision=cmskd1x150001jz04h5ombhrp).

This was **not** written to the master `artifact-design-prompt` message (Save master was skipped),
but Test still stored the full prompt on the generation attempt and published HTML revision 3.

## Master prompt still on the artifact (unchanged)

Message id: cmskbzjeu0007jl04uz3pwre3 · 2026-08-08T12:09:32.934Z
Length: 6681 chars (older research-note template).

## Test prompt (Will Durant rewrite)

# Editable article design

This document seeks to answer the question "Why should I care about this subject?" as succinctly and enjoyably andas possible. So you are building an easy-to-scan article of a public person, that is filled with both wisdom and useful insight.

---

## Voice

- Please adopt the voice, style, and approach of Will Durant, which is to say, this subject is niche so how do we make it relevant to anyone who might read this? The subject must be explained and understood from the universals and larger patterns that everyone can relate to. So, please find and explicate the macro from the micro, how is this subject an expression of the zietgeist and how are they contributing to our shared history?

---

## Content structure

### 1. Header (opening lockup — shared across Wvrld objects)

Every Wvrld object opens the same way at the **top left**. Leave roughly 80–100px of open space, then:

1. Quiet eyebrow: `Research note · [Month Year]` (small, muted)
2. **Display title** — subject name as large type:
   `font-size: clamp(34px, 6vw, 64px); font-weight: 650; letter-spacing: -0.04em; line-height: 1.02;`
   Keep a short name near `max-width: 18ch` when it fits.
3. One plain descriptive line beneath 

### 2. Paragraph synthesis

- Write **two paragraphs** that explains why anyone might find this subject interesting at a high level. What have they done, and how does it relate to the broader contex? Assume a broad audience of a niche subject and therefore the need to tie the subject into universals.

### 3. Top Five

- A compact bulleted grid of Top 5 things worth knowing about the subject, broad patterns or specific events.
- Numbered list, where each list item is a small feature. Each item gets a big number headline, like a countdown.

### 4. Quotes

- A compact bulleted grid of sourced, real quotations **about the subject** 
- Include only quotes that can be sourced, and include that source.

### 5. Work

- A compact anthology/grid of the subject’s output: major works, projects, books, albums, essays, companies, performances, inventions, archives, or other relevant bodies of work.
- Each item: Title, date when verified, and one short descriptive line, link.
- Treat this as an inventory, not prose.

### 6. Gallery (only when relevant images exist)

- Tight visual grid of images that clearly depict the subject or their work.
- If no relevant images were found, skip this section entirely — no placeholder, no disclaimer, no audit of rejected files.
- If possible use the system's Gallery prompt for this.

### 7. Sources & Notes

- mini list of all the sources from which content was derived.
- Include research date, model used, tokens spent, scope limits, inference policy, quote policy, image/fair-use note, and no-doxxing note when relevant.
- Both final sections should feel like quiet scholarly apparatus—small and low-emphasis, closer to useful noise than featured reading.

---

## Subject and maker intent

frank barron please
