/**
 * Object Prompt Test strategy: classify PROMPT.md deltas so small tweaks
 * revise the existing HTML (or restyle a gallery) instead of a full rebuild.
 *
 * Same idea as card-face classification in artifactCardGenerate.ts, but for
 * Surf / Primer / Moodboard / Sandbox object Prompt Tests.
 *
 * HTML X-ray Test uses planStructureHtmlTest — maker hand-edits should be
 * applied as-is, not sent through a full STRUCTURE-FIRST rewrite.
 */

import { generateAI } from '@/lib/ai/gateway'
import { CURATED_MODELS, type CuratedModel } from '@/lib/ai/curatedModels'
import { isCompleteHtmlDocument } from '@/lib/artifacts'

export type ObjectGenerateMode = 'surgical' | 'rebuild'

export type ObjectDeltaDecision = {
  mode: ObjectGenerateMode
  reason: string
  /** Short maker-facing note of what to change, when surgical. */
  changeSummary?: string
}

function normalizePrompt(value: string) {
  return value.replace(/\s+/g, ' ').trim()
}

/**
 * Fast local gates before spending a classifier call.
 * Returns a decision, or null when we should ask a small model.
 */
export function heuristicObjectDelta(input: {
  previousPrompt: string | null | undefined
  nextPrompt: string
  previousHtml: string | null | undefined
  forceRebuild?: boolean
}): ObjectDeltaDecision | null {
  const previous = normalizePrompt(input.previousPrompt || '')
  const next = normalizePrompt(input.nextPrompt || '')
  const hasHtml = Boolean(input.previousHtml?.trim() && /<\/html>/i.test(input.previousHtml || ''))

  if (input.forceRebuild) {
    return { mode: 'rebuild', reason: 'Maker asked for a full rebuild.' }
  }
  if (!hasHtml) {
    return { mode: 'rebuild', reason: 'No existing HTML to revise.' }
  }
  if (!previous) {
    return { mode: 'rebuild', reason: 'First object generation — no prior prompt to diff.' }
  }
  if (previous === next) {
    return {
      mode: 'surgical',
      reason: 'Prompt unchanged — refresh the current document only if needed.',
      changeSummary: 'Keep the current composition; only fix broken media or obvious bugs.',
    }
  }

  const prevLen = Math.max(previous.length, 1)
  const lengthRatio = next.length / prevLen
  if (lengthRatio > 2.2 || lengthRatio < 0.45 || Math.abs(next.length - previous.length) > 2_400) {
    return { mode: 'rebuild', reason: 'Prompt changed substantially.' }
  }

  return null
}

export type StructureHtmlPlan =
  | { action: 'accept'; reason: string }
  | { action: 'refill'; reason: string }

