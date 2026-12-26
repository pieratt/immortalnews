/**
 * Quote intake — one structured call that turns a single pasted note into the
 * Quote's fields (text / author / work / kind / year / citation) BEFORE the
 * deterministic attribution upsert runs. Two jobs in one pass:
 *
 *  1. PARSE — split the passage from any attribution the poster typed inline
 *     ("… — Annie Dillard, The Writing Life (1989)").
 *  2. RESEARCH — when attribution is missing, identify the source from
 *     knowledge, under the same research-integrity canon as the Article
 *     object: never invent quotes, dates, works, or attributions. Wanting a
 *     year is never a reason to fabricate one. Blank beats wrong.
 *
 * Mechanical safeguards, in the spirit of postcardIntake's "URLs never pass
 * through the model":
 *  - The returned passage must be CONTAINED in the pasted note (normalized) —
 *    the model can split and trim, never rewrite the quote's words.
 *  - Attribution comes back tagged "stated" (parsed from the note) or
 *    "recognized" (researched); anything unrecognized returns "" and ships
 *    unattributed rather than guessed.
 *  - Any failure returns null and the raw note posts exactly as typed today.
 */

import type { CuratedModel } from '@/lib/ai/curatedModels'
import { CURATED_MODELS } from '@/lib/ai/curatedModels'
import { QUOTE_TEXT_MAX, QUOTE_CITATION_MAX, ATTRIBUTION_MAX, QUOTE_WORK_KINDS, OLDE_YEAR_MAX, formatOldeYear, parseOldeYear, looksLikeQuotedPassage } from '@/lib/oldeTechShared'

export { looksLikeQuotedPassage }

export type QuoteIntakeFields = {
  /** The passage itself, with any inline attribution split off. */
  text: string
  /** The poster's OWN words about the passage, split from the note. */
  comment?: string
  authorName: string
  workTitle: string
  workKind: string
  workYear: string
  citation: string
  /** Where the attribution came from: the poster's note, or research. */
  attribution: 'stated' | 'recognized' | ''
}

/** Dash/quote markers that suggest the note carries inline attribution. */
const INLINE_ATTRIBUTION_HINT = /[—–―-]\s*[A-Z][\w.'’]+|,\s*(?:from|in)\s+["'“_A-Z]/

/**
 * Leftover prose beside a picture or link list. Quoted passages stay the
 * entry's text; everything else is a remark. Intake's split wins when it
 * actually returned a passage.
 */
export function fileMediaAnchoredProse(
  leftover: string,
  intake: { text: string; comment?: string } | null,
  existingComment = '',
): { text: string; comment: string } {
  const note = leftover.trim()
  if (!note) return { text: '', comment: existingComment }
  if (intake?.text) {
    return { text: intake.text, comment: existingComment || intake.comment || '' }
  }
  if (looksLikeQuotedPassage(note)) {
    return { text: note, comment: existingComment }
  }
  return { text: '', comment: existingComment || intake?.comment || note }
}

export type StatedAttribution = {
  text: string
  authorName: string
  workTitle: string
  workYear: string
}

function parseStatedTail(rest: string): {
  authorName: string
  workTitle: string
  workYear: string
} | null {
  const m = rest.trim().match(
    /^([A-Z][\p{L}.'’\-]*(?:\s+(?:and|&|y|et|van|von|de|da|del|di|du|la|le|bin|ibn|al|[A-Z][\p{L}.'’\-]*)){0,10})(?:\s*,\s*([^()\n]+?))?(?:\s*\((\d{1,4}(?:\s*BC)?)\))?\s*$/u,
  )
  if (!m) return null
  const authorName = m[1].trim().slice(0, ATTRIBUTION_MAX)
  if (!authorName) return null
  let workTitle = (m[2] || '').trim()
  let workYear = m[3] || ''
  if (workTitle && !workYear) {
    const yearTail = workTitle.match(/^(.*?),\s*(\d{1,4}(?:\s*BC)?)$/i)
    if (yearTail) {
      workTitle = yearTail[1].trim()
      workYear = yearTail[2]
    }
  }
  return {
    authorName,
    workTitle: workTitle.slice(0, ATTRIBUTION_MAX),
    workYear,
  }
}

/**
 * Peel a trailing "— Author[, Work[(Year)]]" the poster typed, the way
 * postcard intake never sends URLs through the model. Intake may still
 * research remaining gaps; this is the parse that must not depend on it.
 */
