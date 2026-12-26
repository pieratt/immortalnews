export const SIGNATURE_MAX = 400
const RULE = '- - - - - - - - - - - - - -'

export function defaultPostcardSignature(profileName: string) {
  const name = (profileName || '').trim() || 'a friend'
  return `${RULE}\nwish you were here,\n${name}`
}

/** Text + emoji only — strip tags, images, and control characters. */
export function sanitizePostcardSignature(raw: string) {
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .slice(0, SIGNATURE_MAX)
}

export function resolvePostcardSignature(raw: unknown, profileName: string) {
  const text = typeof raw === 'string' ? sanitizePostcardSignature(raw) : ''
  return text.trim() ? text : defaultPostcardSignature(profileName)
}

function escapeSignatureHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function postcardSignatureHtml(signature: string, locked = false) {
  const lines = escapeSignatureHtml(signature).replace(/\n/g, '<br />')
  const lock = locked ? ' data-postcard-signature="local"' : ''
  return `<p class="postcard-signature"${lock}>${lines}</p>`
}

export function extractPostcardSignatureFromHtml(source: string): { text: string; locked: boolean } | null {
  const match = (source || '').match(
    /<p\b[^>]*\bclass="[^"]*\bpostcard-signature\b[^"]*"[^>]*>([\s\S]*?)<\/p>/i,
  )
  if (!match) return null
  const text = match[1]
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\u00a0/g, ' ')
  const locked = /data-postcard-signature=["']local["']/i.test(match[0])
  return { text: sanitizePostcardSignature(text), locked }
}

export function extractPostcardSignatureFromIntent(intent: string) {
  const match = (intent || '').match(
    /(?:^|\n)\s*(?:[-*]\s*)?signature\s*:\s*([\s\S]*?)(?=\n(?:title|description|background|image|cover|photo|picture|textColor|titleColor|pageBackground|cardColor|buttonColor)\s*:|\nhttps?:\/\/|\s*$)/i,
  )
  return sanitizePostcardSignature((match?.[1] || '').trim())
}

export function isCustomPostcardSignature(value: string, settingsDefault: string) {
  return sanitizePostcardSignature(value).trim() !== sanitizePostcardSignature(settingsDefault).trim()
}

/** Upsert the live signature on stored postcard HTML so settings apply to every card. */
export function applyPostcardSignature(source: string, signature: string) {
  if (!source) return source
  if (/data-postcard-signature=["']local["']/i.test(source)) return source
  const html = postcardSignatureHtml(signature)
  if (/\bpostcard-signature\b/.test(source)) {
    return source.replace(/<p\b[^>]*\bclass="[^"]*\bpostcard-signature\b[^"]*"[^>]*>[\s\S]*?<\/p>/i, html)
  }
  if (/<div class="postcard-back-note">/i.test(source)) {
    return source.replace(
      /(<div class="postcard-back-note">[\s\S]*?)(<\/div>\s*<div class="postcard-back-index")/i,
      `$1${html}$2`,
    )
  }
  return source
}
