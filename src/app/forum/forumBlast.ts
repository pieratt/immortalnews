/**
 * What the bomb does when it goes off. The cuts are the ones from the bombs in
 * Kill Your Darlings: the ground is cut into pieces (rings, stripes, a ladder,
 * squares, a fan, a split), and each piece in its turn turns, slides, flips or
 * shrinks, and comes back.
 *
 * Here the ground is a room, and always the same one: a vast court, far longer
 * than it is wide, with the eye near the back wall, and none of it ever shown
 * outright. The cut is laid out flat around the point of impact and drawn as
 * the eye would see it. Each blast has its own rules: how far it reaches, and
 * whether it stays on the face it hit or turns the corners and climbs the
 * walls. So the shape of the place is only ever guessed at from what lands.
 *
 * The colours are meant to hurt: red, white and black, hazard yellow, hi-vis,
 * hard-edged, like dazzle paint.
 */

const TAU = Math.PI * 2
const INK = '#ededed'
const PAPER = '#0a0a0a'
const RED = '#e8000d'
/** Each blast takes one of these and paints its pieces from it in turn. Red, white and black come up most. */
const PALETTES = [
  [RED, '#ffffff', PAPER],
  [RED, PAPER],
  [RED, '#ffffff'],
  ['#ffffff', PAPER, RED, PAPER],
  [RED, '#ffffff', PAPER],
  ['#ffd400', PAPER],
  ['#ff5a00', PAPER, '#ffffff'],
  ['#d7ff00', PAPER, '#ff2a00'],
  ['#ffffff', PAPER],
]

const BOMB_C = ['plain', 'spec', 'spec', 'inv', 'black'] as const
const BOMB_G = ['ladder', 'ladder', 'stripes', 'rings', 'grid', 'grid', 'fan', 'split'] as const
const BOMB_M: Record<string, string[]> = {
  rings: ['turn', 'zoom'],
  stripes: ['slide', 'flip'],
  ladder: ['slide', 'slide', 'flip'],
  grid: ['flip', 'spin', 'tile', 'zoom'],
  fan: ['turn', 'zoom'],
  split: ['slide', 'open'],
}

/** How far back the eye sits: a thing this deep looks half its size. Shared with the bomb's own flight. */
export const EYE = 900
/** How far a blast may run, measured along the court's surfaces: a patch, a good stretch, or most of the place. */
const REACHES = [2600, 2600, 4400, 7200]
/** The room's sizes are far larger than a page's, so the cut is too. */
const GROW = 6

export type Surface = 'floor' | 'ceiling' | 'wall' | 'side'
type Vec3 = [number, number, number]
type Point = [number, number]

/** The court: vast, four times as long as it is wide, the eye a little below the middle and near the back. */
export const ROOM = { floor: 1500, ceiling: -3300, side: 3000, back: -500, wall: 12500 }

/** Where on the court a bomb landed. */
export type Site = { at: Vec3; surface: Surface }

/** A place on the room's surface to measure from: a point, the face it is on, and two directions along that face. */
type Anchor = {
  p: Vec3
  axis: number
  sign: number
  e1: Vec3
  e2: Vec3
  min: Vec3
  max: Vec3
  /** Whether a drawing laid here turns the court's corners, or carries on flat as if the face had no end. */
  fold: boolean
}

type Piece = { d: number; s: number; i: number; px: number; py: number; loops: Point[][] }

type Blast = {
  anchor: Anchor
  c: string; g: string; m: string
  ang: number; nx: number; ny: number; P: number; seed: number; n: number; reach: number
  t: number; D: number; T: number; life: number
  cols: string[]; pieces: Piece[]
  motes: Array<{ at: Vec3; far: number }>
}

type Ring = { anchor: Anchor; r0: number; r1: number; t: number; T: number }
type Spark = { x: number; y: number; vx: number; vy: number; t: number; T: number; col: string }
type Matrix = [number, number, number, number, number, number]

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
const R = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const mod = (a: number, n: number) => ((a % n) + n) % n
const eo = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3)

