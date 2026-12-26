/**
 * Card Test strategy: classify prompt deltas so small tweaks revise the
 * existing HTML instead of rebuilding the whole face from scratch.
 */

import { generateAI } from '@/lib/ai/gateway'
import { CURATED_MODELS, type CuratedModel } from '@/lib/ai/curatedModels'
import { extractCardImageUrls } from '@/lib/artifactCard'

export type CardGenerateMode = 'surgical' | 'rebuild'

export type CardDeltaDecision = {
  mode: CardGenerateMode
  reason: string
  /** Short maker-facing note of what to change, when surgical. */
  changeSummary?: string
}

function normalizePrompt(value: string) {
  return value.replace(/\s+/g, ' ').trim()
}

function newImageUrls(previousPrompt: string, nextPrompt: string) {
  const prev = new Set(extractCardImageUrls(previousPrompt))
  return extractCardImageUrls(nextPrompt).filter(url => !prev.has(url))
}

export function cardPromptForbidsText(prompt: string) {
  return /\b(?:no|without)\s+(?:visible\s+)?text\b|\bremove\s+(?:all\s+)?text\b/i.test(prompt || '')
}

export function visibleCardText(html: string) {
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || ''
  return body
    .replace(/<(?:script|style|template)\b[\s\S]*?<\/(?:script|style|template)>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Fast local gates before spending a classifier call.
 * Returns a decision, or null when we should ask a small model.
 */
export function heuristicCardDelta(input: {
  previousPrompt: string | null | undefined
  nextPrompt: string
  previousHtml: string | null | undefined
  forceRebuild?: boolean
}): CardDeltaDecision | null {
  const previous = normalizePrompt(input.previousPrompt || '')
  const next = normalizePrompt(input.nextPrompt || '')
  const hasHtml = Boolean(input.previousHtml?.trim() && /<\/html>/i.test(input.previousHtml || ''))

  if (input.forceRebuild) {
    return { mode: 'rebuild', reason: 'Maker asked for a full rebuild.' }
  }
  if (!hasHtml) {
    return { mode: 'rebuild', reason: 'No existing card HTML to revise.' }
  }
  if (!previous) {
    return { mode: 'rebuild', reason: 'First card generation for this object.' }
  }
  if (previous === next) {
    return {
      mode: 'surgical',
      reason: 'Prompt unchanged — refresh the current face only if needed.',
      changeSummary: 'Keep the current composition; only fix broken images or obvious bugs.',
    }
  }

  const addedImages = newImageUrls(previous, next)
  if (addedImages.length > 0) {
    // A replacement image is a local asset swap unless the prompt separately
    // asks for a new composition. Preserve the card and host only the new URL.
    return {
      mode: 'surgical',
      reason: 'Prompt replaces the cover image.',
      changeSummary: 'Replace the existing cover image with the newly supplied image and preserve unrelated design.',
    }
  }

  // Material / concept redesigns — surgical "preserve structure" cannot deliver
  // a convincing 3D bevel, new physical treatment, or whole-card identity.
  if (
    /\b(?:3d|three[-\s]?d|bevel|emboss|deboss|skeuomorph|plastic|glassmorphism|neumorph|drop\s*shadow|inner\s*shadow|lighting|material)\b/i.test(next)
    || /\b(?:look\s+like|redesign|from\s+scratch|whole\s+card|entire\s+card|the\s+card\s+itself)\b/i.test(next)
  ) {
    return {
      mode: 'rebuild',
      reason: 'Prompt asks for a material or whole-card redesign.',
    }
  }

  // Large rewrite → skip classifier, rebuild.
  const prevLen = Math.max(previous.length, 1)
  const lengthRatio = next.length / prevLen
  if (lengthRatio > 2.2 || lengthRatio < 0.45 || Math.abs(next.length - previous.length) > 900) {
    return { mode: 'rebuild', reason: 'Prompt changed substantially.' }
  }

  return null
}

export async function classifyCardPromptDelta(input: {
  previousPrompt: string
  nextPrompt: string
  title: string
  model: CuratedModel
  userId: string
}): Promise<CardDeltaDecision> {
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
            'You classify how a gallery CARD prompt changed.',
            'Return JSON only: { "mode": "surgical" | "rebuild", "reason": string, "changeSummary": string }',
            'surgical: small local tweak to an existing card face (spacing, type size, hue shift, crop, padding, move an element, fix typo). Keep the composition.',
            'rebuild: new concept, new layout, new subject, material/lighting change (3D, bevel, emboss, plastic, glass), "look like X", whole-card redesign, or unclear/large change.',
            'changeSummary: one concrete sentence describing the intended visual edit (for a surgical HTML reviser).',
            'When unsure, choose rebuild.',
          ].join(' '),
        },
        {
          role: 'user',
          content: [
            `OBJECT TITLE: ${input.title}`,
            '',
            'PREVIOUS CARD PROMPT:',
            input.previousPrompt,
            '',
            'NEW CARD PROMPT:',
            input.nextPrompt,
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

export function cardRebuildSystemPrompt() {
  return [
    'You design a cover card face as one complete standalone HTML document.',
    'Return only the HTML document. No Markdown fence. No commentary.',
    'The document must begin with <!doctype html> or <html and end with </html>.',
    'Fill the supplied viewport edge-to-edge at whatever aspect ratio the host provides.',
    'No page chrome, no avatar, no like counts, no outer UI — the viewport IS the face.',
    'Never wrap the current document inside another card, frame, bezel, or padded stage. Replace the face; do not nest it.',
    'If the maker asks for a button / object / material, the face itself may look like that object (including 3D bevels, highlights, shadows, emboss).',
    'Keep CSS self-contained. Follow the maker prompt for composition and craft — do not invent a layout that fights their instructions.',
    'CARD PROMPT is authoritative. If it says no text, remove all visible words and never invent labels such as OPEN.',
    'html, body should be width/height 100% with overflow hidden. No scrollbars.',
    'Make a visible, hot design. Match the maker\'s ambition: when they ask for 3D, material, or bevel, commit with layered CSS (inset/outset shadows, gradients, specular edges) — do not stop at a flat nested rectangle.',
    'If HOSTED IMAGES are provided, you MUST use those exact URLs in <img src> — never invent Twitter/X/pbs.twimg.com URLs, never use other remote images.',
    '{card} / {image} in the prompt (when expanded) are this object\'s card image URL — place that image however the prompt asks.',
    'Translate natural-language motion instructions into real CSS keyframes. Honor requested speed, easing, zoom amount, pan direction/path, and focal point rather than substituting a generic animation.',
  ].join(' ')
}

export function cardSurgicalSystemPrompt() {
  return [
    'You revise an existing cover card HTML document.',
    'Return only the complete revised HTML document. No Markdown fence. No commentary.',
    'Apply ONLY the requested change. Preserve unrelated structure, CSS, typography, and image URLs.',
    'Never wrap the current document inside another card, frame, bezel, or padded stage.',
    'NEW CARD PROMPT is authoritative. If it says no text, remove all visible words and never preserve or invent labels such as OPEN.',
    'Do not redesign from scratch. Do not invent new remote image URLs.',
    'If the change needs new material treatment (3D, bevel, lighting), still keep the composition but implement the effect thoroughly with CSS — not a token one-pixel outline.',
    'If HOSTED IMAGES are listed, you may only use those exact URLs (or URLs already in CURRENT HTML).',
    'Translate natural-language motion instructions into real CSS keyframes. Honor requested speed, easing, zoom amount, pan direction/path, and focal point.',
    'The document must begin with <!doctype html> or <html and end with </html>.',
    'html, body stay width/height 100% with overflow hidden.',
  ].join(' ')
}

/** Prefer a cheap everyday model for classification when available. */
export function pickClassifierModel(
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
