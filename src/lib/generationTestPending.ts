/** Client stash for a prompt/cover Test that has not been Saved yet. */

export const GENERATION_TEST_PENDING_KEY = 'sand-generation-test-pending'

export type GenerationTestPending = {
  artifactId: string
  /** object = PROMPT.md / HTML revision; card = cover CARD.md face. */
  kind?: 'object' | 'card'
  draftPrompt: string
  /** Object Test: restore currentRevisionId on Discard. */
  previousRevisionId?: string
  /** Restore the left-nav title if the maker discards the test revision. */
  previousTitle?: string
  /** Card Test: HTML face to commit on Save. */
  draftCardSource?: string
  /** Card Test: restore preview + editor on Discard. */
  previousCardPrompt?: string
  previousCardSource?: string | null
}

export function stashGenerationTestPending(input: GenerationTestPending) {
  if (typeof window === 'undefined') return
  try {
    const kind = input.kind === 'card' ? 'card' : 'object'
    sessionStorage.setItem(GENERATION_TEST_PENDING_KEY, JSON.stringify({
      artifactId: input.artifactId.slice(0, 64),
      kind,
      draftPrompt: input.draftPrompt.slice(0, 40_000),
      ...(kind === 'object' && input.previousRevisionId
        ? { previousRevisionId: input.previousRevisionId.slice(0, 64) }
        : {}),
      ...(input.previousTitle
        ? { previousTitle: input.previousTitle.slice(0, 120) }
        : {}),
      ...(kind === 'card' && input.draftCardSource
        ? { draftCardSource: input.draftCardSource.slice(0, 200_000) }
        : {}),
      ...(kind === 'card'
        ? {
          previousCardPrompt: (input.previousCardPrompt || '').slice(0, 40_000),
          previousCardSource: input.previousCardSource
            ? input.previousCardSource.slice(0, 200_000)
            : null,
        }
        : {}),
    }))
  } catch {
    // Private mode / quota — Save from the bar will be unavailable.
  }
}

export function readGenerationTestPending(artifactId?: string): GenerationTestPending | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(GENERATION_TEST_PENDING_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as GenerationTestPending
    if (!parsed?.artifactId || !parsed?.draftPrompt) return null
    if (artifactId && parsed.artifactId !== artifactId) return null
    const kind = parsed.kind === 'card' ? 'card' : 'object'
    if (kind === 'object' && !parsed.previousRevisionId) return null
    if (kind === 'card' && !parsed.draftCardSource) return null
    return { ...parsed, kind }
  } catch {
    return null
  }
}

export function clearGenerationTestPending() {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(GENERATION_TEST_PENDING_KEY)
  } catch {
    /* ignore */
  }
}