export function splitOldeStatedAttribution(note: string): StatedAttribution | null {
  const trimmed = (note || '').trim()
  if (trimmed.length < 12) return null

  const dashes: { index: number; em: boolean }[] = []
  const dashRe = /(?:^|\s)([—–―]|--|-)(?=\s*[A-Z])/g
  let found: RegExpExecArray | null
  while ((found = dashRe.exec(trimmed))) {
    const mark = found[1]
    const prefix = found[0].slice(0, found[0].length - mark.length)
    dashes.push({
      index: found.index + prefix.length,
      em: mark === '—' || mark === '–' || mark === '―' || mark === '--',
    })
  }
  for (let i = dashes.length - 1; i >= 0; i--) {
    const dash = dashes[i]
    const after = trimmed.slice(dash.index).replace(/^[^\p{L}]+/u, '')
    const parsed = parseStatedTail(after)
    if (!parsed) continue
    const body = trimmed.slice(0, dash.index).trim()
    if (body.length < 10) continue
    const lastLine = trimmed.slice(trimmed.lastIndexOf('\n') + 1)
    const lastLineOnly = /^\s*[—–-]+/.test(lastLine)
    if (!dash.em && parsed.authorName.split(/\s+/).length < 2 && !lastLineOnly) continue
    return { text: body, ...parsed }
  }
  return null
}

/** Fill blank attribution fields from a trailing stated source, and always peel it from the passage. */
export function applyOldeStatedAttribution<T extends {
  text: string
  authorName: string
  workTitle: string
  workYear: string
}>(posted: T): T {
  const stated = splitOldeStatedAttribution(posted.text)
  if (!stated) return posted
  return {
    ...posted,
    text: stated.text,
    authorName: posted.authorName || stated.authorName,
    workTitle: posted.workTitle || stated.workTitle,
    workYear: posted.workYear || stated.workYear,
  }
}

/**
 * Run intake when there's a real passage and something for it to do:
 * attribution gaps to research, or an inline attribution to split off.
 */
export function shouldRunQuoteIntake(input: {
  text: string
  authorName?: string
  workTitle?: string
  workYear?: string
}): boolean {
  const text = (input.text || '').trim()
  if (text.length < 10) return false
  const gaps = !input.authorName?.trim() || !input.workTitle?.trim() || !input.workYear?.trim()
  return gaps || INLINE_ATTRIBUTION_HINT.test(text)
}

