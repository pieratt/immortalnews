/**
 * Pure verdict computation for Taste.Tennis — shared by the profile UI,
 * OG images, and page metadata. Works from a bare vote list on the 1–3 scale.
 */
export type VerdictVote = { score: number; choiceId: number }

export type Verdict = {
  n: number
  generosity: number
  decisivenessPct: number
  sensitivity: number | null
  generosityWord: 'generous' | 'measured' | 'severe'
  sensitivityWord: 'empath' | 'pragmatist' | 'formalist' | null
  verdict: string
  statement: string | null
}

export function computeVerdict(votes: VerdictVote[]): Verdict | null {
  const n = votes.length
  if (n < 10) return null

  const mean = votes.reduce((s, v) => s + v.score, 0) / n
  const extremes = votes.filter((v) => v.score === 1 || v.score === 3).length / n

  const byChoice = new Map<number, number[]>()
  for (const v of votes) {
    const arr = byChoice.get(v.choiceId) || []
    arr.push(v.score)
    byChoice.set(v.choiceId, arr)
  }
  const spreads: number[] = []
  for (const scores of byChoice.values()) {
    if (scores.length < 2) continue
    const m = scores.reduce((s, x) => s + x, 0) / scores.length
    spreads.push(Math.sqrt(scores.reduce((s, x) => s + (x - m) ** 2, 0) / scores.length))
  }
  const sensitivity = spreads.length ? spreads.reduce((s, x) => s + x, 0) / spreads.length : null

  // Thresholds retuned for 1–3 (midpoint 2)
  const generosityWord = mean >= 2.25 ? 'generous' : mean <= 1.75 ? 'severe' : 'measured'
  const sensitivityWord =
    sensitivity === null ? null : sensitivity >= 0.55 ? 'empath' : sensitivity < 0.3 ? 'formalist' : 'pragmatist'

  const statement =
    sensitivityWord === 'empath'
      ? 'You judge the room, not the object.'
      : sensitivityWord === 'formalist'
      ? 'You judge the object, wherever it goes.'
      : sensitivityWord === 'pragmatist'
      ? 'You weigh the object against the room.'
      : null

  return {
    n,
    generosity: Math.round(mean * 100) / 100,
    decisivenessPct: Math.round(extremes * 100),
    sensitivity: sensitivity !== null ? Math.round(sensitivity * 100) / 100 : null,
    generosityWord,
    sensitivityWord,
    verdict: sensitivityWord ? `a ${generosityWord} ${sensitivityWord}` : generosityWord,
    statement,
  }
}

export const STAT_NOTES: Array<{ label: string; note: string }> = [
  {
    label: 'Generosity',
    note: 'The average score you hand out, 1\u20133. High means you find taste everywhere; low means little impresses you.',
  },
  {
    label: 'Decisiveness',
    note: 'How often you vote at the extremes (Tasteless or Tasteful) instead of Appropriate. High means strong verdicts; low means you hedge.',
  },
  {
    label: 'Context Sensitivity',
    note: 'How much the same object\u2019s score changes when the room changes. High means you judge the room (the empath); low means you judge the object itself, wherever it goes (the formalist).',
  },
  {
    label: 'Independence',
    note: 'Your average distance from the crowd\u2019s score on the same combinations. High means you disagree with consensus; low means you are the consensus.',
  },
]