function countHttpUrls(html: string) {
  return (html.match(/https?:\/\//gi) || []).length
}

function htmlClassFingerprint(html: string) {
  const classes = new Set<string>()
  for (const match of html.matchAll(/\bclass=["']([^"']+)["']/gi)) {
    for (const token of match[1].split(/\s+/)) {
      if (token) classes.add(token)
    }
  }
  return classes
}

function titleFingerprint(html: string) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return (match?.[1] || '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
    .toLowerCase()
}

/** Same page family (shared classes / title) vs a swapped-in blank shell. */
export function sharesHtmlShell(previousHtml: string, nextHtml: string) {
  const prevTitle = titleFingerprint(previousHtml)
  const nextTitle = titleFingerprint(nextHtml)
  if (prevTitle && nextTitle && prevTitle === nextTitle) return true

  const prev = htmlClassFingerprint(previousHtml)
  const next = htmlClassFingerprint(nextHtml)
  if (!prev.size || !next.size) return false
  let overlap = 0
  for (const token of next) {
    if (prev.has(token)) overlap += 1
  }
  const denom = Math.min(prev.size, next.size)
  return denom > 0 && overlap / denom >= 0.45
}

/**
 * HTML X-ray Test: decide whether the maker's edited document should be
 * accepted as the draft (no model), or treated as a structure shell that
 * still needs a content refill.
 */
export function planStructureHtmlTest(input: {
  previousHtml: string | null | undefined
  structureHtml: string
  forceRebuild?: boolean
}): StructureHtmlPlan {
  const previous = (input.previousHtml || '').trim()
  const next = (input.structureHtml || '').trim()

  if (input.forceRebuild) {
    return { action: 'refill', reason: 'Maker asked for a full structure rebuild.' }
  }
  if (!isCompleteHtmlDocument(next)) {
    return { action: 'refill', reason: 'Structure HTML is incomplete.' }
  }
  if (!previous || !isCompleteHtmlDocument(previous)) {
    return { action: 'refill', reason: 'No prior document — fill the structure.' }
  }
  if (previous === next) {
    return { action: 'accept', reason: 'HTML unchanged.' }
  }

  const ratio = next.length / Math.max(previous.length, 1)
  const prevUrls = countHttpUrls(previous)
  const nextUrls = countHttpUrls(next)
  const urlRatio = prevUrls === 0 ? 1 : nextUrls / prevUrls
  const related = sharesHtmlShell(previous, next)

  // Typical hand-edit / deletion: same shell, still carries most media URLs.
  if (related && ratio >= 0.3 && (urlRatio >= 0.45 || ratio >= 0.7)) {
    return {
      action: 'accept',
      reason: 'Maker HTML edit on the current document — apply as-is.',
    }
  }
  // Large intentional trim that kept the live page (not a ~12KB master shell).
  if (related && next.length >= 16_000 && ratio >= 0.25) {
    return {
      action: 'accept',
      reason: 'Substantial maker HTML edit — apply as-is.',
    }
  }

  return {
    action: 'refill',
    reason: 'Structure looks like a shell or new template — regenerate content into it.',
  }
}

export async function classifyObjectPromptDelta(input: {
  previousPrompt: string
  nextPrompt: string
  title: string
  objectType: string
  model: CuratedModel
  userId: string
}): Promise<ObjectDeltaDecision> {
  try {
    const generated = await generateAI({
      provider: input.model.provider,
      model: input.model.id,
      responseFormat: 'json',
      capabilities: ['text', 'json'],
      maxOutputTokens: 300,
      timeoutMs: 20_000,
      credential: { userId: input.userId },
      messages: [
        {
          role: 'system',
          content: [
            'You classify how an object PROMPT.md (editable design brief) changed.',
            'Return JSON only: { "mode": "surgical" | "rebuild", "reason": string, "changeSummary": string }',
            'surgical: small local tweak to an existing page (spacing, type, color, padding, copy, one component, fix typo, minor CSS). Keep the composition and media.',
            'rebuild: new concept, new layout, new subject, new information architecture, new media set, or unclear/large redesign.',
            'For a Postcard, title, background-image, animation, and one-control changes are surgical when the packed collection links are unchanged.',
            'For moodboards/galleries: surgical = restyle/layout from existing images; rebuild = re-hunt images / new topic.',
            'changeSummary: one concrete sentence describing the intended edit (for a surgical HTML reviser).',
            'When unsure, choose rebuild.',
          ].join(' '),
        },
        {
          role: 'user',
          content: [
            `OBJECT TITLE: ${input.title}`,
            `OBJECT TYPE: ${input.objectType}`,
            '',
            'PREVIOUS PROMPT:',
            input.previousPrompt.slice(0, 12_000),
            '',
            'NEW PROMPT:',
            input.nextPrompt.slice(0, 12_000),
          ].join('\n'),
        },
      ],
    })
    const raw = generated.text.trim()
    const fenced = raw.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i)
    const parsed = JSON.parse(fenced?.[1] || raw) as {
      mode?: unknown
      reason?: unknown
      changeSummary?: unknown
    }
    const mode = parsed.mode === 'surgical' ? 'surgical' : 'rebuild'
    return {
      mode,
      reason: typeof parsed.reason === 'string' && parsed.reason.trim()
        ? parsed.reason.trim()
        : (mode === 'surgical' ? 'Classified as a local tweak.' : 'Classified as a full rebuild.'),
      changeSummary: typeof parsed.changeSummary === 'string'
        ? parsed.changeSummary.trim()
        : undefined,
    }
  } catch {
    return { mode: 'rebuild', reason: 'Classifier unavailable — rebuilding.' }
  }
}

/** Prefer a cheap everyday model for classification when available. */
export function pickObjectClassifierModel(
  unlocked: readonly ('openai' | 'anthropic')[],
  preferred: CuratedModel,
): CuratedModel {
  const cheap = CURATED_MODELS.find(item => (
    item.tier === 'everyday'
    && unlocked.includes(item.provider)
    && (item.id === 'gpt-4.1-mini' || item.id === 'claude-haiku-4-5')
  ))
  return cheap || preferred
}

export function objectSurgicalSystemAddon() {
  return [
    'SURGICAL REVISION MODE.',
    'Apply ONLY the requested change to the CURRENT DOCUMENT.',
    'Preserve unrelated structure, CSS, typography, chrome, and working media/embeds.',
    'Return one complete HTML document. No Markdown fence. No commentary.',
    'Do not redesign from scratch. Do not invent new remote image or media URLs.',
  ].join(' ')
}

export type ObjectHtmlPatch = { old: string; new: string }

/** Large Surfs should use patches — regenerating 40KB+ HTML routinely times out. */
export const OBJECT_SURGICAL_PATCH_MIN_HTML = 8_000

export function objectSurgicalPatchSystemPrompt() {
  return [
    'You apply a small PROMPT.md tweak to an existing HTML document via exact search/replace patches.',
    'Return JSON only: { "edits": [{ "old": string, "new": string }], "summary": string }',
    'Rules:',
    '- Each "old" must be an exact unique substring of CURRENT DOCUMENT (appear once).',
    '- Prefer the smallest possible "old" (one CSS declaration, one class value, one short text node).',
    '- 1–20 edits. Never return the full HTML document.',
    '- Do not invent new remote image/media URLs. Do not redesign the page.',
    '- If the prompt change needs no HTML change, return { "edits": [], "summary": "No HTML change needed." }.',
  ].join(' ')
}

/**
 * Apply unique search/replace patches. Returns null if any patch is missing,
 * ambiguous, or the result is no longer a complete HTML document.
 */
export function applyObjectHtmlPatches(
  html: string,
  edits: ObjectHtmlPatch[],
): { html: string; applied: number } | null {
  if (!Array.isArray(edits)) return null
  let next = html
  let applied = 0
  for (const edit of edits) {
    const oldText = typeof edit?.old === 'string' ? edit.old : ''
    const newText = typeof edit?.new === 'string' ? edit.new : ''
    if (!oldText) return null
    if (oldText === newText) continue
    const parts = next.split(oldText)
    if (parts.length !== 2) return null
    next = parts[0] + newText + parts[1]
    applied += 1
  }
  if (!/<\/html>/i.test(next)) return null
  return { html: next, applied }
}

export function parseObjectHtmlPatches(raw: string): {
  edits: ObjectHtmlPatch[]
  summary?: string
} | null {
  try {
    const text = raw.trim()
    const fenced = text.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i)
    const parsed = JSON.parse(fenced?.[1] || text) as {
      edits?: unknown
      summary?: unknown
    }
    if (!Array.isArray(parsed.edits)) return null
    const edits: ObjectHtmlPatch[] = []
    for (const item of parsed.edits) {
      if (!item || typeof item !== 'object') continue
      const row = item as { old?: unknown; new?: unknown }
      if (typeof row.old !== 'string' || typeof row.new !== 'string') continue
      edits.push({ old: row.old, new: row.new })
    }
    return {
      edits,
      summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : undefined,
    }
  } catch {
    return null
  }
}