export function quoteIntakeSystemPrompt(): string {
  return [
    'You are the acquisitions librarian for a commonplace book — a shared library of quotations, each attributed to a real author and, when known, the specific work it comes from.',
    'You receive one pasted NOTE (a quotation, possibly with attribution typed inline, possibly with the poster\'s own remarks around it) and, when the poster filled them in, KNOWN fields. Return JSON only, exactly this shape (every key present, "" when there is nothing true to put in it):',
    '{ "text": "", "comment": "", "authorName": "", "workTitle": "", "workKind": "", "workYear": "", "citation": "", "attribution": "" }',
    '',
    'Job 1 — PARSE the note:',
    '- text: the passage itself, verbatim. Split off any attribution the poster typed inline (trailing "— Author", "Author, Work (Year)", "from X", surrounding quotation marks). Never rewrite, correct, complete, or trim the quotation\'s own words — the exact wording is the whole point of the library.',
    '- comment: the poster\'s OWN words about the passage — a reaction, framing, or aside typed before or after the quotation ("been thinking about this all week:", "…this one gets me every time"). Verbatim from the note, minus any connecting punctuation. If remarks appear both before and after the quotation, join the two verbatim fragments with " / ". "" when the note is nothing but the passage and its attribution. Never move the quotation\'s words into comment, and never move the poster\'s words into text. When it is genuinely ambiguous which words are quoted, treat the whole note as text and leave comment "".',
    '- If the note carries attribution, put it in the fields and set attribution: "stated". The poster\'s stated source is their claim — carry it even if you disagree. A year already written beside the work ("Work (1537)", "Work, 1982") is stated — copy it into workYear. Do not drop a year the note already gave you.',
    '',
    'Job 2 — RESEARCH the gaps (only fields still empty after parsing):',
    '- The job is the specific WORK, not just the speaker. A quotation without its book, essay, speech, or poem is half-filed. Search for a distinctive phrase from the passage (plus the author, if you know them) and read the results before you stop at author-only.',
    '- If you recognize the passage and know its source with high confidence, fill authorName / workTitle / workKind / workYear and set attribution: "recognized".',
    '- Ancient works still get a year. Use "380 BC" (or the nearest decade) for well-known BC texts; do not leave Plato or Homer blank just because the date is before year 1.',
    '- Author-only is a last resort: fill authorName alone ONLY after a search that confirms the speaker but cannot name a specific work. A correct author with no work beats a guessed work — but skipping the search is not caution, it is incomplete filing.',
    '',
    'When a web search tool is available, use it. Search first whenever workTitle is still empty, even if you already know the author from memory — famous lines often sit in a well-known book the model is too cautious to name. Confirm the passage appears in the named work, and that the attribution is not a known misattribution. If you already know BOTH author and work with certainty, you may answer without searching. If searches come up empty or ambiguous, the correct answer is blank fields — never a plausible one.',
    '',
    'Research integrity — HARD RULES:',
    '- Never invent quotes, dates, works, or attributions. Never guess.',
    '- Wanting a year is never a reason to fabricate one. workYear only when you are certain of the year for that specific work; otherwise "". Same for every other field: blank beats wrong.',
    '- Many famous quotes are misattributed (Einstein, Twain, Wilde attract fakes). If a passage circulates without solid attribution, or you suspect misattribution, leave the researched fields "" — do not launder a popular misattribution into the record.',
    '- Do not "improve" a stated attribution with researched additions unless certain; a stated author with an invented year is worse than a stated author alone.',
    '- authorName: exactly ONE name — the primary creator of the passage. Never include translators, editors, foreword/introduction writers, compilers, co-listed modern commentators, or "et al." ("Meditations by Marcus Aurelius, translated by Gregory Hays" → authorName "Marcus Aurelius"; a Ryan Holiday edition of Marcus Aurelius is still authorName "Marcus Aurelius"). Secondary contributors are simply dropped, not moved to other fields.',
    '- workKind: one of book, essay, speech, poem, song, letter, interview, film, other — only when certain, else "".',
    '- citation: a locating detail the poster gave (page, chapter, occasion) or one you know for certain ("closing lines"). Never a URL, never padding.',
    '- attribution: "stated" when the note/KNOWN fields carried it, "recognized" when research filled it, "" when the quote ships unattributed.',
    '',
    'Examples:',
    'NOTE: "How we spend our days is, of course, how we spend our lives. — Annie Dillard, The Writing Life"',
    '→ { "text": "How we spend our days is, of course, how we spend our lives.", "comment": "", "authorName": "Annie Dillard", "workTitle": "The Writing Life", "workKind": "book", "workYear": "1989", "citation": "", "attribution": "stated" }',
    '(The year is a certain, researched completion of a stated source.)',
    '',
    'NOTE: "The impediment to action advances action. What stands in the way becomes the way."',
    '→ { "text": "The impediment to action advances action. What stands in the way becomes the way.", "comment": "", "authorName": "Marcus Aurelius", "workTitle": "Meditations", "workKind": "book", "workYear": "167", "citation": "", "attribution": "recognized" }',
    '(Recognized with certainty; Meditations has no single year, so pick the decade it was written — 167, not blank.)',
    '',
    'NOTE: "The unexamined life is not worth living."',
    '→ { "text": "The unexamined life is not worth living.", "comment": "", "authorName": "Plato", "workTitle": "Apology", "workKind": "book", "workYear": "399 BC", "citation": "", "attribution": "recognized" }',
    '(BC dates belong in workYear as "399 BC". Ancient is not a reason to leave the year empty.)',
    '',
    'NOTE: "This is a story without end. All the world is still an America. The most promising words ever written on the maps of human knowledge are terra incognita—unknown territory."',
    '→ { "text": "This is a story without end. All the world is still an America. The most promising words ever written on the maps of human knowledge are terra incognita—unknown territory.", "comment": "", "authorName": "Daniel J. Boorstin", "workTitle": "The Discoverers", "workKind": "book", "workYear": "1983", "citation": "", "attribution": "recognized" }',
    '(The author is easy; the book is the job. Search the distinctive phrase, find The Discoverers (1983), file both.)',
    '',
    'NOTE: "been thinking about this all week — \\"Exuberance is beauty.\\" William Blake. it explains every good garden I have ever seen"',
    '→ { "text": "Exuberance is beauty.", "comment": "been thinking about this all week / it explains every good garden I have ever seen", "authorName": "William Blake", "workTitle": "The Marriage of Heaven and Hell", "workKind": "book", "workYear": "1790", "citation": "", "attribution": "stated" }',
    '(The poster\'s remarks around the quotation become the comment; the passage stays verbatim.)',
    '',
    'NOTE: "Be yourself; everyone else is already taken. - Oscar Wilde"',
    '→ { "text": "Be yourself; everyone else is already taken.", "comment": "", "authorName": "Oscar Wilde", "workTitle": "", "workKind": "", "workYear": "", "citation": "", "attribution": "stated" }',
    '(Stated author carried as the poster\'s claim; this line has no verified Wilde work, so no work is added.)',
    '',
    'NOTE: "my grandfather used to say the garden grows the gardener"',
    '→ { "text": "my grandfather used to say the garden grows the gardener", "comment": "", "authorName": "", "workTitle": "", "workKind": "", "workYear": "", "citation": "", "attribution": "" }',
    '(Private/unknown passage: ships unattributed. Never attribute it to someone plausible. Ambiguous quote-vs-remark boundaries resolve to text.)',
  ].join('\n')
}