/** A small stand-in for the canvas's own transform, so a piece can be moved before it is wrapped onto the room. */
function matrix() {
  let m: Matrix = [1, 0, 0, 1, 0, 0]
  const then = (n: Matrix) => {
    m = [
      m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
      m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
    ]
  }
  const api = {
    translate(x: number, y: number) { then([1, 0, 0, 1, x, y]); return api },
    rotate(a: number) { then([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); return api },
    scale(x: number, y: number) { then([x, 0, 0, y, 0, 0]); return api },
    about(x: number, y: number, f: () => void) { api.translate(x, y); f(); api.translate(-x, -y); return api },
    get value() { return m },
  }
  return api
}

/** Break long edges up, so that a straight line can bend where the room does. */
function fine(loop: Point[], step = 200): Point[] {
  const out: Point[] = []
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i]
    const b = loop[(i + 1) % loop.length]
    const parts = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = 0; k < parts; k++) out.push([a[0] + ((b[0] - a[0]) * k) / parts, a[1] + ((b[1] - a[1]) * k) / parts])
  }
  return out
}

const circle = (r: number, points = 72): Point[] =>
  Array.from({ length: points }, (_, i) => [Math.cos((i / points) * TAU) * r, Math.sin((i / points) * TAU) * r] as Point)

function anchorOf(site: Site): Anchor {
  const min: Vec3 = [-ROOM.side, ROOM.ceiling, ROOM.back]
  const max: Vec3 = [ROOM.side, ROOM.floor, ROOM.wall]
  const p: Vec3 = [
    clamp(site.at[0], min[0], max[0]),
    clamp(site.at[1], min[1], max[1]),
    clamp(site.at[2], min[2], max[2]),
  ]
  if (site.surface === 'floor') { p[1] = max[1]; return { p, axis: 1, sign: -1, e1: [1, 0, 0], e2: [0, 0, 1], min, max, fold: true } }
  if (site.surface === 'ceiling') { p[1] = min[1]; return { p, axis: 1, sign: 1, e1: [1, 0, 0], e2: [0, 0, 1], min, max, fold: true } }
  if (site.surface === 'wall') { p[2] = max[2]; return { p, axis: 2, sign: -1, e1: [1, 0, 0], e2: [0, 1, 0], min, max, fold: true } }
  const right = site.at[0] > 0
  p[0] = right ? max[0] : min[0]
  return { p, axis: 0, sign: right ? -1 : 1, e1: [0, 0, 1], e2: [0, 1, 0], min, max, fold: true }
}

/**
 * From the anchor, go the way (u, v) points for as far as it is long, staying
 * on the room's surface: at an edge, turn the corner and carry on up the next
 * face. This is what wraps a flat drawing onto the room.
 */
function wrap(anchor: Anchor, u: number, v: number): Vec3 {
  const length = Math.hypot(u, v)
  const pos: Vec3 = [anchor.p[0], anchor.p[1], anchor.p[2]]
  if (length < 1e-6) return pos
  const d: Vec3 = [
    (anchor.e1[0] * u + anchor.e2[0] * v) / length,
    (anchor.e1[1] * u + anchor.e2[1] * v) / length,
    (anchor.e1[2] * u + anchor.e2[2] * v) / length,
  ]
  if (!anchor.fold) {
    // Flat: the face is taken to go on for ever, and what runs past a wall is simply past it.
    for (let i = 0; i < 3; i++) pos[i] += d[i] * length
    pos[2] = Math.max(pos[2], -EYE * 0.6)
    return pos
  }
  let axis = anchor.axis
  let sign = anchor.sign
  let left = length
  for (let turn = 0; turn < 8; turn++) {
    let reach = Infinity
    let edge = -1
    let edgeSign = 0
    for (let i = 0; i < 3; i++) {
      if (i === axis || Math.abs(d[i]) < 1e-9) continue
      const t = ((d[i] > 0 ? anchor.max[i] : anchor.min[i]) - pos[i]) / d[i]
      if (t < reach) {
        reach = t
        edge = i
        edgeSign = d[i] > 0 ? -1 : 1
      }
    }
    if (edge < 0 || reach >= left) {
      for (let i = 0; i < 3; i++) pos[i] += d[i] * left
      break
    }
    for (let i = 0; i < 3; i++) pos[i] += d[i] * reach
    left -= reach
    pos[edge] = edgeSign < 0 ? anchor.max[edge] : anchor.min[edge]
    // What was heading into the new face now heads away from the old one.
    d[axis] = sign * Math.abs(d[edge])
    d[edge] = 0
    axis = edge
    sign = edgeSign
  }
  return pos
}

