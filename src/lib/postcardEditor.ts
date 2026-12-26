/**
 * Structured Postcard editor — title / comment / links / background.
 * Background prompts never enter maker intent (they would leak into copy).
 */

import { extractMakerIntent } from '@/lib/artifactMakerIntent'
import {
  extractPostcardCoverFromHtml,
  extractPostcardDescriptionFromHtml,
  extractPostcardUrlsFromHtml,
} from '@/lib/postcardDocument'
import {
  extractPostcardSignatureFromHtml,
  extractPostcardSignatureFromIntent,
  sanitizePostcardSignature,
} from '@/lib/postcardSignature'
import {
  extractPostcardThemeFromIntent,
  normalizePostcardTheme,
  postcardThemeIntentLines,
} from '@/lib/postcardTheme'
import { extractSandUrls } from '@/lib/sandUnfurl'

export type PostcardEditorFields = {
  title: string
  comment: string
  links: string
  background: string
  signature?: string
  /** Color controls — empty string means "use the default". */
  textColor?: string
  /** Cover headline ink; empty follows textColor. */
  titleColor?: string
  cardColor?: string
  buttonColor?: string
}

function labeledField(intent: string, field: string) {
  const match = (intent || '').match(
    new RegExp(`(?:^|\\n)\\s*(?:[-*]\\s*)?${field}\\s*:\\s*([^\\n]+)`, 'i'),
  )
  return (match?.[1] || '').trim()
}

export function isPostcardBackgroundUrl(value: string) {
  return /^https?:\/\/\S+$/i.test((value || '').trim())
}