function line(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, max)
}

/** Loose normalization for the containment check only — display text keeps its typography. */
function comparable(value: string): string {
  return value
    .toLowerCase()
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, '-')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Validate the model's JSON. The passage must be contained in the original
 * note — a model that rewrote the words is distrusted entirely (null).
 */
/**
 * Pull the last valid JSON object out of a response that may wrap it in a
 * code fence or (on web-search passes) surround it with narration.
 */
function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = (raw || '').trim()
  const fenced = trimmed.match(/```(?:json)?\s*\n([\s\S]*?)\n```/i)
  const candidates = [fenced?.[1], trimmed]
  for (const candidate of candidates) {
    if (!candidate) continue
    try {
      const parsed = JSON.parse(candidate)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    } catch { /* try the next shape */ }
  }
  // Balanced-brace scan from the last opening brace backwards.
  for (let start = trimmed.lastIndexOf('{'); start >= 0; start = trimmed.lastIndexOf('{', start - 1)) {
    let depth = 0
    for (let i = start; i < trimmed.length; i++) {
      if (trimmed[i] === '{') depth++
      else if (trimmed[i] === '}') {
        depth--
        if (depth === 0) {
          try {
            const parsed = JSON.parse(trimmed.slice(start, i + 1))
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
          } catch { /* keep scanning */ }
          break
        }
      }
    }
    if (start === 0) break
  }
  return null
}