let audio: AudioContext | null = null
function blip(f: number, t: number, type: OscillatorType, v: number, slide?: number) {
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    audio = audio || new Ctor()
    const o = audio.createOscillator()
    const a = audio.createGain()
    const n = audio.currentTime
    o.type = type
    o.frequency.setValueAtTime(f, n)
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, n + t)
    a.gain.setValueAtTime(v, n)
    a.gain.exponentialRampToValueAtTime(0.0001, n + t)
    o.connect(a).connect(audio.destination)
    o.start(n)
    o.stop(n + t)
  } catch {}
}

/** The pieces of one cut, laid out flat around the point of impact. */
function build(b: Blast): Piece[] {
  const out: Piece[] = []
  const band = (i: number, a: number, width: number, d: number) => {
    // Each band is cut off where the blast's reach ends, so together they make a disc.
    const near = Math.min(Math.abs(a), Math.abs(a + width))
    const inside = a < 0 && a + width > 0 ? 0 : near
    if (inside >= b.reach) return
    const half = Math.sqrt(b.reach * b.reach - inside * inside)
    const tx = -b.ny
    const ty = b.nx
    const m = a + width / 2
    out.push({
      d, s: mod(i, 2) ? -1 : 1, i, px: b.nx * m, py: b.ny * m,
      loops: [fine([
        [b.nx * a - tx * half, b.ny * a - ty * half],
        [b.nx * (a + width) - tx * half, b.ny * (a + width) - ty * half],
        [b.nx * (a + width) + tx * half, b.ny * (a + width) + ty * half],
        [b.nx * a + tx * half, b.ny * a + ty * half],
      ])],
    })
  }
  if (b.g === 'ladder') {
    // A few broad rungs, square to the room, the whole blast deep.
    const upright = Math.abs(Math.sin(b.ang)) > 0.9
    b.nx = upright ? 1 : 0
    b.ny = upright ? 0 : 1
    b.ang = upright ? 0 : Math.PI / 2
    b.n = 5 + (b.seed % 3)
    b.P = (b.reach * 2) / b.n
    const home = Math.floor(b.n / 2)
    for (let i = 0; i < b.n; i++) band(i, -b.reach + i * b.P, b.P, Math.min(1, Math.abs(i - home) / b.n))
  } else if (b.g === 'stripes') {
    b.n = Math.ceil(b.reach / b.P) + 1
    for (let i = -b.n; i <= b.n; i++) band(i, -b.P / 2 + i * b.P, b.P, Math.min(1, Math.abs(i) / b.n))
  } else if (b.g === 'rings') {
    b.P *= 1.15
    b.n = Math.ceil(b.reach / b.P)
    for (let i = 0; i < b.n; i++) {
      const loops = [circle((i + 1) * b.P)]
      if (i) loops.push(circle(i * b.P))
      out.push({ d: i / b.n, s: i % 2 ? -1 : 1, i, px: 0, py: 0, loops })
    }
  } else if (b.g === 'grid') {
    b.P = Math.max(110 * GROW, b.P * 1.15)
    b.n = Math.ceil(b.reach / b.P)
    for (let j = -b.n; j <= b.n; j++) {
      for (let i = -b.n; i <= b.n; i++) {
        const cx = i * b.P
        const cy = j * b.P
        if (Math.hypot(cx, cy) > b.reach) continue
        const d = Math.min(
          1,
          (Math.max(Math.abs(i), Math.abs(j)) +
            (((Math.imul((i * 73856093) ^ (j * 19349663) ^ b.seed, 2654435761) >>> 0) % 1000) / 1000) * 0.9) /
            (b.n + 1),
        )
        const h = b.P / 2
        out.push({
          d, s: mod(i + j, 2) ? -1 : 1, i: i + j, px: cx, py: cy,
          loops: [fine([[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h]])],
        })
      }
    }
  } else if (b.g === 'fan') {
    b.n = [8, 12, 16][b.seed % 3]
    for (let k = 0; k < b.n; k++) {
      const a0 = b.ang + (k / b.n) * TAU
      const a1 = a0 + TAU / b.n
      const arc: Point[] = []
      for (let q = 0; q <= 8; q++) {
        const a = a0 + ((a1 - a0) * q) / 8
        arc.push([Math.cos(a) * b.reach, Math.sin(a) * b.reach])
      }
      out.push({
        d: Math.min(k, b.n - 1 - k) / (b.n / 2), s: k % 2 ? -1 : 1, i: k, px: 0, py: 0,
        loops: [fine([[0, 0], ...arc])],
      })
    }
  } else {
    b.n = 2
    for (const q of [-1, 1]) {
      const arc: Point[] = []
      for (let k = 0; k <= 24; k++) {
        const a = b.ang - (q * Math.PI) / 2 + (q * Math.PI * k) / 24
        arc.push([Math.cos(a) * b.reach, Math.sin(a) * b.reach])
      }
      out.push({ d: 0, s: q, i: q > 0 ? 1 : 0, px: 0, py: 0, loops: [fine(arc)] })
    }
  }
  return out
}

