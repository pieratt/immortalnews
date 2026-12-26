import OpenAI from 'openai'

export const KARPATHY_TEXT_EMBED_DIM = 1536
const CAPTION_MODEL = 'gpt-4o-mini'
const EMBED_MODEL = 'text-embedding-3-small'
const OPENAI_TIMEOUT_MS = 20_000

const CAPTION_SYSTEM_PROMPT = `You are a visual cataloguer.
For each image, write ONE compact descriptive sentence (12-25 words) that captures:
- the SUBJECT (what is in the image)
- the MEDIUM (photo, illustration, diagram, screenshot, painting, product image, book cover, etc.)
- the VISUAL STYLE (palette, composition, mood, era hints)
Avoid value judgments, brand names you can't verify, or speculation about who made it.
Reply with ONLY the sentence. No preamble.`

const FORM_CAPTION_SYSTEM_PROMPT = `You are a formal visual analyst.
Write ONE compact sentence (12-30 words) describing ONLY how this image looks:
- composition and spatial arrangement
- palette, contrast, light, and tonal weight
- silhouette, line, geometry, scale, repetition, and texture
- medium or image-making treatment when visually evident
Ignore names, franchises, characters, story, symbolism, and subject identity. Generic shape words such as face, figure, building, landscape, or object are allowed only when needed to explain the composition. The caption must let visually similar images from unrelated topics cluster together.
Reply with ONLY the sentence. No preamble.`

export type CaptionEmbedResult = {
  caption: string | null
  embedding: number[] | null
  error: string | null
  unauthorized: boolean
}

function openaiClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('OPENAI_API_KEY not configured')
  return new OpenAI({ apiKey, timeout: OPENAI_TIMEOUT_MS, maxRetries: 1 })
}

export async function captionImageUrl(
  client: OpenAI,
  imageUrl: string,
  mode: 'catalog' | 'form' = 'catalog',
): Promise<string> {
  const res = await client.chat.completions.create({
    model: CAPTION_MODEL,
    temperature: 0.3,
    max_tokens: 80,
    messages: [
      { role: 'system', content: mode === 'form' ? FORM_CAPTION_SYSTEM_PROMPT : CAPTION_SYSTEM_PROMPT },
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: imageUrl, detail: 'low' } },
        ],
      },
    ],
  })
  const caption = (res.choices[0]?.message?.content || '').trim()
  if (!caption) throw new Error('caption returned empty text')
  return caption
}

export async function embedCaption(
  client: OpenAI,
  caption: string,
): Promise<number[]> {
  const res = await client.embeddings.create({
    model: EMBED_MODEL,
    input: caption.slice(0, 4000),
  })
  const embedding = res.data[0]?.embedding
  if (!Array.isArray(embedding) || embedding.length !== KARPATHY_TEXT_EMBED_DIM) {
    throw new Error(`text embedding unexpected shape (dim=${embedding?.length})`)
  }
  return embedding
}

export async function captionAndEmbedImageUrl(imageUrl: string): Promise<CaptionEmbedResult> {
  const client = openaiClient()
  try {
    const caption = await captionImageUrl(client, imageUrl)
    const embedding = await embedCaption(client, caption)
    return { caption, embedding, error: null, unauthorized: false }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return {
      caption: null,
      embedding: null,
      error: message,
      unauthorized: /\b(401|403)\b|unauthor|api key/i.test(message),
    }
  }
}

export async function captionAndEmbedBatch(
  items: Array<string | { imageUrl: string; sourceText?: string | null }>,
  concurrency = 4,
): Promise<{
  results: CaptionEmbedResult[]
  lastError: string | null
  unauthorized: boolean
}> {
  const normalized = items.map(item => typeof item === 'string' ? { imageUrl: item, sourceText: '' } : item)
  const client = openaiClient()
  const results: CaptionEmbedResult[] = normalized.map(() => ({
    caption: null,
    embedding: null,
    error: null,
    unauthorized: false,
  }))
  let cursor = 0
  let lastError: string | null = null
  let unauthorized = false

  async function worker() {
    while (true) {
      const i = cursor++
      if (i >= normalized.length) return
      try {
        const item = normalized[i]
        const caption = await captionImageUrl(client, item.imageUrl)
        const text = [caption, item.sourceText?.slice(0, 1200)].filter(Boolean).join(' — ')
        const embedding = await embedCaption(client, text)
        results[i] = { caption, embedding, error: null, unauthorized: false }
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        results[i] = {
          caption: null,
          embedding: null,
          error: message,
          unauthorized: /\b(401|403)\b|unauthor|api key/i.test(message),
        }
      }
      const result = results[i]
      if (result.error) lastError = result.error
      if (result.unauthorized) unauthorized = true
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, normalized.length) }, worker))
  return { results, lastError, unauthorized }
}

/**
 * Gallery Form pass: caption every image by appearance alone, then embed the
 * captions in bulk. Keeping subject identity out of the caption is what lets
 * visual rhymes cross keyword/source-material boundaries.
 */
export async function captionAndEmbedFormBatch(
  imageUrls: string[],
  concurrency = 4,
  onProgress?: (done: number, total: number) => Promise<void> | void,
): Promise<{
  results: CaptionEmbedResult[]
  lastError: string | null
  unauthorized: boolean
}> {
  const client = openaiClient()
  const results: CaptionEmbedResult[] = imageUrls.map(() => ({
    caption: null,
    embedding: null,
    error: null,
    unauthorized: false,
  }))
  let cursor = 0
  let done = 0
  let lastError: string | null = null
  let unauthorized = false

  async function worker() {
    while (true) {
      const i = cursor++
      if (i >= imageUrls.length) return
      try {
        const caption = await captionImageUrl(client, imageUrls[i], 'form')
        results[i] = { caption, embedding: null, error: null, unauthorized: false }
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        const isUnauthorized = /\b(401|403)\b|unauthor|api key/i.test(message)
        results[i] = {
          caption: null,
          embedding: null,
          error: message,
          unauthorized: isUnauthorized,
        }
        lastError = message
        if (isUnauthorized) unauthorized = true
      }
      done++
      await onProgress?.(done, imageUrls.length)
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, imageUrls.length) }, worker))

  const captioned = results
    .map((result, index) => ({ result, index }))
    .filter(row => !!row.result.caption)
  const EMBED_CHUNK = 100
  for (let start = 0; start < captioned.length; start += EMBED_CHUNK) {
    const chunk = captioned.slice(start, start + EMBED_CHUNK)
    try {
      const response = await client.embeddings.create({
        model: EMBED_MODEL,
        input: chunk.map(row => row.result.caption as string),
      })
      chunk.forEach((row, chunkIndex) => {
        const embedding = response.data[chunkIndex]?.embedding
        if (Array.isArray(embedding) && embedding.length === KARPATHY_TEXT_EMBED_DIM) {
          results[row.index] = { ...results[row.index], embedding }
        } else {
          results[row.index] = {
            ...results[row.index],
            error: `text embedding unexpected shape (dim=${embedding?.length})`,
          }
        }
      })
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      lastError = message
      if (/\b(401|403)\b|unauthor|api key/i.test(message)) unauthorized = true
      for (const row of chunk) results[row.index] = { ...results[row.index], error: message }
    }
  }

  return { results, lastError, unauthorized }
}
