/**
 * Rest-pose scatter for gallery cards and the featured postcard.
 * Distinct magnitude bands so a small grid doesn't collapse to one left
 * pose and one right pose.
 */
export const SAND_CARD_TILT_BANDS = [1.3, 2.2, 3.1, 3.9, 4.8] as const
export const SAND_CARD_TILT_MAX_DEG = SAND_CARD_TILT_BANDS[SAND_CARD_TILT_BANDS.length - 1]
export const SAND_CARD_TILT_MIN_DEG = SAND_CARD_TILT_BANDS[0]

/** Random 2D tip from the band list, with a little jitter, either direction. */
export function randomSandCardTilt(random: () => number = Math.random): number {
  const band = SAND_CARD_TILT_BANDS[Math.floor(random() * SAND_CARD_TILT_BANDS.length)]
    ?? SAND_CARD_TILT_BANDS[2]
  const jitter = (random() - 0.5) * 0.7
  const sign = random() < 0.5 ? -1 : 1
  return Math.round((sign * (band + jitter)) * 100) / 100
}

/**
 * Pile-sorting nudge: each touch settles the card at a new pose instead of
 * normalizing it. Re-rolls so the move is visible, not a near-repeat.
 */
export function nextSandCardTilt(current: number, random: () => number = Math.random): number {
  let next = randomSandCardTilt(random)
  for (let i = 0; i < 6 && Math.abs(next - current) < 1.8; i += 1) {
    next = randomSandCardTilt(random)
  }
  // Still a near-repeat after re-rolling? Tip the other way — band magnitudes
  // start at ~1.3deg, so a sign flip always reads as a real move.
  if (Math.abs(next - current) < 1.8) next = -next
  return next
}