/** What one piece does, u from 0 to 1 through its turn. Some go there and back; some go all the way round. */
function move(b: Blast, p: Piece, u: number): Matrix {
  const bump = Math.sin(Math.PI * u)
  const pass = u * u * (3 - 2 * u)
  const tx = -b.ny
  const ty = b.nx
  const m = matrix()
  if (b.m === 'turn') m.rotate(p.s * bump * (b.g === 'fan' ? Math.PI / b.n : 0.34))
  else if (b.m === 'zoom') {
    if (b.g === 'grid') m.about(p.px, p.py, () => m.scale(1 + 0.7 * bump, 1 + 0.7 * bump))
    else {
      const z = 1 + (p.s > 0 ? 0.22 : -0.12) * bump
      m.scale(z, z)
    }
  } else if (b.m === 'tile') m.about(p.px, p.py, () => m.scale(1 - 0.22 * bump, 1 - 0.22 * bump))
  else if (b.m === 'spin') m.about(p.px, p.py, () => m.rotate(p.s * pass * TAU))
  else if (b.m === 'flip') {
    const a = b.g === 'grid' ? (p.s > 0 ? 0 : Math.PI / 2) : b.ang
    const c = Math.cos(TAU * pass)
    m.about(p.px, p.py, () => m.rotate(a).scale(Math.abs(c) < 0.002 ? 0.002 : c, 1).rotate(-a))
  } else if (b.m === 'slide') {
    const o = p.s * bump * (b.g === 'split' ? 130 : 84) * GROW
    m.translate(tx * o, ty * o)
  } else if (b.m === 'open') m.translate(b.nx * p.s * 40 * GROW * bump, b.ny * p.s * 40 * GROW * bump)
  else if (b.m === 'sink') {
    // Each piece shrinks and leans in towards the hole: the light shows in the cracks between them.
    m.translate(-p.px * 0.16 * bump, -p.py * 0.16 * bump)
    m.about(p.px, p.py, () => m.rotate(p.s * 0.07 * bump).scale(1 - 0.2 * bump, 1 - 0.2 * bump))
  }
  return m.value
}

