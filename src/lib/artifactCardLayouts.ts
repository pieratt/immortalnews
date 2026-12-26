/**
 * Object-prompt variables — tokens in PROMPT.md that resolve to real assets.
 *
 *   {card}   → this object's gallery card image URL
 *   {image}  → same
 *
 * Size / alignment come from words next to the token in the prompt.
 * Defaults: 200px, no forced alignment (unless the prompt says center/left/right).
 */

import { extractCardImageUrls } from '@/lib/artifactCard'
import { extractArtifactPreviewImage } from '@/lib/artifactPreviewImage'

export const DEFAULT_CARD_VAR_SIZE_PX = 200

export type CardAlign = 'center' | 'left' | 'right'

export type CardVariableHints = {
  /** First explicit size, else null (caller may use DEFAULT_CARD_VAR_SIZE_PX). */
  sizePx: number | null
  sizes: number[]
  /** First explicit alignment cue, else null. */
  align: CardAlign | null
  /** Prompt wants a full-width band that contains the card. */
  banner: boolean
}

export function promptHasCardVariable(prompt: string | null | undefined) {
  return /\{(card|image)\}/i.test(String(prompt || ''))
}

/**
 * Prefer a real bitmap the gallery already knows about:
 * 1) first <img> in the published object
 * 2) first image URL in the current card face (incl. CSS url(...))
 * 3) first image URL written in the card prompt
 */
export function resolveCardVariableImage(input: {
  publishedSource?: string | null
  cardSource?: string | null
  prompt?: string | null
}): string | null {
  return (
    extractArtifactPreviewImage(input.publishedSource)
    || extractCardImageUrls(input.cardSource || '', 1)[0]
    || extractCardImageUrls(input.prompt || '', 1)[0]
    || null
  )
}

/**
 * Replace {card} / {image} with a placement marker + expose the URL separately.
 * Maker-facing PROMPT.md keeps the tokens; only the generate payload expands.
 */
export function expandCardPromptVariables(
  prompt: string,
  cardImageUrl: string | null | undefined,
): { text: string; expanded: boolean; missing: boolean; imageUrl: string | null } {
  if (!promptHasCardVariable(prompt)) {
    return { text: prompt, expanded: false, missing: false, imageUrl: null }
  }
  const url = cardImageUrl?.trim() || null
  if (!url) {
    return {
      text: prompt.replace(/\{(card|image)\}/gi, '⟦card — missing image⟧'),
      expanded: true,
      missing: true,
      imageUrl: null,
    }
  }
  return {
    text: prompt.replace(/\{(card|image)\}/gi, '⟦card⟧'),
    expanded: true,
    missing: false,
    imageUrl: url,
  }
}

function alignFromLine(line: string): CardAlign | null {
  if (/\b(centre|center|centred|centered|middle)\b/i.test(line)) return 'center'
  if (/\b(right(?:-|\s*)align(?:ed)?|to the right)\b/i.test(line)) return 'right'
  if (/\b(left(?:-|\s*)align(?:ed)?|to the left|left of)\b/i.test(line)) return 'left'
  return null
}

/** Size / align / banner cues from lines that mention {card}. */
export function parseCardVariableHints(prompt: string | null | undefined): CardVariableHints {
  const text = String(prompt || '')
  const sizes: number[] = []
  let align: CardAlign | null = null
  let banner = /banner|full(?:\s|-)?width\s+span|top of the viewport/i.test(text)

  for (const row of text.split(/\r?\n/)) {
    if (!/\{(card|image)\}|⟦card⟧/i.test(row)) continue
    const px = row.match(/(\d+)\s*px/i)?.[1]
    if (px) {
      const n = Math.min(720, Math.max(40, Number(px)))
      if (Number.isFinite(n)) sizes.push(n)
    }
    if (!align) align = alignFromLine(row)
    if (/banner|full(?:\s|-)?width|viewport/i.test(row)) banner = true
  }

  return {
    sizePx: sizes[0] ?? null,
    sizes,
    align,
    banner,
  }
}

