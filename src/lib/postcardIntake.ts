/**
 * Postcard intake — one cheap structured-extraction call that slices a chaotic
 * single-input note into the Postcard's editor slots (title / comment /
 * background art direction / motion / theme colors) BEFORE the deterministic
 * build runs.
 *
 * The model never sees or emits URLs: packed links are extracted from the raw
 * note with regex (already perfect) and re-appended verbatim, so links can
 * never be lost or hallucinated. The output is serialized as the exact labeled
 * intent lines (`title:` / `description:` / `background:` / `textColor:` …)
 * that `titleFromMakerNote`, `descriptionFromMakerNote`,
 * `extractPostcardThemeFromIntent`, and the editor round-trip already parse —
 * so a failed or skipped intake falls back to today's regex heuristics with
 * zero behavior change.
 */

import type { CuratedModel } from '@/lib/ai/curatedModels'
import { POSTCARD_DESCRIPTION_MAX } from '@/lib/artifacts'
import { wantsPostcardKenBurns } from '@/lib/postcardDocument'
import { sanitizePostcardColor } from '@/lib/postcardTheme'

export type PostcardIntakeFields = {
  title: string
  description: string
  /** Cover-image art direction only — never commentary. */
  background: string
  /** The maker's own motion/animation words ("slow ken burns"), verbatim. */
  motion: string
  textColor: string
  titleColor: string
  cardColor: string
  buttonColor: string
}

const URL_PATTERN = /https?:\/\/[^\s"'<>)\]]+/gi

/** Any labeled field line means the intent is already structured (editor save). */
const ALREADY_STRUCTURED =
  /^\s*(?:[-*]\s*)?(?:title|titleStyle|description|instruction|image|cover|photo|picture|background|signature|textColor|titleColor|pageBackground|cardColor|buttonColor)\s*:/im

/**
 * Run intake only when there is real unlabeled prose to disambiguate.
 * Editor-serialized intents and bare link dumps skip the call entirely.
 */
export function shouldRunPostcardIntake(intent: string): boolean {
  const text = (intent || '').trim()
  if (!text) return false
  if (ALREADY_STRUCTURED.test(text)) return false
  const prose = text.replace(URL_PATTERN, ' ').replace(/\s+/g, ' ').trim()
  return prose.length >= 12
}

export function postcardIntakeSystemPrompt(): string {
  return [
    'You sort one messy human note into the fields of a Postcard — a small card that packs web links, with a headline on the front and a short personal note on the back.',
    'Return JSON only, exactly this shape (every key present, "" when the note gives nothing for it):',
    '{ "title": "", "description": "", "background": "", "motion": "", "textColor": "", "titleColor": "", "cardColor": "", "buttonColor": "" }',
    '',
    'Field rules:',
    '- title: the short headline for the card front, in the maker\'s own words (max 80 chars). A name they gave ("call it Weekend Reads") or the obvious short label in the note. Never invent a poetic title; if nothing reads as a title, "".',
    '- description: the maker\'s personal commentary or note for the back, verbatim or lightly cleaned (max 140 chars). Their voice, their words. Never instructions about colors, images, animation, or layout. "" if none.',
    '- background: visual art direction for the cover image — a scene, style, or mood to DEPICT ("misty pines at dusk, film grain"). Only when the maker describes or asks for imagery. Instructions like "change the cover to something moodier" belong here too. Never commentary, never colors that belong to a surface below.',
    '- motion: the maker\'s exact animation words if they ask for movement ("slow ken burns", "fast pan and zoom"). "" otherwise.',
    '- Colors, as hex values you map from their words ("butter yellow" → "#f5d76e"). Only fill a color the maker actually asked for, on the surface they meant:',
    '  - textColor: all card copy. titleColor: the front headline only.',
    '  - cardColor: the card stock itself. buttonColor: the OPEN button / highlight pill.',
    '  - The page behind the card is not customizable — if the maker asks to color the page, drop that ask (do not move it onto another surface).',
    '  - A general vibe ("make it feel warm") with no surface named: leave colors "" — put mood words in background only if they read as imagery.',
    '',
    'Hard rules:',
    '- Never put a URL in any field.',
    '- Never invent content the maker did not write. Never paraphrase into marketing copy.',
    '- Every word of the note should land in exactly one field or be dropped as filler ("umm", "anyway", "here you go").',
    '',
    'Examples:',
    'NOTE: "ok here are the plant links weird plant intelligence stuff I keep thinking about... card stock in deep forest green, cover should be a glowing mushroom macro shot. call it Green Thoughts"',
    '→ { "title": "Green Thoughts", "description": "weird plant intelligence stuff I keep thinking about", "background": "a glowing mushroom macro shot", "motion": "", "textColor": "", "titleColor": "", "cardColor": "#1d3b2a", "buttonColor": "" }',
    '',
    'NOTE: "sunday jazz for cooking. slow pan and zoom on the cover please, open button in tomato red"',
    '→ { "title": "sunday jazz for cooking", "description": "", "background": "", "motion": "slow pan and zoom", "textColor": "", "titleColor": "", "cardColor": "", "buttonColor": "#e94f37" }',
    '',
    'NOTE: "stuff my sister sent me that actually made me laugh, she has the worst best taste"',
    '→ { "title": "stuff my sister sent me", "description": "she has the worst best taste", "background": "", "motion": "", "textColor": "", "titleColor": "", "cardColor": "", "buttonColor": "" }',
  ].join('\n')
}

function cleanLine(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  const text = value
    .replace(URL_PATTERN, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length <= max) return text
  return text.slice(0, max).replace(/\s+\S*$/, '').trim() || text.slice(0, max).trim()
}

/** Validate the model's JSON — bad shapes and non-hex colors become "". */
export function parsePostcardIntakeResponse(raw: string): PostcardIntakeFields | null {
  const text = (raw || '').trim()
  const fenced = text.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i)
  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(fenced?.[1] || text) as Record<string, unknown>
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const motion = cleanLine(parsed.motion, 60)
  return {
    title: cleanLine(parsed.title, 80),
    description: cleanLine(parsed.description, POSTCARD_DESCRIPTION_MAX),
    background: cleanLine(parsed.background, 300),
    // Only keep motion the animation pipeline actually recognizes.
    motion: motion && wantsPostcardKenBurns(motion) ? motion : '',
    textColor: sanitizePostcardColor(typeof parsed.textColor === 'string' ? parsed.textColor : ''),
    titleColor: sanitizePostcardColor(typeof parsed.titleColor === 'string' ? parsed.titleColor : ''),
    cardColor: sanitizePostcardColor(typeof parsed.cardColor === 'string' ? parsed.cardColor : ''),
    buttonColor: sanitizePostcardColor(typeof parsed.buttonColor === 'string' ? parsed.buttonColor : ''),
  }
}