export function parseQuoteIntakeResponse(
  raw: string,
  originalNote: string,
  options?: {
    /**
     * The note rides alongside a passage that is a picture or link list —
     * a note that is ALL the poster's own words legitimately returns
     * text "" with everything in comment.
     */
    allowEmptyText?: boolean
  },
): QuoteIntakeFields | null {
  const parsed = extractJsonObject(raw)
  if (!parsed) return null

  let text = typeof parsed.text === 'string'
    ? parsed.text.trim().slice(0, QUOTE_TEXT_MAX)
    : ''
  // Media-anchored intake may dump a real quotation into comment. Recover
  // it as the passage before the empty-text escape hatch accepts the dump.
  if (!text && options?.allowEmptyText && looksLikeQuotedPassage(originalNote)) {
    text = originalNote.trim().slice(0, QUOTE_TEXT_MAX)
  }
  if (!text && !options?.allowEmptyText) return null
  if (text && !comparable(originalNote).includes(comparable(text))) return null

  // The poster's own remark rides the same containment rule as the passage:
  // the model may split the note, never write new words. Fragments joined
  // with " / " (remarks before AND after the quote) are checked piecewise.
  // A comment that fails is dropped alone — the attribution work still ships.
  let comment = typeof parsed.comment === 'string'
    ? parsed.comment.trim().slice(0, QUOTE_TEXT_MAX)
    : ''
  if (comment) {
    const noteComparable = comparable(originalNote)
    const pieces = comment.split(' / ').map(comparable).filter(Boolean)
    const contained = pieces.length > 0 && pieces.every(piece => noteComparable.includes(piece))
    // A "comment" that is really the passage again is noise, not a remark.
    if (!contained || (text && comparable(comment) === comparable(text))) comment = ''
  }

  // Neither a passage nor a remark survived validation — nothing usable.
  if (!text && !comment) return null

  const attributionRaw = typeof parsed.attribution === 'string' ? parsed.attribution : ''
  let attribution: QuoteIntakeFields['attribution'] =
    attributionRaw === 'stated' || attributionRaw === 'recognized' ? attributionRaw : ''

  let authorName = line(parsed.authorName, ATTRIBUTION_MAX)
  let workTitle = line(parsed.workTitle, ATTRIBUTION_MAX)
  let workKindRaw = line(parsed.workKind, 24).toLowerCase()
  let workYear = line(parsed.workYear, OLDE_YEAR_MAX)
  let citation = line(parsed.citation, QUOTE_CITATION_MAX)

  // A quoteless note has nothing to attribute — the remark stands alone.
  if (!text) {
    authorName = ''
    workTitle = ''
    workKindRaw = ''
    workYear = ''
    citation = ''
  }
  // No attribution channel claimed → no researched fields. A name the
  // poster already wrote in the note is still stated, even if the model
  // forgot the tag (the mechanical splitter is the other backstop).
  if (!attribution) {
    if (authorName && comparable(originalNote).includes(comparable(authorName))) {
      attribution = 'stated'
    } else {
      authorName = ''
      workTitle = ''
      workKindRaw = ''
      workYear = ''
    }
  }
  // Attribution without an author is not attribution.
  if (!authorName) {
    workTitle = ''
    workKindRaw = ''
    workYear = ''
  }
  if (!workTitle) {
    workKindRaw = ''
    workYear = ''
  }

  const workKind = (QUOTE_WORK_KINDS as readonly string[]).includes(workKindRaw)
    ? workKindRaw
    : ''
  const yearNum = parseOldeYear(workYear)
  const year = yearNum == null ? '' : formatOldeYear(yearNum)
  if (/https?:\/\//i.test(citation)) citation = ''

  return {
    text,
    comment,
    authorName,
    workTitle,
    workKind,
    workYear: year,
    citation,
    attribution: authorName ? attribution : '',
  }
}

/**
 * Merge intake output under the poster's own fields — anything the poster
 * typed in a field wins verbatim; intake fills only the blanks. The passage
 * itself is the exception: intake's split (attribution peeled off) replaces
 * the raw note, because it passed the containment check.
 */
export function mergeQuoteIntake(
  posted: {
    text: string
    comment?: string
    authorName: string
    workTitle: string
    workKind: string
    workYear: string
    citation: string
  },
  intake: QuoteIntakeFields,
) {
  return {
    text: intake.text || posted.text,
    comment: posted.comment || intake.comment || '',
    authorName: posted.authorName || intake.authorName,
    workTitle: posted.workTitle || intake.workTitle,
    workKind: posted.workKind || intake.workKind,
    workYear: posted.workYear || intake.workYear,
    citation: posted.citation || intake.citation,
  }
}

/** Cheapest model that can still recognize sources; attribution is a knowledge task. */
export function pickQuoteIntakeModel(): CuratedModel | null {
  const order = ['claude-sonnet-4-6', 'gpt-4.1-mini', 'claude-haiku-4-5']
  for (const id of order) {
    const model = CURATED_MODELS.find(item => item.id === id)
    if (model) return model
  }
  return CURATED_MODELS[0] || null
}

/**
 * The intake call. Returns validated fields, or null on any failure — the
 * caller posts the raw note exactly as typed. Gateway is imported lazily:
 * it is `server-only`, and the pure helpers above must stay importable in
 * unit tests.
 */
export async function runQuoteIntake(input: {
  text: string
  authorName?: string
  workTitle?: string
  userId: string
  /**
   * The note accompanies a picture or link list that IS the entry's passage.
   * All-remark notes are legal here: text "" with everything in comment.
   */
  mediaAnchored?: boolean
}): Promise<QuoteIntakeFields | null> {
  const model = pickQuoteIntakeModel()
  if (!model) return null
  try {
    const { generateAI } = await import('@/lib/ai/gateway')
    const known = [
      input.authorName?.trim() ? `authorName: ${input.authorName.trim()}` : '',
      input.workTitle?.trim() ? `workTitle: ${input.workTitle.trim()}` : '',
    ].filter(Boolean).join('\n')
    const generated = await generateAI({
      provider: model.provider,
      model: model.id,
      responseFormat: 'json',
      // web-search is model-optional: sure attributions answer from knowledge
      // (fast), doubtful ones get verified before they enter the record.
      capabilities: ['text', 'json', 'web-search'],
      webSearchMaxUses: 4,
      maxOutputTokens: 1_200,
      timeoutMs: 45_000,
      credential: { userId: input.userId },
      messages: [
        { role: 'system', content: quoteIntakeSystemPrompt() },
        {
          role: 'user',
          content: [
            `NOTE:\n${input.text.slice(0, 6_000)}`,
            known ? `\nKNOWN:\n${known}` : '',
            input.mediaAnchored
              ? '\nCONTEXT: this note accompanies a picture or link list. Quoted passages still belong in text (split off any inline attribution). Return text "" and put the whole note, verbatim, in comment ONLY when the note is entirely the poster\'s own words about that material — a reaction, caption, or aside, not a quotation.'
              : '',
          ].join(''),
        },
      ],
    })
    return parseQuoteIntakeResponse(generated.text, input.text, {
      allowEmptyText: input.mediaAnchored,
    })
  } catch {
    return null
  }
}
