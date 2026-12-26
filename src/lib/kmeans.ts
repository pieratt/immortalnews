// Tiny k-means implementation tuned for normalized semantic embeddings.
//
// Caption text embeddings sit on a unit-ish hypersphere, so cosine
// distance is the natural metric. We L2-normalize centroids at every
// iteration; that makes Euclidean k-means behave like spherical k-means
// without the extra bookkeeping.
//
// Lloyd's algorithm with kmeans++ seeding and early-stop on stable
// assignments. Adequate for the ≤10k image library size we expect per
// user. If a user crosses into the 50k+ regime we can swap in mini-
// batch or move clustering server-side off the request thread.

export type KmeansResult = {
  centroids: number[][]            // [k][dim]
  assignments: number[]            // [n] in [0, k)
  iterations: number
  clusters: number[][]             // [k] → indexes into the original input
}

export function kmeans(
  vectors: number[][],
  k: number,
  opts: { maxIters?: number; seed?: number } = {},
): KmeansResult {
  if (!vectors.length || k <= 0) throw new Error('kmeans: empty input or invalid k')
  if (k >= vectors.length) {
    return {
      centroids: vectors.map(v => normalize([...v])),
      assignments: vectors.map((_, i) => i),
      iterations: 0,
      clusters: vectors.map((_, i) => [i]),
    }
  }
  const dim = vectors[0].length
  const maxIters = opts.maxIters ?? 50
  const rand = mulberry32(opts.seed ?? 1337)

  const centroids = kppSeed(vectors, k, rand)
  const assignments = new Array<number>(vectors.length).fill(-1)

  let iter = 0
  for (; iter < maxIters; iter++) {
    let changed = 0
    // assign
    for (let i = 0; i < vectors.length; i++) {
      const v = vectors[i]
      let best = 0
      let bestSim = -Infinity
      for (let c = 0; c < k; c++) {
        const sim = dot(v, centroids[c])
        if (sim > bestSim) { bestSim = sim; best = c }
      }
      if (assignments[i] !== best) { assignments[i] = best; changed++ }
    }
    if (changed === 0) break

    // recompute centroids
    const sums = Array.from({ length: k }, () => new Array<number>(dim).fill(0))
    const counts = new Array<number>(k).fill(0)
    for (let i = 0; i < vectors.length; i++) {
      const c = assignments[i]
      counts[c]++
      const v = vectors[i]
      const s = sums[c]
      for (let d = 0; d < dim; d++) s[d] += v[d]
    }
    for (let c = 0; c < k; c++) {
      if (counts[c] === 0) {
        // empty cluster — reseed to the vector farthest from any centroid
        let farthest = 0
        let farthestDist = -Infinity
        for (let i = 0; i < vectors.length; i++) {
          const d = 1 - dot(vectors[i], centroids[assignments[i]])
          if (d > farthestDist) { farthestDist = d; farthest = i }
        }
        centroids[c] = normalize([...vectors[farthest]])
      } else {
        for (let d = 0; d < dim; d++) sums[c][d] /= counts[c]
        centroids[c] = normalize(sums[c])
      }
    }
  }

  const clusters: number[][] = Array.from({ length: k }, () => [])
  for (let i = 0; i < vectors.length; i++) clusters[assignments[i]].push(i)

  return { centroids, assignments, iterations: iter, clusters }
}

// Default first-pass cluster count. Owner spec: 64 is the sweet spot
// between "readable rail" and "actually finds discrete groups". The
// previous √(n/2) heuristic produced too few clusters for big libraries
// and pinned bands of mostly-the-same image-style together.
export const DEFAULT_K = 64

/**
 * Adaptive choice of k. We fix the default to DEFAULT_K so the
 * first pass always feels like a real taxonomy instead of 4–6
 * mega-clusters. The √(n/2) heuristic only kicks in for very small
 * libraries (where 64 would over-cluster).
 */
export function chooseK(n: number, min = 4, max = 80): number {
  if (n >= DEFAULT_K * 4) return Math.min(max, DEFAULT_K)
  // Small library — fall back to the old heuristic so clusters stay
  // sensible at e.g. 200 images (would chop into 5–10 instead of 64).
  const k = Math.round(Math.sqrt(n / 2))
  return Math.max(min, Math.min(max, Math.min(DEFAULT_K, k)))
}

export function cosineSim(a: number[], b: number[]): number {
  return dot(a, b)
}

function dot(a: number[], b: number[]): number {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}

function normalize(v: number[]): number[] {
  let mag = 0
  for (let i = 0; i < v.length; i++) mag += v[i] * v[i]
  mag = Math.sqrt(mag) || 1
  for (let i = 0; i < v.length; i++) v[i] /= mag
  return v
}

function kppSeed(vectors: number[][], k: number, rand: () => number): number[][] {
  const centroids: number[][] = []
  const firstIdx = Math.floor(rand() * vectors.length)
  centroids.push(normalize([...vectors[firstIdx]]))
  const dist = new Array<number>(vectors.length).fill(Infinity)

  for (let i = 1; i < k; i++) {
    let totalWeight = 0
    for (let n = 0; n < vectors.length; n++) {
      const d = 1 - dot(vectors[n], centroids[i - 1])
      if (d < dist[n]) dist[n] = d
      totalWeight += dist[n]
    }
    let pick = rand() * totalWeight
    let chosen = vectors.length - 1
    for (let n = 0; n < vectors.length; n++) {
      pick -= dist[n]
      if (pick <= 0) { chosen = n; break }
    }
    centroids.push(normalize([...vectors[chosen]]))
  }
  return centroids
}

function mulberry32(seed: number) {
  let s = seed >>> 0
  return function () {
    s = (s + 0x6d2b79f5) | 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