/**
 * Labeled intent the deterministic pipeline already parses, with every URL
 * from the raw note re-appended verbatim (order preserved — the last image
 * URL stays the cover pick). Motion words ride the background line, which is
 * where the editor keeps them and where the ken-burns scan finds them.
 */
export function serializePostcardIntake(
  fields: PostcardIntakeFields,
  originalIntent: string,
): string {
  const urls = (originalIntent || '').match(URL_PATTERN) || []
  const backgroundLine = [fields.background, fields.motion].filter(Boolean).join(' — ')
  return [
    fields.title ? `title: ${fields.title}` : '',
    fields.description ? `description: ${fields.description}` : '',
    backgroundLine ? `background: ${backgroundLine}` : '',
    fields.textColor ? `textColor: ${fields.textColor}` : '',
    fields.titleColor ? `titleColor: ${fields.titleColor}` : '',
    fields.cardColor ? `cardColor: ${fields.cardColor}` : '',
    fields.buttonColor ? `buttonColor: ${fields.buttonColor}` : '',
    urls.join('\n'),
  ].filter(Boolean).join('\n')
}

/**
 * The intake call. Returns the normalized labeled intent, or null on any
 * failure — the caller keeps the raw note and today's regex slicing applies.
 * Gateway is imported lazily: it is `server-only`, and the pure helpers above
 * must stay importable in unit tests.
 */
export async function runPostcardIntake(input: {
  intent: string
  model: CuratedModel
  userId: string
}): Promise<string | null> {
  try {
    const { generateAI } = await import('@/lib/ai/gateway')
    const generated = await generateAI({
      provider: input.model.provider,
      model: input.model.id,
      responseFormat: 'json',
      capabilities: ['text', 'json'],
      maxOutputTokens: 500,
      timeoutMs: 20_000,
      credential: { userId: input.userId },
      messages: [
        { role: 'system', content: postcardIntakeSystemPrompt() },
        { role: 'user', content: `NOTE:\n${input.intent.slice(0, 8_000)}` },
      ],
    })
    const fields = parsePostcardIntakeResponse(generated.text)
    if (!fields) return null
    // A note with prose that produced no slots at all is a parse miss —
    // better to fall back than to erase the maker's words.
    if (
      !fields.title && !fields.description && !fields.background && !fields.motion
      && !fields.textColor && !fields.titleColor
      && !fields.cardColor && !fields.buttonColor
    ) {
      return null
    }
    return serializePostcardIntake(fields, input.intent)
  } catch {
    return null
  }
}
