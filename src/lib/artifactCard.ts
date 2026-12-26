/**
 * Gallery card faces — a primitive square HTML document the maker can author
 * the same way they author the object itself (PROMPT + HTML).
 */

import { createHash } from 'crypto'
import { extractMakerIntent } from '@/lib/artifactMakerIntent'
import { extractArtifactPreviewImages } from '@/lib/artifactPreviewImage'
import { cloudinaryUploadBytes } from '@/lib/cloudinaryUpload'
import type { AiFacetSettings } from '@/lib/makerAesthetic'

const CARD_IMAGE_FOLDER = 'wvrld/sand-posts'
const MAX_CARD_IMAGES = 4

export function looksLikeCardImageUrl(url: string) {
  return /\.(avif|gif|jpe?g|png|webp)(\?|$)/i.test(url)
    || /\/image\//i.test(url)
    || /\/photo-[a-z0-9_-]+/i.test(url)
    || /profile_images|twimg|cloudinary|imgur|substackcdn|googleusercontent|pinimg|unsplash|imgix|cloudfront/i.test(url)
}

/** The live object already gives its hero image a pan/zoom treatment. */
export function artifactHasCoverMotion(source: string | null | undefined) {
  const html = source || ''
  return /ken[\s_-]*burns/i.test(html)
    || /@keyframes[\s\S]{0,1200}(?:scale\s*\(|translate(?:3d|x|y)?\s*\()/i.test(html)
}

/** Pull http(s) image-looking URLs out of free text (prompt or HTML). */
export function extractCardImageUrls(text: string, limit = MAX_CARD_IMAGES): string[] {
  if (!text || limit <= 0) return []
  const found: string[] = []
  const seen = new Set<string>()

  const consider = (raw: string | null | undefined) => {
    if (found.length >= limit) return
    let url = String(raw || '').replace(/[),.;]+$/g, '').trim()
    if (!url) return
    try {
      const parsed = new URL(url)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return
      url = parsed.toString()
    } catch {
      return
    }
    if (!looksLikeCardImageUrl(url)) return
    if (seen.has(url)) return
    seen.add(url)
    found.push(url)
  }

  // CSS backgrounds: url("https://…")
  for (const match of text.matchAll(/url\(\s*['"]?(https?:\/\/[^'")\s]+)['"]?\s*\)/gi)) {
    consider(match[1])
  }
  // <img src>, srcset-ish, and bare URLs in prompts
  for (const match of text.matchAll(/https?:\/\/[^\s"'<>)\]]+/gi)) {
    consider(match[0])
  }
  return found
}

/** `Image: https://…` / `Cover: …` lines in maker intent — last one wins. */
export function extractLabeledCoverUrls(text: string): string[] {
  const intent = extractMakerIntent(text)
  const found: string[] = []
  for (const match of intent.matchAll(
    /^(?:image|cover|photo|picture|background)\s*:\s*(?:\n\s*)?(https?:\/\/[^\s"'<>)\]]+)/gim,
  )) {
    const url = extractCardImageUrls(match[1], 1)[0]
    if (url) found.push(url)
  }
  return found
}

/**
 * Cover URL the prompt is asking for now — not the first leftover image in
 * HTML or an older `Image:` line. New URLs beat existing ones; otherwise the
 * last labeled / last image URL in maker intent wins.
 */
export function preferredCoverImageUrl(input: {
  prompt: string
  previousPrompt?: string | null
  existingCover?: string | null
}): string | null {
  const intent = extractMakerIntent(input.prompt || '')
  const urls = extractCardImageUrls(intent, MAX_CARD_IMAGES)
  const labeled = extractLabeledCoverUrls(input.prompt || '')
  const previous = new Set([
    ...extractCardImageUrls(extractMakerIntent(input.previousPrompt || ''), MAX_CARD_IMAGES),
    ...((input.existingCover || '').trim() ? [input.existingCover!.trim()] : []),
  ])
  const added = [...labeled, ...urls].filter(url => !previous.has(url))
  if (added.length) return added[added.length - 1]
  if (labeled.length) return labeled[labeled.length - 1]
  if (urls.length) return urls[urls.length - 1]
  return (input.existingCover || '').trim() || null
}

const IMAGE_LED_BOILERPLATE =
  /(?:5:3|2:1|3:2) postcard cover[\s\S]*?(?:edge to edge|shrunk, no title)\.?|no title, avatar[\s\S]*?large object only\.?|same background, outline[\s\S]*?(?:sheen|buttons)\.?|no title, avatar[\s\S]*?or buttons\.?|square card face[^\n]*|full-bleed image[^\n]*|object-fit:\s*cover|type:\s*(?:postcard|player|scroll|page)\b|title:\s*.+$|tld listing|chrome, or buttons/gim

/**
 * CARD.md is only choosing a photo (and maybe motion / no-text).
 * Those covers are factory HTML — sending them through the model wraps
 * the previous face in another frame and often keeps the old image.
 */
export function coverPromptIsImageLed(prompt: string) {
  const remainder = extractMakerIntent(prompt || '')
    .replace(/https?:\/\/[^\s"'<>)\]]+/gi, ' ')
    .replace(/^(?:image|cover|photo|picture|background)\s*:/gim, ' ')
    .replace(IMAGE_LED_BOILERPLATE, ' ')
    .replace(/\b(?:no|without)\s+(?:visible\s+)?text\b/gi, ' ')
    .replace(/\bken\s*burns\b/gi, ' ')
    .replace(/\b(?:fast(?:er)?|slow(?:er)?|quick(?:ly|er)?|very\s+fast|rapid(?:ly)?)\b/gi, ' ')
    .replace(/\b(?:animat(?:e|ion|ed)|pan(?:ning)?|zoom|drift|cycle|seconds?|secs?)\b/gi, ' ')
    .replace(/\b(?:please|also|use|this|that|the|a|an|should|be|and|on|to|of|in|for|with|image|photo|picture|background|cover)\b/gi, ' ')
    .replace(/[^\w]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return remainder.length < 16
}

async function mirrorCardImage(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Wvrld/1.0 (card image mirroring)' },
      signal: AbortSignal.timeout(20_000),
      redirect: 'follow',
    })
    const mime = response.headers.get('content-type') || ''
    if (!response.ok || !mime.startsWith('image/')) return null
    const bytes = Buffer.from(await response.arrayBuffer())
    if (bytes.length < 32) return null
    const hash = createHash('sha256').update(bytes).digest('hex')
    const uploaded = await cloudinaryUploadBytes(bytes, mime, hash, CARD_IMAGE_FOLDER)
    return uploaded.secureUrl
  } catch {
    return null
  }
}

/**
 * Host maker-supplied / generated image URLs on Cloudinary so card faces
 * don't depend on Twitter/Substack hotlinks that 404 or block embeds.
 */
export async function hostCardImages(urls: string[]): Promise<{
  hosted: string[]
  map: Map<string, string>
}> {
  const map = new Map<string, string>()
  const hosted: string[] = []
  const unique = [...new Set(urls.map(url => url.trim()).filter(Boolean))].slice(0, MAX_CARD_IMAGES)
  await Promise.all(unique.map(async url => {
    // Already on our CDN — never re-fetch / re-upload.
    if (/res\.cloudinary\.com\//i.test(url)) {
      map.set(url, url)
      hosted.push(url)
      return
    }
    const next = await mirrorCardImage(url)
    if (!next) return
    map.set(url, next)
    hosted.push(next)
  }))
  return { hosted: [...new Set(hosted)], map }
}

/** Rewrite known source URLs in HTML to their hosted Cloudinary counterparts. */
export function rewriteCardImageUrls(html: string, map: Map<string, string>): string {
  let next = html
  for (const [from, to] of map) {
    if (!from || !to || from === to) continue
    next = next.split(from).join(to)
  }
  return next
}

/** Which default face treatment this object type should use. */
export type CardFaceKind = 'cover' | 'postcard' | 'quadrant' | 'checker'

export function cardFaceKindForType(type?: string | null): CardFaceKind {
  if (type === 'postcard') return 'postcard'
  if (type === 'page' || type === 'zine' || type === 'scroll') return 'cover'
  if (type === 'gallery') return 'quadrant'
  return 'checker'
}

/** Images the type-specific default face / prompt should cite. */
export function defaultCardImageUrls(
  type: string | null | undefined,
  publishedSource: string | null | undefined,
): string[] {
  if (type === 'gallery') return extractRelatedFormPreviewImages(publishedSource, MAX_CARD_IMAGES)
  if (type === 'page' || type === 'zine' || type === 'scroll' || type === 'postcard') {
    return extractArtifactPreviewImages(publishedSource, 1)
  }
  return []
}

/**
 * Four images from one Related Forms cluster in a Moodboard.
 * Prefers the richest Similar Form node strip, then form page `f1`, then any imgs.
 */
export function extractRelatedFormPreviewImages(
  source: string | null | undefined,
  limit = MAX_CARD_IMAGES,
): string[] {
  if (!source || limit <= 0) return []

  const groups = [...source.matchAll(
    /<div\b[^>]*class="[^"]*\brelated-group\b[^"]*"[^>]*aria-label="([^"]*)"[^>]*>([\s\S]*?)<\/div>/gi,
  )]
  const formInner = groups.find(([, label]) => /form/i.test(label || ''))?.[2] || ''

  if (formInner) {
    let best: string[] = []
    for (const node of formInner.matchAll(/<a\b[^>]*class="[^"]*\bnode\b[^"]*"[^>]*>[\s\S]*?<\/a>/gi)) {
      const urls = extractCardImageUrls(node[0], limit)
      if (urls.length > best.length) best = urls
      if (best.length >= limit) break
    }
    if (best.length > 0) return best.slice(0, limit)
  }

  const formPage = source.match(
    /<section\b[^>]*class="[^"]*\bpage\b[^"]*"[^>]*data-page="f\d+"[^>]*>[\s\S]*?<\/section>/i,
  )?.[0]
  if (formPage) {
    const fromPage = extractCardImageUrls(formPage, limit)
    if (fromPage.length) return fromPage
  }

  return extractCardImageUrls(source, limit)
}

function padImageUrls(urls: string[], count: number): string[] {
  if (urls.length === 0) return []
  const out: string[] = []
  for (let i = 0; i < count; i += 1) out.push(urls[i % urls.length])
  return out
}

export function defaultCardPrompt(input: {
  title: string
  type?: string | null
  typeLabel?: string
  coverImageUrl?: string | null
  /** Explicit face images (Surf: 1, Moodboard: up to 4). */
  imageUrls?: string[] | null
}): string {
  const title = input.title || 'Untitled'
  const typeLabel = input.typeLabel || ''
  const kind = cardFaceKindForType(input.type)
  const urls = (input.imageUrls || [])
    .map(url => url.trim())
    .filter(Boolean)
  const cover = (input.coverImageUrl || urls[0] || '').trim()

  if (kind === 'postcard') {
    return [
      '3:2 postcard cover — the same postcard face as the object, shrunk, no title.',
      typeLabel ? `Type: ${typeLabel}` : '',
      'Same background, outline, and sheen as the large card. No title, avatar, or buttons.',
      cover ? `Image: ${cover}` : 'Image: (paste a url)',
    ].filter(Boolean).join('\n')
  }

  if (kind === 'cover') {
    return [
      'Square card face for this Player / Scroll.',
      `Title: ${title}`,
      typeLabel ? `Type: ${typeLabel}` : '',
      'Full-bleed image edge to edge (object-fit: cover). No chrome, meta, buttons, or title text.',
      cover ? `Image: ${cover}` : 'Image: (paste a url)',
    ].filter(Boolean).join('\n')
  }

  if (kind === 'quadrant') {
    const quad = urls.slice(0, MAX_CARD_IMAGES)
    return [
      'Square card face for this Moodboard.',
      `Title: ${title}`,
      typeLabel ? `Type: ${typeLabel}` : '',
      'Four-image 2×2, each cell full-bleed. No chrome, meta, buttons, or title text.',
      quad.length
        ? ['Images:', ...quad.map((url, index) => `${index + 1}. ${url}`)].join('\n')
        : 'Images: (paste up to four urls)',
    ].filter(Boolean).join('\n')
  }

  return [
    'Square card face for this object.',
    `Title: ${title}`,
    typeLabel ? `Type: ${typeLabel}` : '',
    'Default: a quiet checkerboard grid, edge to edge. No chrome, meta, buttons, or title text.',
    'If the maker asks for a different face, follow them — do not force the checkerboard.',
    cover ? `Optional image: ${cover}` : 'To use an image instead, paste a url.',
  ].filter(Boolean).join('\n')
}

function cardDocument(title: string, bodyCss: string, bodyHtml: string) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<style>
  html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; }
  body {
    position: relative;
    background: #141414;
  }
${bodyCss}
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`
}

function checkerFaceHtml(titleRaw: string) {
  const title = escapeHtml(titleRaw || 'Untitled')
  return cardDocument(
    title,
    `  html, body { background: #0a0a0a; }
  .board {
    position: absolute;
    inset: 0;
    background-color: #0a0a0a;
    background-image: repeating-conic-gradient(#1c1c1c 0% 25%, #0a0a0a 0% 50%);
    background-size: 16px 16px;
  }`,
    '<span class="board" aria-hidden="true"></span>',
  )
}

function coverFaceHtml(titleRaw: string, coverUrl: string, animated = false, motionSeconds = 14) {
  const title = escapeHtml(titleRaw || 'Untitled')
  return cardDocument(
    title,
    `${animated ? `  @keyframes sand-cover-drift {
    from { transform: scale(1.04) translate3d(0, 0, 0); }
    to { transform: scale(1.2) translate3d(-4%, -3%, 0); }
  }
` : ''}  img.cover {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transform-origin: 32% 42%;
    ${animated ? `animation: sand-cover-drift ${Math.max(4, Math.min(60, motionSeconds))}s ease-in-out infinite alternate; will-change: transform;` : ''}
  }`,
    `<img class="cover${animated ? ' is-animated' : ''}" src="${escapeAttr(coverUrl)}" alt="" />`,
  )
}

function quadrantFaceHtml(titleRaw: string, urls: string[]) {
  const title = escapeHtml(titleRaw || 'Untitled')
  const cells = padImageUrls(urls, MAX_CARD_IMAGES)
    .map(url => `<img src="${escapeAttr(url)}" alt="" />`)
    .join('\n  ')
  return cardDocument(
    title,
    `  .quad {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr;
    gap: 0;
  }
  .quad img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }`,
    `<div class="quad" aria-hidden="true">
  ${cells}
</div>`,
  )
}

export function defaultCardHtml(input: {
  title: string
  type?: string | null
  coverImageUrl?: string | null
  imageUrls?: string[] | null
  avatarUrl?: string | null
  aura?: string | null
  aiFacet?: AiFacetSettings | null
  animatedCover?: boolean
  coverMotionSeconds?: number
}): string {
  const kind = cardFaceKindForType(input.type)
  const urls = (input.imageUrls || [])
    .map(url => url.trim())
    .filter(Boolean)
  const cover = (input.coverImageUrl || urls[0] || '').trim()

  if ((kind === 'cover' || kind === 'postcard') && cover) {
    return coverFaceHtml(input.title, cover, input.animatedCover, input.coverMotionSeconds)
  }

  if (kind === 'quadrant' && urls.length > 0) {
    return quadrantFaceHtml(input.title, urls)
  }

  return checkerFaceHtml(input.title)
}

/** Saved custom face wins; otherwise the type-specific default HTML. */
export function resolvedCardSource(input: {
  cardSource?: string | null
  title: string
  type?: string | null
  coverImageUrl?: string | null
  imageUrls?: string[] | null
  avatarUrl?: string | null
  aura?: string | null
  aiFacet?: AiFacetSettings | null
  animatedCover?: boolean
  coverMotionSeconds?: number
}): string {
  if (input.cardSource?.trim()) return input.cardSource
  return defaultCardHtml(input)
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escapeAttr(value: string) {
  return escapeHtml(value).replace(/'/g, '&#39;')
}

/** Build the Edit-card URL for a thing, preserving path and forcing object rail open. */
export function artifactCardEditHref(href: string) {
  const [path, query = ''] = href.split('?')
  const params = new URLSearchParams(query)
  params.set('object', '1')
  params.set('card', '1')
  params.set('edit', '1')
  return `${path}?${params.toString()}`
}
