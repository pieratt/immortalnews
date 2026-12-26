/**
 * Natural-language intent to draw / generate an image via FAL.
 * Kept separate from object-template sniffing so "make a gallery" still wins.
 */

export type SandImageIntent = {
  kind: 'image'
  /** Prompt cleaned for the image model (URLs stripped when they're just seed links). */
  imagePrompt: string
}

/** "draw me a…" / "sketch a…" — not "draw conclusions". */
const IMAGE_VERB =
  /\b(?:draw|sketch|paint|illustrate|render)(?:\s+me)?(?:\s+an?)?\s+(?!conclusions?\b|from\b|on\b|upon\b|attention\b)/i

const MAKE_IMAGE =
  /\b(?:make|create|generate|craft|design)\s+(?:me\s+)?(?:an?\s+)?(?:image|picture|illustration|drawing|artwork|art\s*piece|photo|poster|thumbnail|wallpaper)\b/i

const COVER_ART =
  /\b(?:original\s+)?cover(?:\s+art)?\b|\b(?:album|playlist|surf|gallery)\s+cover\b|\bcover\s+(?:image|illustration|artwork)\b/i

const AI_IMAGE = /\b(?:ai\s+)?(?:image|art)\s+(?:of|for|from)\b|\btext[- ]to[- ]image\b/i

/** Template words that mean this is an object build, not a lone image request. */
const OBJECT_TEMPLATE =
  /\b(?:galler(?:y|ies)|moodboards?|surfs?|collections?|sandbox(?:es)?|articles?|top\s*fives?|analys[ei]s|zines?|playlists?|postcards?|scrolls?)\b/i

function looksLikePromptImageUrl(url: string) {
  return /\.(avif|gif|jpe?g|png|webp)(?:\?|#|$)/i.test(url)
    || /\/image\//i.test(url)
    || /\/photo-[a-z0-9_-]+/i.test(url)
    || /profile_images|twimg|cloudinary|imgur|substackcdn|googleusercontent|pinimg|unsplash|imgix|cloudfront/i.test(url)
}

function promptHasImageUrl(text: string) {
  for (const match of text.matchAll(/https?:\/\/[^\s"'<>)\]]+/gi)) {
    const url = match[0].replace(/[),.;]+$/g, '')
    if (looksLikePromptImageUrl(url)) return true
  }
  return false
}

export function detectSandImageIntent(prompt: string): SandImageIntent | null {
  const text = prompt.replace(/\s+/g, ' ').trim()
  if (!text) return null

  // Explicit object templates win — "make a gallery of cats" is not Flux.
  // Cover-art asks may mention Surf/gallery and still mean an image.
  if (OBJECT_TEMPLATE.test(text) && !COVER_ART.test(text)) return null

  // A pasted image file + "use/change the cover" is applying that URL,
  // not asking Flux to invent pixels.
  const generatingPixels = IMAGE_VERB.test(text)
    || MAKE_IMAGE.test(text)
    || AI_IMAGE.test(text)
  if (promptHasImageUrl(text) && !generatingPixels) return null

  const wantsImage = generatingPixels || COVER_ART.test(text)

  if (!wantsImage) return null

  // Prefer the descriptive tail after the ask; fall back to full text.
  let imagePrompt = text
    .replace(/^[\s\S]{0,80}?\b(?:draw|sketch|paint|illustrate|render)(?:\s+me)?(?:\s+an?)?\s+/i, '')
    .replace(/^[\s\S]{0,80}?\b(?:make|create|generate|craft|design)\s+(?:me\s+)?(?:an?\s+)?(?:image|picture|illustration|drawing|artwork|art\s*piece|photo|poster|thumbnail|wallpaper|cover(?:\s+art)?)\s+(?:of|for|from|that|which)?\s*/i, '')
    .trim()

  if (imagePrompt.length < 8) imagePrompt = text
  // Drop bare URLs from the Flux prompt — they're for context, not pixels.
  imagePrompt = imagePrompt
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200)

  if (!imagePrompt) return null
  return { kind: 'image', imagePrompt }
}
