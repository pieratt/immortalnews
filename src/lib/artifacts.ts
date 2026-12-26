import { extractMakerIntent } from '@/lib/artifactMakerIntent'

export const STARTER_ARTIFACT_SOURCE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Untitled thing</title>
  <style>
    * { box-sizing: border-box; }
    body {
      min-height: 100vh;
      margin: 0;
      display: grid;
      place-items: center;
      padding: 32px;
      background: #0e1013;
      color: #d6d9de;
      font-family: system-ui, sans-serif;
    }
    main { width: min(640px, 100%); }
    h1 { margin: 0 0 12px; font-size: 40px; line-height: 1.1; font-weight: 650; letter-spacing: -0.02em; }
    p { max-width: 48ch; font-size: 17px; line-height: 1.65; color: #8a919c; }
  </style>
</head>
<body>
  <main>
    <h1>Post a link.</h1>
    <p>Your AI will x-ray it: the links up front, a technical unpack of each, and the connections between them.</p>
  </main>
</body>
</html>`

export function artifactSlug(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'untitled-thing'
}

export function stripHtmlFence(input: string) {
  const trimmed = input.trim()
  const fenced = trimmed.match(/^```(?:html)?\s*([\s\S]*?)\s*```$/i)
  return (fenced?.[1] || trimmed).trim()
}

/**
 * Postgres `text` rejects U+0000, and Prisma's JSON protocol rejects lone
 * UTF-16 surrogates (emoji cut in half by `.slice()` on scraped captions).
 * Repair both before any write.
 */
export function sanitizePostgresText(input: string) {
  const wellFormed = typeof input.toWellFormed === 'function'
    ? input.toWellFormed()
    : input.replace(
        /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
        '\uFFFD',
      )
  return wellFormed.replace(/\u0000/g, '')
}

export function extractHtmlDocument(input: string) {
  const unfenced = stripHtmlFence(input)
  const documentMatch = unfenced.match(/(?:<!doctype html>\s*)?<html[\s\S]*<\/html>/i)
  return sanitizePostgresText((documentMatch?.[0] || unfenced).trim())
}

export function isCompleteHtmlDocument(input: string) {
  const normalized = input.toLowerCase()
  return normalized.includes('<html') && normalized.includes('</html>')
}

export function titleFromHtml(input: string) {
  const match = input.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  if (!match?.[1]) return ''
  return match[1]
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
}

export function isPlaceholderArtifactTitle(title: string) {
  return /^(untitled thing|untitled|new chat|new thing)$/i.test(title.trim())
}

export function isArtifactRevisionInstruction(text: string) {
  const value = text.replace(/\s+/g, ' ').trim()
  return /^(?:also\s+)?(?:please\s+)?(?:make|add|change|update|fix|tweak|adjust|increase|decrease|speed|move|put|include|remove|replace|use|give)\b/i.test(value)
    && /\b(?:animation|background|button|links?|layout|design|interface|cover|image|photo|title|headline|size|color|faster|slower|top|bottom|left|right)\b/i.test(value)
}

function makerField(displayPrompt: string, field: 'title' | 'description') {
  const intent = extractMakerIntent(displayPrompt)
  const match = intent.match(new RegExp(
    `(?:^|\\n)\\s*(?:[-*]\\s*)?${field}\\s*:\\s*(?:["“]([^"”\\n]+)["”]|'([^'\\n]+)'|([^\\n]+))`,
    'i',
  ))
  return (match?.[1] || match?.[2] || match?.[3] || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?,;:]+$/, '')
    .trim()
}

/**
 * Maker-named titles from the prompt note — e.g. "call this Music on Repeat",
 * "title: Curiosity picks", "name it Weekends". Prefer these over first-link
 * auto titles so the nav chat stays in sync with the object.
 */
