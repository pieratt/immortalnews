import 'server-only'
import { AIGatewayError, FAL_IMAGE_MODEL } from './types'

export { FAL_IMAGE_MODEL }

const FAL_NANO_BANANA_2 = 'https://fal.run/fal-ai/nano-banana-2'

export type FalGeneratedImage = {
  url: string
  width?: number
  height?: number
  contentType?: string
}

/**
 * Cheap auth check — list one model. Avoids spending on Flux/Schnell
 * just to validate a pasted key.
 * @see https://fal.ai/docs/api-reference/platform-apis/authentication
 */
export async function validateFalApiKey(apiKey: string) {
  const key = apiKey.trim()
  if (!key) {
    throw new AIGatewayError('credential_required', 'Paste a FAL API key first.', 402)
  }

  let response: Response
  try {
    response = await fetch('https://api.fal.ai/v1/models?limit=1', {
      method: 'GET',
      headers: {
        Authorization: `Key ${key}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(12_000),
    })
  } catch (error) {
    if (error instanceof Error && /abort|timeout/i.test(error.message)) {
      throw new AIGatewayError('timeout', 'FAL did not respond in time. Try again.', 504)
    }
    throw new AIGatewayError(
      'provider_unavailable',
      'Could not reach FAL to validate the key. Try again.',
      502,
    )
  }

  if (response.status === 401 || response.status === 403) {
    throw new AIGatewayError(
      'credential_invalid',
      'Your FAL API key was rejected. Create an API-scope key at fal.ai/dashboard/keys.',
      401,
    )
  }
  if (!response.ok) {
    throw new AIGatewayError(
      'provider_unavailable',
      `FAL could not validate the key (${response.status}). Try again.`,
      502,
    )
  }
}

/** Generate one image with Nano Banana 2 (sync fal.run). */
export async function generateFalImage(args: {
  apiKey: string
  prompt: string
  aspectRatio?: 'auto' | '3:2' | '4:3' | '16:9' | '1:1'
}): Promise<FalGeneratedImage> {
  const prompt = args.prompt.trim().slice(0, 1200)
  if (!prompt) {
    throw new AIGatewayError('invalid_response', 'Describe the image you want.', 400)
  }

  let response: Response
  try {
    response = await fetch(FAL_NANO_BANANA_2, {
      method: 'POST',
      headers: {
        Authorization: `Key ${args.apiKey.trim()}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        prompt,
        num_images: 1,
        aspect_ratio: args.aspectRatio || '3:2',
        output_format: 'jpeg',
        resolution: '1K',
        limit_generations: true,
      }),
      signal: AbortSignal.timeout(120_000),
    })
  } catch (error) {
    if (error instanceof Error && /abort|timeout/i.test(error.message)) {
      throw new AIGatewayError('timeout', 'FAL.AI image generation timed out. Try again.', 504)
    }
    throw new AIGatewayError('provider_unavailable', 'Could not reach FAL. Try again.', 502)
  }

  if (response.status === 401 || response.status === 403) {
    throw new AIGatewayError(
      'credential_invalid',
      'Your FAL API key was rejected. Replace it in Settings.',
      401,
    )
  }
  if (!response.ok) {
    throw new AIGatewayError(
      'provider_unavailable',
      `FAL image generation failed (${response.status}).`,
      response.status >= 500 ? 502 : response.status,
    )
  }

  const data = await response.json().catch(() => null) as {
    images?: Array<{ url?: string; width?: number; height?: number; content_type?: string }>
  } | null
  const image = data?.images?.find(item => item?.url)
  if (!image?.url) {
    throw new AIGatewayError('invalid_response', 'FAL returned no image. Try a different prompt.', 502)
  }
  return {
    url: image.url,
    width: image.width,
    height: image.height,
    contentType: image.content_type,
  }
}
