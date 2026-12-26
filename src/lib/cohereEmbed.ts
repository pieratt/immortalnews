/**
 * Cohere multimodal image embeddings (CLIP-style, 1024-d).
 * Stored on ArchiveClip — not Image.embedding, which is caption text-embed.
 */

const ENDPOINT = 'https://api.cohere.com/v2/embed'
export const COHERE_CLIP_DIM = 1024
const MODEL = 'embed-english-v3.0'

export type EmbedResult = { embedding: number[]; dim: number }

export async function embedImage(dataUri: string): Promise<EmbedResult> {
  const apiKey = process.env.COHERE_API_KEY
  if (!apiKey) throw new Error('COHERE_API_KEY not configured')

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      input_type: 'image',
      embedding_types: ['float'],
      images: [dataUri],
    }),
  })
  if (!res.ok) {
    const txt = await res.text().catch(() => '')
    throw new Error(`Cohere embed failed: ${res.status} ${txt.slice(0, 200)}`)
  }
  const json = await res.json() as { embeddings?: { float?: number[][] } }
  const vec = json.embeddings?.float?.[0]
  if (!Array.isArray(vec) || vec.length !== COHERE_CLIP_DIM) {
    throw new Error(`Cohere embed: unexpected shape (dim=${vec?.length})`)
  }
  return { embedding: vec, dim: COHERE_CLIP_DIM }
}
