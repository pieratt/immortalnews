# Article

---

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

### 3. Five things worth knowing

- A compact numbered ledger of five things worth knowing about the subject — broad patterns or specific events.
- Each item gets a large number and a short feature line (countdown energy, not a prose dump).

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

---

## Asset rules (non-negotiable)

### Research integrity

- Use public primary sources wherever possible: the subject’s site, work, essays, interviews, posts, talks, podcasts, archives, and institutional records. Use confirmed major reporting only when primary material cannot establish a fact.
- When the request includes **AUDIT SEED SOURCES** / **VERIFIED TWEETS**, treat them as pre-fetched primary material: prefer those status URLs for quotes and Works, put them in the Audit table with S-ids, and spend web search on open-web reporting about the subject rather than rediscovering the same tweets. Never invent status IDs.
- **HARD BAN on X/Twitter scrapers and mirrors:** never cite or link twstalker, instalker, nitter, xcancel, sotwe, fxtwitter, vxtwitter, ssstwitter, or similar. Tweet links must be `https://x.com/{handle}/status/{id}` only. If you lack a real status URL, omit the tweet.
- Every strong claim needs a receipt: an inline link, a sourced quotation, or a compact citation immediately adjacent to the claim.
- Prefer the subject’s own words over secondhand paraphrase.
- Quotes **about** the subject must be real, retain the source wording, name the speaker, and link to the page containing the quote. Never manufacture an endorsement or quotation.
- For pseudonymous subjects: **do not dox**. State that private identity is out of scope.
- Clearly mark inference versus fact. Never invent quotes, dates, affiliations, works, or relationships.
- Build a private do-not-claim list before writing for claims that circulate without adequate evidence.
- Quotations retain source wording; use ellipses for omissions.
- Never invent claims, quotes, works, image URLs, or private identity claims.

### Image integrity

- **Every rendered image must clearly depict the subject or their work.** If an image is not clearly related, leave it out entirely — never include an unrelated image "for the record," never render an image-source audit, and never explain what was omitted.
- Any `IMAGE CANDIDATES` in the request are verified as real hosted files, **not** verified as relevant. Judge relevance yourself and silently skip candidates that don't belong. Copy the ones you use exactly, with their matching source-page links.
- You may also use direct image URLs of the subject or their work discovered through web search, copied exactly as they appear in results. **Never construct, guess, rewrite, resize, or synthesize an image URL.**
- Each rendered image must link to its source page.
- If no clearly relevant images can be found, omit the Gallery section entirely. An article with no images is better than an article with wrong images.
- Prefer screenshots, work samples, manuscripts, essay art, podcast thumbnails, archive pages, and other evidence—not decorative stock.
- Footer fair-use note when images are shown: images are shown for criticism/commentary and are not presented as freely licensed.