export function extractPostcardBackgroundUrl(value: string) {
  const urls = (value || '').match(/https?:\/\/[^\s"'<>)\]]+/gi) || []
  return (urls.at(-1) || '').trim()
}

const INTENT_FIELD_LINE =
  /^(?:title|titleStyle|description|instruction|image|cover|photo|picture|background|signature|textColor|titleColor|pageBackground|cardColor|buttonColor)\s*:[^\n]*/gim

export function looksLikePostcardIntentDump(value: string) {
  const text = (value || '').trim()
  if (!text) return false
  return /^(?:title|titleStyle|description|instruction)\s*:/im.test(text)
    || (text.match(/https?:\/\//g) || []).length >= 2
}

export function stripPostcardBackgroundMotion(value: string) {
  return (value || '')
    // Speed words belong to the motion phrase — "slow ken burns" must not
    // leave a dangling "slow" in the image ask.
    .replace(/\b(?:add\s+)?(?:a\s+)?(?:very\s+)?(?:slow(?:er)?|fast(?:er)?|quick(?:er|ly)?|rapid(?:ly)?)?\s*ken\s*burns(?:\s+effect)?\b/gi, ' ')
    .replace(/\b(?:add\s+)?(?:a\s+)?(?:slow\s+)?(?:pan(?:ning)?\s+and\s+zoom|slow\s+(?:pan|zoom|drift))\b/gi, ' ')
    .replace(/\b(?:add\s+)?(?:an?\s+)?animat(?:e|ion|ed)\b/gi, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[-–—,.\s]+|[-–—,.\s]+$/g, '')
    .trim()
}

export function extractPostcardBackgroundPrompt(value: string) {
  return (value || '')
    .replace(/https?:\/\/[^\s"'<>)\]]+/gi, ' ')
    .replace(INTENT_FIELD_LINE, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

/** Image-generation ask only — labeled fields and motion notes do not count. */
export function postcardBackgroundImageAsk(value: string) {
  return stripPostcardBackgroundMotion(extractPostcardBackgroundPrompt(value))
}

/** The labeled `background:` line carried by a maker intent ('' when absent). */
export function postcardIntentBackgroundLine(intent: string) {
  return labeledField(intent, 'background')
}

export function shouldReusePostcardBackground(
  value: string,
  existingUrl: string,
  lastAsk: string,
) {
  if (!(existingUrl || '').trim()) return false
  const ask = postcardBackgroundImageAsk(value)
  if (!ask) return true
  return Boolean(lastAsk) && ask === lastAsk
}

export function appendPostcardBackgroundUrl(prompt: string, url: string) {
  const text = extractPostcardBackgroundPrompt(prompt)
  const nextUrl = (url || '').trim()
  if (!text) return nextUrl
  if (!nextUrl) return text
  return `${text}\n\n${nextUrl}`
}

/** Image-generation brief: background treatment only, never type or layout. */
export function confinePostcardBackgroundPrompt(prompt: string) {
  const ask = postcardBackgroundImageAsk(prompt)
  if (!ask) return ''
  return [
    'Postcard background treatment only.',
    'Full-bleed photographic or graphic field that fills the card face edge to edge.',
    'No text, letters, typography, titles, captions, UI, buttons, frames, or layout.',
    'Do not depict a printed postcard or any writing on the image.',
    ask,
  ].join(' ')
}

export function postcardEditorTheme(fields: PostcardEditorFields) {
  return normalizePostcardTheme({
    textColor: fields.textColor,
    titleColor: fields.titleColor,
    cardColor: fields.cardColor,
    buttonColor: fields.buttonColor,
  })
}

export function buildPostcardEditorIntent(fields: PostcardEditorFields) {
  const title = fields.title.trim()
  const comment = fields.comment.trim()
  const links = fields.links.trim()
  const signature = sanitizePostcardSignature(fields.signature || '').trim()
  const coverUrl = extractPostcardBackgroundUrl(fields.background)
  const backgroundPrompt = extractPostcardBackgroundPrompt(fields.background)
  const coverLine = coverUrl ? `Image: ${coverUrl}` : ''
  const themeLines = postcardThemeIntentLines(postcardEditorTheme(fields))
  return [
    title ? `title: ${title}` : '',
    comment ? `description: ${comment}` : '',
    backgroundPrompt ? `background: ${backgroundPrompt}` : '',
    coverLine,
    // Color lines sit before the signature block so the signature parser's
    // terminator never swallows them.
    ...themeLines,
    signature ? `signature:\n${signature}` : '',
    links,
  ].filter(Boolean).join('\n\n')
}

function labeledCoverFromIntent(intent: string) {
  const matches = [...intent.matchAll(
    /^(?:image|cover|photo|picture|background)\s*:\s*(?:\n\s*)?(https?:\/\/[^\s"'<>)\]]+)/gim,
  )]
  return (matches.at(-1)?.[1] || '').trim()
}

export function postcardEditorStateFromObject(input: {
  title?: string | null
  html?: string | null
  prompt?: string | null
  defaultSignature?: string | null
}): PostcardEditorFields {
  const html = input.html || ''
  const intent = extractMakerIntent(input.prompt || '')
  const cover = extractPostcardCoverFromHtml(html) || labeledCoverFromIntent(intent)
  const urls = extractPostcardUrlsFromHtml(html)
  const packed = urls.length
    ? urls
    : extractSandUrls(intent).filter(url => url !== cover)
  const backgroundPrompt = labeledField(intent, 'background')
  const htmlSignature = extractPostcardSignatureFromHtml(html)
  const intentSignature = extractPostcardSignatureFromIntent(intent)
  const settingsSignature = sanitizePostcardSignature(input.defaultSignature || '').trim()
  const customSignature = htmlSignature?.locked
    ? htmlSignature.text
    : (intentSignature || '')
  const theme = extractPostcardThemeFromIntent(intent)
  return {
    title: labeledField(intent, 'title') || (input.title || '').trim(),
    comment: extractPostcardDescriptionFromHtml(html) || labeledField(intent, 'description'),
    links: packed.join('\n'),
    background: appendPostcardBackgroundUrl(backgroundPrompt, cover),
    signature: customSignature || settingsSignature || htmlSignature?.text || '',
    textColor: theme.textColor,
    titleColor: theme.titleColor,
    cardColor: theme.cardColor,
    buttonColor: theme.buttonColor,
  }
}

export type PostcardBackgroundAttempt = {
  url: string
  prompt: string
  at: number
}

const BACKGROUND_HISTORY_LIMIT = 18

function backgroundHistoryKey(artifactId: string) {
  return `sand-postcard-bg-history:${artifactId.slice(0, 64)}`
}

export function readPostcardBackgroundHistory(artifactId: string): PostcardBackgroundAttempt[] {
  if (typeof window === 'undefined' || !artifactId) return []
  try {
    const raw = sessionStorage.getItem(backgroundHistoryKey(artifactId))
    const parsed = raw ? JSON.parse(raw) as PostcardBackgroundAttempt[] : []
    if (!Array.isArray(parsed)) return []
    return parsed.filter(item => item && typeof item.url === 'string' && item.url.startsWith('http'))
      .slice(0, BACKGROUND_HISTORY_LIMIT)
  } catch {
    return []
  }
}

export function pushPostcardBackgroundAttempt(
  artifactId: string,
  attempt: { url: string; prompt?: string },
): PostcardBackgroundAttempt[] {
  const url = (attempt.url || '').trim()
  if (!url) return readPostcardBackgroundHistory(artifactId)
  const next: PostcardBackgroundAttempt = {
    url,
    prompt: (attempt.prompt || '').trim(),
    at: Date.now(),
  }
  const previous = readPostcardBackgroundHistory(artifactId).filter(item => item.url !== url)
  const history = [next, ...previous].slice(0, BACKGROUND_HISTORY_LIMIT)
  try {
    sessionStorage.setItem(backgroundHistoryKey(artifactId), JSON.stringify(history))
  } catch {
    /* quota / private mode */
  }
  return history
}

export function looksLikePostcardTitleDump(title: string) {
  const value = title || ''
  return /\b(?:description|image|titleStyle|background)\s*:/i.test(value)
    || (value.match(/https?:\/\//g) || []).length >= 1
}

export function postcardEditorFieldsEqual(a: PostcardEditorFields, b: PostcardEditorFields) {
  return a.title.trim() === b.title.trim()
    && a.comment.trim() === b.comment.trim()
    && a.links.trim() === b.links.trim()
    && a.background.trim() === b.background.trim()
    && (a.signature || '').trim() === (b.signature || '').trim()
    && (a.textColor || '').trim() === (b.textColor || '').trim()
    && (a.titleColor || '').trim() === (b.titleColor || '').trim()
    && (a.cardColor || '').trim() === (b.cardColor || '').trim()
    && (a.buttonColor || '').trim() === (b.buttonColor || '').trim()
}

function looksLikePostcardHistoryImage(url: string) {
  return /\/wvrld\/sand-posts\//i.test(url)
    || /\.(avif|gif|jpe?g|png|webp)(\?|$)/i.test(url)
    || /res\.cloudinary\.com\//i.test(url)
}

function recoverBackgroundPrompt(text: string) {
  const value = (text || '').trim()
  if (!value || looksLikePostcardIntentDump(value)) return ''
  const marker = 'Do not depict a printed postcard or any writing on the image.'
  const confined = value.indexOf(marker)
  const recovered = confined >= 0
    ? value.slice(confined + marker.length).trim()
    : extractPostcardBackgroundPrompt(value)
  if (!recovered || looksLikePostcardIntentDump(recovered)) return ''
  return extractPostcardBackgroundPrompt(recovered)
}

export function extractPostcardImagesFromMessages(
  messages: Array<{ content?: string | null; createdAt?: Date | string | null }>,
): PostcardBackgroundAttempt[] {
  const out: PostcardBackgroundAttempt[] = []
  const seen = new Set<string>()
  messages.forEach((message, index) => {
    const content = message.content || ''
    const at = (() => {
      const value = message.createdAt
      const time = value ? new Date(value).getTime() : 0
      return Number.isFinite(time) && time > 0 ? time : index
    })()
    const previous = recoverBackgroundPrompt(messages[index - 1]?.content || '')
    const add = (url: string, prompt: string) => {
      const clean = url.replace(/[),.;]+$/, '').trim()
      if (!clean || seen.has(clean) || !looksLikePostcardHistoryImage(clean)) return
      seen.add(clean)
      out.push({ url: clean, prompt, at })
    }
    for (const match of content.matchAll(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g)) {
      const alt = recoverBackgroundPrompt(match[1] || '')
      add(match[2], /^(?:cover|image|photo|picture|background)$/i.test(alt) ? previous : (alt || previous))
    }
    for (const match of content.matchAll(/https?:\/\/res\.cloudinary\.com\/[^\s"'<>)]+/gi)) {
      add(match[0], previous)
    }
  })
  return out.sort((a, b) => b.at - a.at)
}

export function writePostcardBackgroundHistory(
  artifactId: string,
  history: PostcardBackgroundAttempt[],
) {
  const next = mergePostcardBackgroundHistory(history)
  if (typeof window === 'undefined' || !artifactId) return next
  try {
    sessionStorage.setItem(backgroundHistoryKey(artifactId), JSON.stringify(next))
  } catch {
    /* quota / private mode */
  }
  return next
}

export function mergePostcardBackgroundHistory(
  ...lists: PostcardBackgroundAttempt[][]
): PostcardBackgroundAttempt[] {
  const seen = new Set<string>()
  const out: PostcardBackgroundAttempt[] = []
  for (const list of lists) {
    for (const item of list) {
      const url = (item?.url || '').trim()
      if (!url || seen.has(url)) continue
      seen.add(url)
      out.push(item)
    }
  }
  return out.slice(0, BACKGROUND_HISTORY_LIMIT)
}
