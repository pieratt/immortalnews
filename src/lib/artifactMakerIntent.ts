/**
 * Client-safe maker-intent helpers (no node:fs).
 * Keep this free of server-only imports — Prompt editors import it in the browser.
 */

export const MAKER_INTENT_HEADING = '## Collection, title, and maker intent'
export const GALLERY_INTENT_HEADING = '## Topic, seed images, and maker intent'
export const ARTICLE_INTENT_HEADING = '## Subject and maker intent'

export const ALL_INTENT_HEADINGS = [
  ARTICLE_INTENT_HEADING,
  GALLERY_INTENT_HEADING,
  MAKER_INTENT_HEADING,
] as const

/** Replace the maker-intent section, keeping the design wrapper intact. */
export function replaceMakerIntent(fullPrompt: string, nextIntent: string) {
  const cleaned = (fullPrompt || '').trim()
  const intent = (nextIntent || '').trim()
  const heading = ALL_INTENT_HEADINGS.find(candidate => cleaned.includes(candidate))
  if (!heading) {
    if (!cleaned) return intent
    return `${cleaned}\n\n${MAKER_INTENT_HEADING}\n\n${intent}`.trim()
  }
  const intentStart = cleaned.indexOf(heading)
  return `${cleaned.slice(0, intentStart + heading.length)}\n\n${intent}`.trim()
}

/** The maker-authored subject/request beneath any editable design wrapper. */
export function extractMakerIntent(fullPrompt: string) {
  const cleaned = fullPrompt.trim()
  const heading = ALL_INTENT_HEADINGS
    .find(candidate => cleaned.includes(candidate))
  const intentStart = heading ? cleaned.indexOf(heading) : -1
  return intentStart >= 0
    ? cleaned.slice(intentStart + (heading?.length || 0)).trim()
    : cleaned
}