export function titleFromMakerNote(displayPrompt: string) {
  const structuredTitle = makerField(displayPrompt, 'title')
  if (
    structuredTitle
    && structuredTitle.length >= 2
    && structuredTitle.length <= 80
    && !isPlaceholderArtifactTitle(structuredTitle)
  ) {
    return structuredTitle
  }
  const note = extractMakerIntent(displayPrompt)
    // Labeled field lines (colors, background, cover…) are slots, not prose —
    // a color-only note must not surface "pageBackground: #123" as the title.
    .replace(/^(?:title|titleStyle|description|image|cover|photo|picture|background|instruction|textColor|titleColor|pageBackground|cardColor|buttonColor)\s*:.*$/gim, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[-–—:,.;]+|[-–—:,.;]+$/g, '')
    .trim()
  if (!note) return ''
  // Design-wrapper leftovers are not a title.
  if (/^#\s*editable\b/i.test(note) || /^build one self-contained/i.test(note)) return ''
  // Revision asks ("change the cover to use this image") are not a title.
  if (/\b(?:change|update|swap|replace|set|use)\b/i.test(note) && /\b(?:cover|image|photo|picture)\b/i.test(note)) {
    return ''
  }
  if (isArtifactRevisionInstruction(note)) return ''
  const patterns = [
    /\b(?:call|name)\s+(?:this|it)\s+["“']?(.+?)["”']?(?:\s+please)?[.!]?$/i,
    /\btitle\s*(?:this|it|:)?\s*["“']?(.+?)["”']?(?:\s+please)?[.!]?$/i,
    /\b(?:please\s+)?(?:call|title|name)\s+(?:this|it)\s+["“']?(.+?)["”']?[.!]?$/i,
  ]
  for (const pattern of patterns) {
    const match = note.match(pattern)
    const named = match?.[1]?.replace(/\s+/g, ' ').trim()
    if (named && named.length >= 2 && named.length <= 80 && !isPlaceholderArtifactTitle(named)) {
      return named
    }
  }
  // Any leftover chat text is the title — "Curiosity picks" + links should
  // not fall through to the first URL's OG slug.
  if (isPlaceholderArtifactTitle(note) || note.length < 2) return ''
  if (note.length <= 80) return note
  return note.slice(0, 80).replace(/\s+\S*$/, '').trim() || note.slice(0, 80)
}

export const POSTCARD_DESCRIPTION_MAX = 1024

const DESCRIPTION_LEAK =
  /TLD listing|large object only|flush image or color|edge to edge|shrunk, no title|same postcard face|no title, avatar|belong on the large object|5:3 postcard cover|2:1 postcard cover|3:2 postcard cover|editable postcard|build one self-contained|square card face|full-bleed image|type:\s*postcard\b/i

export function isInventedPostcardDescription(text: string) {
  const value = text.replace(/\s+/g, ' ').trim()
  if (!value) return true
  if (DESCRIPTION_LEAK.test(value)) return true
  if (/^image:\s*$/i.test(value)) return true
  return false
}

/** Leftover maker prose after the title — not OG blurbs, not the title itself. */
export function descriptionFromMakerNote(displayPrompt: string, title = '') {
  const intent = extractMakerIntent(displayPrompt)
  const structuredDescription = makerField(displayPrompt, 'description')
  if (structuredDescription && !isInventedPostcardDescription(structuredDescription)) {
    return structuredDescription.length <= POSTCARD_DESCRIPTION_MAX
      ? structuredDescription
      : structuredDescription.slice(0, POSTCARD_DESCRIPTION_MAX).replace(/\s+\S*$/, '').trim()
  }
  // A labeled instruction block is code/design intent, never body copy.
  if (/(?:^|\n)\s*(?:[-*]\s*)?instruction\s*:/i.test(intent)) return ''
  const note = intent
    .replace(/^(?:title|titleStyle|description|image|cover|photo|picture|background|instruction|textColor|titleColor|pageBackground|cardColor|buttonColor)\s*:.*$/gim, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!note) return ''
  let text = note
    .replace(/\b(?:call|name)\s+(?:this|it)\s+["“']?.+?["”']?(?:\s+please)?[.!]?/gi, ' ')
    .replace(/\btitle\s*(?:this|it|:)?\s*["“']?.+?["”']?(?:\s+please)?[.!]?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const named = title.replace(/\s+/g, ' ').trim()
  if (named && text.toLowerCase().startsWith(named.toLowerCase())) {
    text = text.slice(named.length).replace(/^[-–—:,.;\s]+/, '').trim()
  }
  if (!text || text.toLowerCase() === named.toLowerCase()) return ''
  if (text.length < 8) return ''
  if (/\b(?:change|update|swap|replace|set|use)\b/i.test(text) && /\b(?:cover|image|photo|picture)\b/i.test(text)) {
    return ''
  }
  if (isInventedPostcardDescription(text)) return ''
  if (isArtifactRevisionInstruction(text)) return ''
  return text.length <= POSTCARD_DESCRIPTION_MAX
    ? text
    : `${text.slice(0, POSTCARD_DESCRIPTION_MAX).replace(/\s+\S*$/, '').trim()}`
}

/** Readable title for a link dump when the model leaves "Untitled thing". */
export function titleFromLinkAssets(
  assets: Array<{ title?: string | null; host?: string | null }>,
  displayPrompt = '',
) {
  const named = titleFromMakerNote(displayPrompt)
  if (named) return named

  const count = assets.length
  if (!count) {
    const note = displayPrompt.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim()
    return note.slice(0, 80) || 'Link collection'
  }

  const titles = assets
    .map(asset => (asset.title || '').replace(/\s+/g, ' ').trim())
    .filter(title => title && !isPlaceholderArtifactTitle(title))
  const hosts = [...new Set(
    assets
      .map(asset => (asset.host || '').replace(/^www\./, '').trim())
      .filter(Boolean),
  )]

  if (titles.length === 1 && count === 1) return titles[0].slice(0, 80)
  if (titles.length >= 1) {
    const head = titles[0].slice(0, 52)
    return count === 1 ? head : `${head} + ${count - 1}`
  }
  if (hosts.length === 1) {
    return count === 1 ? hosts[0] : `${hosts[0]} · ${count} links`
  }
  if (hosts.length >= 2) {
    const head = hosts.slice(0, 2).join(', ')
    return count > 2 ? `${head} + ${count - 2}` : head
  }

  const note = displayPrompt.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim()
  if (note) return note.slice(0, 80)
  return count === 1 ? 'One link' : `${count} links`
}

export function replaceHtmlTitle(source: string, title: string) {
  const safe = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  if (/<title[^>]*>[\s\S]*?<\/title>/i.test(source)) {
    return source.replace(/<title[^>]*>[\s\S]*?<\/title>/i, `<title>${safe}</title>`)
  }
  if (/<head[^>]*>/i.test(source)) {
    return source.replace(/<head[^>]*>/i, match => `${match}<title>${safe}</title>`)
  }
  return source
}
