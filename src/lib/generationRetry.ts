/** Client-only stash so the utility bar can retry a build that never got an attemptId (e.g. BYOK gate). */

export const GENERATION_RETRY_KEY = 'sand-generation-retry'

export type GenerationRetry = {
  artifactId: string
  endpoint: string
  payload: Record<string, unknown>
  title?: string
}

export function stashGenerationRetry(input: GenerationRetry) {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(GENERATION_RETRY_KEY, JSON.stringify({
      artifactId: input.artifactId,
      endpoint: input.endpoint,
      payload: input.payload,
      title: input.title || 'Object',
    }))
  } catch {
    // Private mode / quota — Try Again will fall back to the composer event.
  }
}

export function readGenerationRetry(artifactId?: string): GenerationRetry | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(GENERATION_RETRY_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as GenerationRetry
    if (!parsed?.artifactId || !parsed?.endpoint || !parsed?.payload) return null
    if (artifactId && parsed.artifactId !== artifactId) return null
    return parsed
  } catch {
    return null
  }
}

export function clearGenerationRetry() {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(GENERATION_RETRY_KEY)
  } catch {
    /* ignore */
  }
}