/** Extra generate context when {card} is present. */
export function cardVariableContext(
  imageUrl: string,
  prompt?: string | null,
) {
  const hints = parseCardVariableHints(prompt)
  const size = hints.sizePx || DEFAULT_CARD_VAR_SIZE_PX
  const sizeNote = hints.sizePx
    ? `SIZE: ~${size}px on the <img class="card-img"> itself (not on a stretched background).`
    : `SIZE: default ~${DEFAULT_CARD_VAR_SIZE_PX}px when the prompt omits a size.`

  const alignNote = hints.align === 'center'
    ? [
        'ALIGN: centered — wrap the img in `<div class="card-slot" data-align="center">`.',
        'The slot is width 100% of its band; center the img with flex (justify-content: center).',
        'Do not left-align the card because the Primer header lockup below is left-aligned — the banner/slot is independent.',
      ].join('\n')
    : hints.align === 'right'
      ? 'ALIGN: right — wrap in `<div class="card-slot" data-align="right">`.'
      : hints.align === 'left'
        ? 'ALIGN: left — wrap in `<div class="card-slot" data-align="left">`.'
        : 'ALIGN: follow the maker prompt; if unspecified, do not invent a special alignment.'

  const bannerNote = hints.banner
    ? [
        'BAND: if the prompt asks for a full-width span/banner that contains ⟦card⟧:',
        '  `<section class="card-banner"><div class="card-slot" data-align="…"><img class="card-img" src="…"></div></section>`',
        'The band may be empty/color/gradient; the card is the small img inside — never stretch ⟦card⟧ as the band background unless the prompt says the banner IS the image.',
      ].join('\n')
    : ''

  return [
    '',
    'CARD VARIABLE ({card}):',
    `⟦card⟧ → exact image URL: ${imageUrl}`,
    'Emit `<img class="card-img" src="…">` with that URL (string only — no vision / no identifying the subject).',
    'Do not print ⟦card⟧, {card}, or the raw URL as visible page text.',
    'One img per ⟦card⟧ mention. Do not also copy a card from the previous document.',
    sizeNote,
    alignNote,
    bannerNote,
    'Primer “top left” header rules apply to the headline lockup only — not to a banner/slot the prompt places above it.',
  ].filter(Boolean).join('\n')
}

function cardImageLeaf(imageUrl: string) {
  return imageUrl.split('/').pop()?.replace(/\.[a-z0-9]+$/i, '') || ''
}

