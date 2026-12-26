/**
 * Image intake — the picture-sourcing twin of quoteIntake. One structured
 * vision call that looks at a posted image and identifies its origin
 * (creator / work / kind / year) BEFORE the deterministic attribution
 * upsert runs. Same two jobs:
 *
 *  1. PARSE — read any attribution the poster typed in the caption
 *     ("Migrant Mother — Dorothea Lange, 1936").
 *  2. RESEARCH — when attribution is missing, recognize the image from
 *     knowledge (famous paintings, photographs, film stills, album covers)
 *     under the same research-integrity canon: never invent creators,
 *     titles, or years. Blank beats wrong.
 *
 * Mechanical safeguards, in the spirit of quoteIntake:
 *  - The image URL never passes through the model's output — the model only
 *    returns attribution fields; the posted picture is stored verbatim.
 *  - The caption is never rewritten: intake fills attribution fields only.
 *  - Attribution comes back tagged "stated" (from the caption) or
 *    "recognized" (identified); an unrecognized picture returns "" and
 *    ships unattributed rather than guessed.
 *  - Any failure returns null and the picture posts without attribution.
 */

import type { CuratedModel } from '@/lib/ai/curatedModels'
import { CURATED_MODELS } from '@/lib/ai/curatedModels'
import { QUOTE_CITATION_MAX, ATTRIBUTION_MAX, QUOTE_WORK_KINDS, OLDE_YEAR_MAX, formatOldeYear, parseOldeYear } from '@/lib/oldeTechShared'

export type ImageIntakeFields = {
  authorName: string
  workTitle: string
  workKind: string
  workYear: string
  citation: string
  /** Where the attribution came from: the poster's caption, or recognition. */
  attribution: 'stated' | 'recognized' | ''
}

/**
 * Run intake whenever a picture arrives with attribution gaps — unlike text,
 * an image is always worth a look (there is no "too short to research").
 */
export function shouldRunImageIntake(input: {
  imageUrl: string
  authorName?: string
  workTitle?: string
  workYear?: string
}): boolean {
  if (!input.imageUrl?.trim()) return false
  return !input.authorName?.trim() || !input.workTitle?.trim() || !input.workYear?.trim()
}

export function imageIntakeSystemPrompt(): string {
  return [
    'You are the print-room curator for a commonplace book — a shared library where members also post pictures: paintings, photographs, illustrations, sculptures, film stills, album covers. Your job is to identify each picture\'s ORIGIN so it can be filed under its real creator and work.',
    'You receive one posted IMAGE, possibly a CAPTION the poster wrote, and, when the poster filled them in, KNOWN fields. Return JSON only, exactly this shape (every key present, "" when there is nothing true to put in it):',
    '{ "authorName": "", "workTitle": "", "workKind": "", "workYear": "", "citation": "", "attribution": "" }',
    '',
    'Job 1 — PARSE the caption:',
    '- If the caption states the picture\'s creator, title, or year, carry those into the fields and set attribution: "stated". The poster\'s stated source is their claim — carry it even if you disagree. Never rewrite the caption itself; you only return attribution fields.',
    '',
    'Job 2 — RESEARCH the gaps (only fields still empty after parsing):',
    '- Look at the image. If you recognize it as a specific known work and are highly confident, fill authorName (the creator: painter, photographer, sculptor, director…), workTitle (the work\'s proper title), workKind, workYear, and set attribution: "recognized".',
    '- Ancient works still get a year ("480 BC", "167"). Do not leave a well-known BC date blank.',
    '- If you only recognize the creator\'s hand but not the specific work, fill authorName alone. A correct creator with no title beats a guessed title.',
    '- authorName is the CREATOR of the picture, not its subject. A portrait of Lincoln is not "by" Lincoln.',
    '',
    'When a web search tool is available, use it to VERIFY before you attribute: describe the image precisely and confirm the work exists under that creator and title, and that the attribution is not a known misattribution. If you already know the work with certainty, answer without searching. If searches come up empty or ambiguous, the correct answer is blank fields — never a plausible one.',
    '',
    'Research integrity — HARD RULES:',
    '- Never invent creators, titles, or years. Never guess. You cannot browse the image\'s original webpage — you only see the picture itself — so honesty about uncertainty is everything.',
    '- Most pictures on the internet are NOT identifiable works: personal photos, memes, screenshots, stock imagery. Those ship unattributed — every field "" — and that is the correct answer, not a failure.',
    '- Wanting a year is never a reason to fabricate one. workYear only when you are certain of the year for that specific work; otherwise "". Same for every field: blank beats wrong.',
    '- "Looks like" is not attribution. A painting in Monet\'s style is not a Monet. Only attribute works you specifically recognize or verified.',
    '- Do not "improve" a stated attribution with researched additions unless certain; a stated creator with an invented year is worse than a stated creator alone.',
    `- workKind: one of ${QUOTE_WORK_KINDS.join(', ')} — for pictures usually painting, photograph, sculpture, illustration, or film (for a still) — only when certain, else "".`,
    '- citation: a locating detail the poster gave ("MoMA", "cover of Vogue, July 1950") or one you know for certain ("detail"). Never a URL, never padding.',
    '- attribution: "stated" when the caption/KNOWN fields carried it, "recognized" when you identified it, "" when the picture ships unattributed.',
    '',
    'Examples:',
    'IMAGE: [a black-and-white photograph of a weathered mother with children] CAPTION: ""',
    '→ { "authorName": "Dorothea Lange", "workTitle": "Migrant Mother", "workKind": "photograph", "workYear": "1936", "citation": "", "attribution": "recognized" }',
    '',
    'IMAGE: [an oil seascape with an orange sun] CAPTION: "Monet, Impression Sunrise"',
    '→ { "authorName": "Claude Monet", "workTitle": "Impression, Sunrise", "workKind": "painting", "workYear": "1872", "citation": "", "attribution": "stated" }',
    '(The year is a certain, researched completion of a stated source.)',
    '',
    'IMAGE: [a snapshot of someone\'s garden] CAPTION: "tomatoes finally came in"',
    '→ { "authorName": "", "workTitle": "", "workKind": "", "workYear": "", "citation": "", "attribution": "" }',
    '(A personal photo: ships unattributed. Never attribute it to someone plausible.)',
    '',
    'IMAGE: [a moody impressionist harbor scene you do not specifically recognize] CAPTION: ""',
    '→ { "authorName": "", "workTitle": "", "workKind": "", "workYear": "", "citation": "", "attribution": "" }',
    '(In the style of a school is not a recognition. Blank beats wrong.)',
  ].join('\n')
}

