/** Shared Taste.Tennis scoring vocabulary. Scores are 1–3. */
export const SCORE_WORDS = ['Tasteless', 'Appropriate', 'Tasteful'] as const
export const SCORE_MIN = 1
export const SCORE_MAX = 3
export const SCORE_COUNT = 3

export function isValidScore(score: number): score is 1 | 2 | 3 {
  return Number.isInteger(score) && score >= SCORE_MIN && score <= SCORE_MAX
}

export function emptyHistogram(): number[] {
  return Array(SCORE_COUNT).fill(0)
}

/** Remap legacy 1–5 votes onto the 1–3 scale. */
export function remapLegacyScore(score: number): number {
  if (score <= 1) return 1
  if (score === 2 || score === 3) return 2
  return 3
}