/** Strip prior-doc card chrome so rebuilds don't re-copy an old lockup. */
export function stripCardMemoryFromHtml(html: string, imageUrl?: string | null) {
  let next = String(html || '')
  next = next.replace(/<style\b[^>]*\bid=["']wvrld-card-var["'][^>]*>[\s\S]*?<\/style>\s*/gi, '')
  next = next.replace(/<img\b[^>]*\bcard-img\b[^>]*>\s*/gi, '')
  next = next.replace(/<div\b[^>]*\bcard-slot\b[^>]*>[\s\S]*?<\/div>\s*/gi, '')
  next = next.replace(/<section\b[^>]*\bcard-banner\b[^>]*>[\s\S]*?<\/section>\s*/gi, '')
  const url = imageUrl?.trim()
  if (url) {
    const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    next = next.replace(new RegExp(`<img\\b[^>]*\\bsrc=["']${escaped}["'][^>]*>\\s*`, 'gi'), '')
    const leaf = cardImageLeaf(url)
    if (leaf.length > 16) {
      const leafEsc = leaf.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      next = next.replace(new RegExp(`<img\\b[^>]*\\bsrc=["'][^"']*${leafEsc}[^"']*["'][^>]*>\\s*`, 'gi'), '')
    }
  }
  return next
    .replace(/⟦card — missing image⟧/gi, '')
    .replace(/⟦card⟧/gi, '')
    .replace(/\{card\}/gi, '')
    .replace(/\{image\}/gi, '')
}

/**
 * Soft post-pass from prompt hints:
 * - strip leaked tokens
 * - apply size + optional alignment CSS via stable classes
 * - wrap .card-img in .card-slot / .card-banner when the prompt asked and the model forgot
 */
export function ensureCardHeaderLayout(
  html: string,
  imageUrl: string,
  prompt?: string | null,
): string {
  let next = html
  next = next.replace(/<style\b[^>]*\bid=["']wvrld-card-var["'][^>]*>[\s\S]*?<\/style>\s*/gi, '')
  next = next
    .replace(/⟦card — missing image⟧/gi, '')
    .replace(/⟦card⟧/gi, '')
    .replace(/\{card\}/gi, '')
    .replace(/\{image\}/gi, '')

  const url = imageUrl.trim()
  if (!url) return next

  const leaf = cardImageLeaf(url)
  const present = next.includes(url)
    || (leaf.length > 16 && next.includes(leaf))
    || /class=["'][^"']*\bcard-img\b/i.test(next)
  if (!present) return next

  if (!/class=["'][^"']*\bcard-img\b/i.test(next)) {
    const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const byUrl = new RegExp(`(<img\\b)(?![^>]*\\bcard-img\\b)([^>]*\\bsrc=["']${escaped}["'])`, 'i')
    if (byUrl.test(next)) {
      next = next.replace(byUrl, '$1 class="card-img"$2')
    } else if (leaf.length > 16) {
      const byLeaf = new RegExp(
        `(<img\\b)(?![^>]*\\bcard-img\\b)([^>]*\\bsrc=["'][^"']*${leaf.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^"']*["'])`,
        'i',
      )
      next = next.replace(byLeaf, '$1 class="card-img"$2')
    }
  }

  const hints = parseCardVariableHints(prompt)
  if (hints.align || hints.banner) {
    const align = hints.align || 'center'
    if (!/\bcard-slot\b/i.test(next)) {
      next = next.replace(
        /<img\b([^>]*\bcard-img\b[^>]*)>/i,
        `<div class="card-slot" data-align="${align}"><img$1></div>`,
      )
    }
    if (hints.banner && !/\bcard-banner\b/i.test(next)) {
      next = next.replace(
        /<div class="card-slot"[^>]*>[\s\S]*?<\/div>/i,
        match => `<section class="card-banner">${match}</section>`,
      )
    }
  }

  const size = hints.sizePx || DEFAULT_CARD_VAR_SIZE_PX
  const align = hints.align
  const block = `<style id="wvrld-card-var">
:root { --wvrld-card-size: ${size}px; }
img.card-img {
  height: var(--wvrld-card-size);
  width: auto;
  max-height: var(--wvrld-card-size);
  object-fit: cover;
  border-radius: 14px;
  display: block;
}
.card-banner {
  display: block;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 0;
  border: 0;
  box-sizing: border-box;
  grid-template-columns: none;
}
.card-slot {
  width: 100%;
  display: flex;
  align-items: center;
}
.card-slot[data-align="center"] { justify-content: center; }
.card-slot[data-align="left"] { justify-content: flex-start; }
.card-slot[data-align="right"] { justify-content: flex-end; }
${align === 'center' ? 'img.card-img { margin-inline: auto; }' : ''}
</style>`

  if (/<\/head>/i.test(next)) {
    return next.replace(/<\/head>/i, `${block}\n</head>`)
  }
  return `${block}\n${next}`
}

/** Last-resort: if the model ignored {card}, inject one img. */
export function ensureCardImageInHtml(html: string, imageUrl: string): string {
  const url = imageUrl.trim()
  if (!url || !html.trim()) return html
  if (html.includes(url)) return html
  const leaf = cardImageLeaf(url)
  if (leaf.length > 16 && html.includes(leaf)) return html
  const img = `<img class="card-img" src="${url.replace(/"/g, '&quot;')}" alt="" />`
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${img}\n</body>`)
  }
  return `${html}\n${img}`
}