function line(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, max)
}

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

/**
 * Validate the model's JSON with the same gating as quote intake: no claimed
 * attribution channel → no fields; a work requires a creator; kinds and
 * years must be real.
 */
export function parseImageIntakeResponse(raw: string): ImageIntakeFields | null {
  const parsed = extractJsonObject(raw)
  if (!parsed) return null

  const attributionRaw = typeof parsed.attribution === 'string' ? parsed.attribution : ''
  const attribution =
    attributionRaw === 'stated' || attributionRaw === 'recognized' ? attributionRaw : ''

  let authorName = line(parsed.authorName, ATTRIBUTION_MAX)
  let workTitle = line(parsed.workTitle, ATTRIBUTION_MAX)
  let workKindRaw = line(parsed.workKind, 24).toLowerCase()
  let workYear = line(parsed.workYear, OLDE_YEAR_MAX)
  let citation = line(parsed.citation, QUOTE_CITATION_MAX)

  if (!attribution) {
    authorName = ''
    workTitle = ''
    workKindRaw = ''
    workYear = ''
  }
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
 * typed wins verbatim; intake fills only the blanks. The caption is never
 * touched.
 */
export function mergeImageIntake(
  posted: {
    authorName: string
    workTitle: string
    workKind: string
    workYear: string
    citation: string
  },
  intake: ImageIntakeFields,
) {
  return {
    authorName: posted.authorName || intake.authorName,
    workTitle: posted.workTitle || intake.workTitle,
    workKind: posted.workKind || intake.workKind,
    workYear: posted.workYear || intake.workYear,
    citation: posted.citation || intake.citation,
  }
}

/** Recognizing pictures is a knowledge-heavy vision task — Sonnet first. */
export function pickImageIntakeModel(): CuratedModel | null {
  const order = ['claude-sonnet-4-6', 'gpt-4.1', 'gpt-4.1-mini']
  for (const id of order) {
    const model = CURATED_MODELS.find(item => item.id === id)
    if (model) return model
  }
  return CURATED_MODELS[0] || null
}

/**
 * The intake call. Returns validated fields, or null on any failure — the
 * caller posts the picture unattributed. Gateway is imported lazily: it is
 * `server-only`, and the pure helpers above must stay importable in tests.
 */
export async function runImageIntake(input: {
  imageUrl: string
  caption?: string
  authorName?: string
  workTitle?: string
  userId: string
}): Promise<ImageIntakeFields | null> {
  const model = pickImageIntakeModel()
  if (!model) return null
  try {
    const { generateAI } = await import('@/lib/ai/gateway')
    const known = [
      input.authorName?.trim() ? `authorName: ${input.authorName.trim()}` : '',
      input.workTitle?.trim() ? `workTitle: ${input.workTitle.trim()}` : '',
    ].filter(Boolean).join('\n')
    const caption = (input.caption || '').trim()
    const generated = await generateAI({
      provider: model.provider,
      model: model.id,
      responseFormat: 'json',
      // web-search is model-optional: sure recognitions answer from knowledge
      // (fast), doubtful ones get verified before they enter the record.
      capabilities: ['text', 'json', 'vision', 'web-search'],
      webSearchMaxUses: 4,
      maxOutputTokens: 1_200,
      timeoutMs: 45_000,
      credential: { userId: input.userId },
      messages: [
        { role: 'system', content: imageIntakeSystemPrompt() },
        {
          role: 'user',
          content: [
            'IMAGE: attached.',
            caption ? `CAPTION:\n${caption.slice(0, 2_000)}` : 'CAPTION: (none)',
            known ? `KNOWN:\n${known}` : '',
          ].filter(Boolean).join('\n\n'),
          imageUrls: [input.imageUrl],
        },
      ],
    })
    return parseImageIntakeResponse(generated.text)
  } catch {
    return null
  }
}