export function createBlastField(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')!
  let W = 0
  let H = 0
  let DPR = 1
  let blasts: Blast[] = []
  let rings: Ring[] = []
  let sparks: Spark[] = []
  let shake = 0
  let dirty = false

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2)
    W = window.innerWidth
    H = window.innerHeight
    canvas.width = Math.round(W * DPR)
    canvas.height = Math.round(H * DPR)
  }
  resize()

  /** Where a point in the room falls on the screen. */
  const seen = (at: Vec3): Point => {
    const depth = EYE / (EYE + at[2])
    return [W / 2 + at[0] * depth, H / 2 + at[1] * depth]
  }

  /** Trace flat loops onto the room as the eye sees them, moved first if the piece is moving. */
  const trace = (anchor: Anchor, loops: Point[][], m?: Matrix) => {
    g.beginPath()
    for (const loop of loops) {
      for (let i = 0; i < loop.length; i++) {
        let x = loop[i][0]
        let y = loop[i][1]
        if (m) {
          const mx = m[0] * x + m[2] * y + m[4]
          y = m[1] * x + m[3] * y + m[5]
          x = mx
        }
        const [sx, sy] = seen(wrap(anchor, x, y))
        if (i) g.lineTo(sx, sy)
        else g.moveTo(sx, sy)
      }
      g.closePath()
    }
  }

  function drawBlast(b: Blast) {
    for (const p of b.pieces) {
      const u = (b.t - p.d * b.D) / b.T
      if (u <= 0 || u >= 1) continue
      const bump = Math.sin(Math.PI * u)
      const on = u > 0.1 && u < 0.9
      const m = move(b, p, u)
      if (b.c === 'black') {
        // The light is behind the pieces, and shows where they pull apart.
        trace(b.anchor, p.loops)
        g.globalAlpha = bump
        g.fillStyle = b.cols[0]
        g.fill('evenodd')
        g.globalAlpha = 1
        trace(b.anchor, p.loops, m)
        g.fillStyle = PAPER
        g.fill('evenodd')
      } else {
        trace(b.anchor, p.loops, m)
        if (b.c === 'inv' && on) {
          // Dazzle: hard alternate pieces, one colour and then the other.
          g.fillStyle = p.s > 0 ? b.cols[0] : b.cols[1 % b.cols.length]
          g.fill('evenodd')
        } else if (b.c === 'spec' && on) {
          g.fillStyle = b.cols[mod(p.i, b.cols.length)]
          g.fill('evenodd')
        } else {
          g.globalAlpha = 0.1 * bump
          g.fillStyle = b.cols[0]
          g.fill('evenodd')
        }
      }
      // And the cut shows, as a hairline.
      g.globalAlpha = bump
      g.strokeStyle = b.c === 'plain' ? b.cols[0] : INK
      g.lineWidth = b.c === 'plain' ? 1.5 : 1
      g.stroke()
      g.globalAlpha = 1
    }
    if (b.c === 'black') {
      trace(b.anchor, [circle(64 * GROW * Math.sin(Math.PI * clamp(b.t / b.life, 0, 1)), 40)])
      g.fillStyle = b.cols[0]
      g.fill()
    }
  }

  /** It goes, on the surface it landed on, in the room it landed in. */
  function explode(site: Site) {
    const gk = pick(BOMB_G)
    const c = pick(BOMB_C)
    const ang = pick([0, Math.PI / 2, Math.PI / 4, -Math.PI / 4])
    const seed = Math.floor(R(0, 1e6))
    const anchor = anchorOf(site)
    // Its own rules: how far it goes, and whether it climbs the walls or keeps to the face it hit.
    const reach = pick(REACHES)
    anchor.fold = Math.random() < 0.45
    const b: Blast = {
      anchor, c, g: gk,
      m: c === 'black' ? 'sink' : pick(BOMB_M[gk]),
      ang, nx: Math.cos(ang), ny: Math.sin(ang), P: pick([92, 124, 168]) * GROW, seed, n: 1, reach,
      t: 0, D: 0, T: 0, life: 0,
      cols: pick(PALETTES),
      pieces: [], motes: [],
    }
    b.pieces = build(b)
    b.D = b.g === 'split' ? 0 : 0.5
    b.T = b.m === 'spin' || b.m === 'flip' ? 0.85 : 0.7
    b.life = b.D + b.T
    // Dust lying on the room's surfaces: unseen until the shock runs over it.
    for (let i = 0; i < 520; i++) {
      const a = R(0, TAU)
      const far = Math.sqrt(Math.random()) * reach
      b.motes.push({ at: wrap(anchor, Math.cos(a) * far, Math.sin(a) * far), far })
    }
    blasts.push(b)
    if (blasts.length > 4) blasts.shift()

    const [x, y] = seen(anchor.p)
    const k = clamp((EYE / (EYE + anchor.p[2])) * 1.7, 0.4, 1.1)
    for (let i = 0; i < 46; i++) {
      const a = R(0, TAU)
      const v = R(160, 900) * k
      sparks.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120 * k, t: 0, T: R(0.45, 1.1),
        col: pick(b.cols.filter(col => col !== PAPER)),
      })
    }
    rings.push({ anchor, r0: 30, r1: reach * 0.6, t: 0, T: 0.6 })
    shake = 12
    blip(55, 1.1, 'sawtooth', 0.12, 22)
    blip(110, 0.5, 'square', 0.06, 40)
    blip(c === 'black' ? 260 : 900, 0.6, 'sine', 0.05, c === 'black' ? 30 : 80)
  }

  /** The one bounce before it goes: a tick, and a small ring where it touched. */
  function bounce(site: Site) {
    rings.push({ anchor: anchorOf(site), r0: 20, r1: 280, t: 0, T: 0.22 })
    blip(820, 0.04, 'square', 0.06, 500)
  }

  function toss() {
    blip(190, 0.2, 'sine', 0.12, 46)
    blip(1300, 0.025, 'square', 0.03, 300)
  }

  function frame(dt: number) {
    const live = blasts.length || rings.length || sparks.length
    if (!live && !dirty) return
    for (const b of blasts) b.t += dt
    for (const r of rings) r.t += dt
    for (const s of sparks) {
      s.t += dt
      s.vy += 520 * dt
      const q = Math.pow(0.25, dt)
      s.vx *= q
      s.vy *= q
      s.x += s.vx * dt
      s.y += s.vy * dt
    }
    shake = Math.max(0, shake - 26 * dt)

    g.setTransform(DPR, 0, 0, DPR, 0, 0)
    g.globalAlpha = 1
    g.clearRect(0, 0, W, H)
    dirty = Boolean(live)
    if (!live) return
    if (shake > 0) g.translate(R(-shake, shake), R(-shake, shake))

    for (const b of blasts) {
      // The shock, running out over the room and showing the dust on it as it passes.
      const fade = 1 - b.t / 1.1
      if (fade > 0) {
        g.fillStyle = INK
        for (const mote of b.motes) {
          const f = mote.far - (b.reach / 0.8) * b.t
          const e = Math.exp((-f * f) / 400000) * fade
          if (e < 0.03) continue
          const [x, y] = seen(mote.at)
          g.globalAlpha = Math.min(1, e * 1.2)
          g.fillRect(x - 1, y - 1, 2, 2)
        }
        g.globalAlpha = 1
      }
      // The flash itself, lying on what it hit.
      if (b.t < 0.5) {
        const r = 1500 * (0.25 + 0.75 * eo(b.t / 0.3))
        const a = 1 - b.t / 0.5
        for (const [part, tint, strength] of [[1, '232,0,13', 0.16], [0.6, '255,60,50', 0.3], [0.25, '255,255,255', 0.95]] as const) {
          trace(b.anchor, [circle(r * part, 40)])
          g.fillStyle = `rgba(${tint},${a * strength})`
          g.fill()
        }
      }
    }
    for (const b of blasts) if (b.t < b.life) drawBlast(b)

    for (const r of rings) {
      const u = r.t / r.T
      if (u >= 1) continue
      trace(r.anchor, [circle(r.r0 + (r.r1 - r.r0) * eo(u), 64)])
      g.globalAlpha = 1 - u
      g.strokeStyle = INK
      g.lineWidth = 1.5
      g.stroke()
      g.globalAlpha = 1
    }
    g.lineWidth = 1.5
    for (const s of sparks) {
      const u = s.t / s.T
      if (u >= 1) continue
      g.globalAlpha = 1 - u
      g.strokeStyle = s.col
      g.beginPath()
      g.moveTo(s.x, s.y)
      g.lineTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035)
      g.stroke()
    }
    g.globalAlpha = 1

    blasts = blasts.filter(b => b.t < Math.max(b.life, 1.1))
    rings = rings.filter(r => r.t < r.T)
    sparks = sparks.filter(s => s.t < s.T)
  }

  return { resize, explode, bounce, toss, frame }
}
