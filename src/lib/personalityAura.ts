/**
 * Deterministic, letter-free avatar washes for /things feed rows.
 * Mix of radial / linear / conic stacks so each handle feels distinct.
 */

function hashSeed(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function hsl(h: number, s: number, l: number, a = 1) {
  return a < 1 ? `hsla(${h % 360} ${s}% ${l}% / ${a})` : `hsl(${h % 360} ${s}% ${l}%)`
}

export function personalityAura(seed: string): string {
  const h = hashSeed((seed || 'wvrld').toLowerCase())
  const mode = h % 7
  const a = h % 360
  const b = (a + 38 + (h % 70)) % 360
  const c = (a + 140 + (h % 90)) % 360
  const d = (a + 210 + (h % 50)) % 360
  const e = (a + 300) % 360
  const angle = 20 + (h % 140)

  switch (mode) {
    case 0:
      return [
        `radial-gradient(circle at 28% 22%, ${hsl(a, 95, 68)} 0%, transparent 42%)`,
        `radial-gradient(circle at 78% 70%, ${hsl(c, 90, 55)} 0%, transparent 48%)`,
        `linear-gradient(${angle}deg, ${hsl(b, 88, 48)}, ${hsl(d, 92, 42)})`,
      ].join(', ')
    case 1:
      return `linear-gradient(${angle}deg, ${hsl(a, 96, 62)} 0%, ${hsl(b, 90, 52)} 35%, ${hsl(c, 95, 58)} 68%, ${hsl(d, 88, 46)} 100%)`
    case 2:
      return [
        `conic-gradient(from ${h % 360}deg at 45% 55%, ${hsl(a, 95, 60)}, ${hsl(b, 92, 55)}, ${hsl(c, 90, 50)}, ${hsl(d, 94, 58)}, ${hsl(a, 95, 60)})`,
      ].join(', ')
    case 3:
      return [
        `radial-gradient(ellipse 90% 70% at 15% 85%, ${hsl(e, 95, 62)} 0%, transparent 55%)`,
        `radial-gradient(circle at 85% 15%, ${hsl(a, 98, 70)} 0 18%, transparent 19%)`,
        `linear-gradient(160deg, ${hsl(b, 85, 42)}, ${hsl(c, 90, 50)})`,
      ].join(', ')
    case 4:
      return [
        `linear-gradient(90deg, ${hsl(a, 92, 58)} 0 22%, ${hsl(b, 95, 62)} 22% 48%, ${hsl(c, 90, 52)} 48% 74%, ${hsl(d, 94, 48)} 74% 100%)`,
        `radial-gradient(circle at 50% 50%, transparent 35%, ${hsl(e, 80, 30, 0.35)} 100%)`,
      ].join(', ')
    case 5:
      return [
        `radial-gradient(circle at 50% 0%, ${hsl(a, 96, 66)} 0%, transparent 45%)`,
        `radial-gradient(circle at 0% 100%, ${hsl(c, 92, 54)} 0%, transparent 50%)`,
        `radial-gradient(circle at 100% 80%, ${hsl(e, 90, 58)} 0%, transparent 46%)`,
        `linear-gradient(45deg, ${hsl(b, 85, 40)}, ${hsl(d, 88, 36)})`,
      ].join(', ')
    default:
      return [
        `linear-gradient(${(angle + 90) % 180}deg, ${hsl(a, 94, 60)}, transparent 60%)`,
        `linear-gradient(${angle}deg, ${hsl(c, 90, 52)}, ${hsl(e, 95, 58)})`,
        `radial-gradient(circle at 70% 30%, ${hsl(b, 98, 72)} 0 12%, transparent 13%)`,
      ].join(', ')
  }
}
