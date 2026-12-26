'use client'

import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { EYE, ROOM, createBlastField, type Site, type Surface } from './forumBlast'

/**
 * The bomb on the front door, as a small solid you can take hold of and spin.
 * Drawn with plain WebGL: a ball, a collar, a fuse and a spark. A press that
 * does not drag counts as a click. Let go of it mid-swing and it is thrown off
 * into the dark, where it lands on something, bounces once, blinks and goes.
 */

type Vec3 = [number, number, number]

const GLOSS = 0
const MATTE = 1
const GLOW = 2

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s]
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const unit = (a: Vec3): Vec3 => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / length, a[1] / length, a[2] / length]
}

class Mesh {
  vertices: number[] = []
  indices: number[] = []

  get count() {
    return this.vertices.length / 10
  }

  push(position: Vec3, normal: Vec3, color: Vec3, material: number) {
    this.vertices.push(...position, ...normal, ...color, material)
    return this.count - 1
  }

  sphere(center: Vec3, radius: number, color: Vec3, material: number, around = 48, down = 28) {
    const first = this.count
    for (let j = 0; j <= down; j++) {
      const phi = (j / down) * Math.PI
      for (let i = 0; i <= around; i++) {
        const theta = (i / around) * Math.PI * 2
        const normal: Vec3 = [Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)]
        this.push(add(center, scale(normal, radius)), normal, color, material)
      }
    }
    const row = around + 1
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < around; i++) {
        const a = first + j * row + i
        this.indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
      }
    }
  }

  /** A round tube along a path, its width set point by point, closed at both ends. */
  tube(path: Vec3[], radius: (t: number) => number, color: Vec3, material: number, around = 20) {
    const first = this.count
    const rings = path.length
    const frames = path.map((point, index) => {
      const tangent = unit(sub(path[Math.min(index + 1, rings - 1)], path[Math.max(index - 1, 0)]))
      const helper: Vec3 = Math.abs(tangent[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]
      const normal = unit(cross(helper, tangent))
      return { point, tangent, normal, binormal: cross(tangent, normal) }
    })
    frames.forEach((frame, index) => {
      const r = radius(index / (rings - 1))
      for (let i = 0; i <= around; i++) {
        const theta = (i / around) * Math.PI * 2
        const out = add(scale(frame.normal, Math.cos(theta)), scale(frame.binormal, Math.sin(theta)))
        this.push(add(frame.point, scale(out, r)), out, color, material)
      }
    })
    const row = around + 1
    for (let j = 0; j < rings - 1; j++) {
      for (let i = 0; i < around; i++) {
        const a = first + j * row + i
        this.indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
      }
    }
    for (const end of [0, rings - 1]) {
      const frame = frames[end]
      const facing = end === 0 ? scale(frame.tangent, -1) : frame.tangent
      const r = radius(end === 0 ? 0 : 1)
      const hub = this.push(frame.point, facing, color, material)
      const rim = this.count
      for (let i = 0; i <= around; i++) {
        const theta = (i / around) * Math.PI * 2
        const out = add(scale(frame.normal, Math.cos(theta)), scale(frame.binormal, Math.sin(theta)))
        this.push(add(frame.point, scale(out, r)), facing, color, material)
      }
      for (let i = 0; i < around; i++) this.indices.push(hub, rim + i, rim + i + 1)
    }
  }

  /** Lean everything over, the way the emoji sits with its fuse to the upper right. */
  tilt(angle: number) {
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    for (let i = 0; i < this.vertices.length; i += 10) {
      for (const at of [i, i + 3]) {
        const x = this.vertices[at]
        const y = this.vertices[at + 1]
        this.vertices[at] = x * c - y * s
        this.vertices[at + 1] = x * s + y * c
      }
    }
  }
}

function buildBomb() {
  const mesh = new Mesh()
  const iron: Vec3 = [0.2, 0.215, 0.24]
  const cord: Vec3 = [0.78, 0.6, 0.3]

  mesh.sphere([0, 0, 0], 1, iron, GLOSS)
  mesh.tube([[0, 0.86, 0], [0, 1.2, 0]], () => 0.33, iron, GLOSS, 32)
  mesh.tube([[0, 1.14, 0], [0, 1.25, 0]], () => 0.38, iron, GLOSS, 32)

  // The fuse climbs out of the collar and droops over to one side.
  const fuse: Vec3[] = []
  const p0: Vec3 = [0, 1.22, 0]
  const p1: Vec3 = [0, 1.72, 0]
  const p2: Vec3 = [0.52, 1.82, 0]
  const p3: Vec3 = [0.66, 1.44, 0]
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const u = 1 - t
    fuse.push(
      add(
        add(scale(p0, u * u * u), scale(p1, 3 * u * u * t)),
        add(scale(p2, 3 * u * t * t), scale(p3, t * t * t)),
      ),
    )
  }
  mesh.tube(fuse, () => 0.075, cord, MATTE, 14)

  // The spark: a bright bead with short rays.
  const tip = p3
  mesh.sphere(tip, 0.13, [1, 0.84, 0.2], GLOW, 20, 14)
  const rays: Vec3[] = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
    [1, 1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, 1],
  ]
  for (const ray of rays) {
    const direction = unit(ray)
    mesh.tube(
      [tip, add(tip, scale(direction, 0.13)), add(tip, scale(direction, 0.27))],
      t => 0.05 * (1 - t) + 0.004,
      [1, 0.62, 0.1],
      GLOW,
      8,
    )
  }

  mesh.tilt(-0.62)
  return mesh
}

const VERTEX = `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute float aMaterial;
uniform mat3 uTurn;
uniform vec2 uCenter;
uniform vec2 uHalf;
uniform float uSize;
varying vec3 vNormal;
varying vec3 vColor;
varying float vMaterial;
void main() {
  vec3 p = uTurn * aPosition;
  vNormal = uTurn * aNormal;
  vColor = aColor;
  vMaterial = aMaterial;
  vec2 pixel = uCenter + p.xy * (7.0 / (7.0 - p.z)) * uSize;
  gl_Position = vec4(pixel / uHalf, -p.z * 0.3, 1.0);
}
`

const FRAGMENT = `
precision mediump float;
uniform float uFlicker;
uniform float uBlink;
varying vec3 vNormal;
varying vec3 vColor;
varying float vMaterial;
void main() {
  vec3 n = normalize(vNormal);
  vec3 light = normalize(vec3(-0.55, 0.7, 0.62));
  vec3 halfway = normalize(light + vec3(0.0, 0.0, 1.0));
  float lit = max(dot(n, light), 0.0);
  vec3 color;
  if (vMaterial > 1.5) {
    color = vColor * (0.92 + 0.12 * lit) * uFlicker;
  } else if (vMaterial > 0.5) {
    color = vColor * (0.5 + 0.7 * lit);
  } else {
    float glint = pow(max(dot(n, halfway), 0.0), 48.0) * 0.6;
    float sheen = pow(max(dot(n, halfway), 0.0), 5.0) * 0.22;
    float rim = pow(1.0 - max(n.z, 0.0), 3.0) * 0.1;
    color = vColor * (0.3 + 0.95 * lit) + vec3(0.82, 0.88, 1.0) * (glint + sheen + rim);
  }
  color = mix(color, vec3(1.0, 0.13, 0.1) * (0.75 + 0.5 * lit), uBlink);
  gl_FragColor = vec4(color, 1.0);
}
`

type Mat3 = number[]

/** Turn about the screen's upright axis, then its level one, ahead of what is already there. */
function turned(turn: Mat3, yaw: number, pitch: number): Mat3 {
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const cx = Math.cos(pitch)
  const sx = Math.sin(pitch)
  // Column-major: Ry * Rx.
  const spin = [
    cy, 0, -sy,
    sy * sx, cx, cy * sx,
    sy * cx, -sx, cy * cx,
  ]
  const out = new Array<number>(9)
  for (let column = 0; column < 3; column++) {
    for (let row = 0; row < 3; row++) {
      out[column * 3 + row] =
        spin[row] * turn[column * 3] +
        spin[3 + row] * turn[column * 3 + 1] +
        spin[6 + row] * turn[column * 3 + 2]
    }
  }
  // Keep the axes square; small errors pile up over a long spin.
  const x = unit([out[0], out[1], out[2]])
  const z = unit(cross(x, [out[3], out[4], out[5]]))
  const y = cross(z, x)
  return [...x, ...y, ...z]
}

/** Pixels across one unit of the model when the bomb is full size. */
const REST = 33.75
const LEVEL: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1]

type Flight = {
  turn: Mat3
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  wx: number; wy: number
  bounced: boolean
  surface: Surface
  sinceBounce: number
  age: number
  scale: number
}

/** Where on the court this one landed: what the blast is laid out on. */
const siteOf = (f: Flight): Site => ({ at: [f.x, f.y, f.z], surface: f.surface })

type Held = {
  turn: Mat3
  x: number
  y: number
  travelled: number
  trail: Array<{ t: number; x: number; y: number }>
}

/**
 * On the front door (no `small`) the bomb sits in the middle. With `small` it
 * is the little one in the forum's lockup, and what it does when it lands
 * happens behind the page, on the background. Either way a plain click calls
 * `onPress`, and every press that drags makes a new bomb to throw, so there is
 * always another.
 */
export default function ForumBomb({ onPress, small = false }: { onPress?: () => void; small?: boolean }) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fxRef = useRef<HTMLCanvasElement>(null)
  const fieldRef = useRef<ReturnType<typeof createBlastField> | null>(null)
  const [flat, setFlat] = useState(false)
  // The canvases hang off the board itself, so they can sit behind or over the whole page.
  const [board, setBoard] = useState<Element | null>(null)
  const scale = small ? 0.36 : 1

  useEffect(() => {
    setBoard(buttonRef.current?.closest('.forum-board') || document.body)
  }, [])
  const motion = useRef({
    turn: LEVEL,
    grown: 1,
    // Seconds since it was last pressed: a press gives it a small shake of the head.
    nudged: 9,
    held: null as Held | null,
    clicked: false,
    flights: [] as Flight[],
  })

  useEffect(() => {
    const canvas = canvasRef.current
    const fx = fxRef.current
    const button = buttonRef.current
    if (!canvas || !fx || !button) return
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true })
    if (!gl) {
      setFlat(true)
      return
    }

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      return shader
    }
    const program = gl.createProgram()!
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setFlat(true)
      return
    }
    gl.useProgram(program)

    const mesh = buildBomb()
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.vertices), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.indices), gl.STATIC_DRAW)
    const stride = 40
    const attribute = (name: string, size: number, offset: number) => {
      const location = gl.getAttribLocation(program, name)
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset)
    }
    attribute('aPosition', 3, 0)
    attribute('aNormal', 3, 12)
    attribute('aColor', 3, 24)
    attribute('aMaterial', 1, 36)
    const uTurn = gl.getUniformLocation(program, 'uTurn')
    const uFlicker = gl.getUniformLocation(program, 'uFlicker')
    const uBlink = gl.getUniformLocation(program, 'uBlink')
    const uCenter = gl.getUniformLocation(program, 'uCenter')
    const uHalf = gl.getUniformLocation(program, 'uHalf')
    const uSize = gl.getUniformLocation(program, 'uSize')
    gl.enable(gl.DEPTH_TEST)
    gl.clearColor(0, 0, 0, 0)

    const field = createBlastField(fx)
    fieldRef.current = field

    let W = 0
    let H = 0
    let homeX = 0
    let homeY = 0
    const measure = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 3)
      W = window.innerWidth
      H = window.innerHeight
      canvas.width = Math.round(W * ratio)
      canvas.height = Math.round(H * ratio)
      gl.viewport(0, 0, canvas.width, canvas.height)
      field.resize()
    }
    measure()
    window.addEventListener('resize', measure)

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let flicker = 1
    const paint = (turn: Mat3, x: number, y: number, size: number, blink: number) => {
      if (size <= 0.01) return
      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.uniformMatrix3fv(uTurn, false, turn)
      gl.uniform1f(uFlicker, flicker)
      gl.uniform1f(uBlink, blink)
      gl.uniform2f(uCenter, x - W / 2, H / 2 - y)
      gl.uniform2f(uHalf, W / 2, H / 2)
      gl.uniform1f(uSize, size)
      gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0)
    }

    let frame = 0
    let last = performance.now()
    const draw = (now: number) => {
      const dt = Math.min(0.034, (now - last) / 1000)
      last = now
      const state = motion.current
      flicker = still ? 1 : 0.92 + 0.08 * Math.sin(now / 90) * Math.sin(now / 37)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      // Its place can move as the page scrolls, so it is looked up each time.
      const box = button.getBoundingClientRect()
      homeX = box.left + box.width / 2
      homeY = box.top + box.height / 2

      // The one at rest: taken, another grows in its place.
      state.grown = Math.min(1, state.grown + dt / 0.3)
      state.nudged += dt
      const sway = state.nudged < 1.2 ? 0.8 * Math.sin(state.nudged * 15) * Math.exp(-state.nudged * 4.5) : 0
      paint(sway ? turned(state.turn, sway, 0) : state.turn, homeX, homeY, REST * scale * (1 - Math.pow(1 - state.grown, 3)), 0)

      // Those in the air, farthest first.
      state.flights.sort((p, q) => q.z - p.z)
      for (const f of state.flights) {
        f.age += dt
        f.vy += 1250 * dt
        f.x += f.vx * dt
        f.y += f.vy * dt
        f.z += f.vz * dt
        f.turn = turned(f.turn, f.wx * dt, f.wy * dt)

        // The court is out there in the dark: the first face it meets is what it lands on.
        let met: Surface | null = null
        if (f.y > ROOM.floor && f.vy > 0) { met = 'floor'; f.y = ROOM.floor; f.vy *= -0.42 }
        else if (f.y < ROOM.ceiling && f.vy < 0) { met = 'ceiling'; f.y = ROOM.ceiling; f.vy *= -0.42 }
        else if (f.z > ROOM.wall && f.vz > 0) { met = 'wall'; f.z = ROOM.wall; f.vz *= -0.3 }
        else if (Math.abs(f.x) > ROOM.side && f.x * f.vx > 0) { met = 'side'; f.x = Math.sign(f.x) * ROOM.side; f.vx *= -0.42 }
        const depth = EYE / (EYE + Math.max(f.z, -EYE * 0.5))
        const x = W / 2 + f.x * depth
        const y = H / 2 + f.y * depth
        if (met) {
          if (met !== 'floor' && met !== 'ceiling') f.vy *= 0.6
          if (met !== 'side') f.vx *= 0.55
          if (met !== 'wall') f.vz *= 0.5
          f.wx *= 0.5
          f.wy *= 0.5
          if (!f.bounced) {
            f.bounced = true
            f.surface = met
            field.bounce(siteOf(f))
          }
        }
        let blink = 0
        if (f.bounced) {
          f.sinceBounce += dt
          blink = Math.floor(f.sinceBounce * 22) % 2
        }
        if ((f.bounced && f.sinceBounce > 0.85) || f.age > 7) {
          field.explode(siteOf(f))
          f.age = Infinity
          continue
        }
        // It leaves the hand the size it was held, and fills out as it goes.
        const full = Math.max(f.scale, 0.7)
        paint(f.turn, x, y, REST * (f.scale + (full - f.scale) * Math.min(1, f.age / 0.3)) * depth, blink)
      }
      state.flights = state.flights.filter(f => f.age !== Infinity)

      // And the one in the hand, nearest of all.
      if (state.held && state.held.travelled > 5) paint(state.held.turn, state.held.x, state.held.y, REST * scale, 0)

      field.frame(dt)
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', measure)
    }
  }, [board, scale])

  const follow = (event: React.PointerEvent) => {
    const held = motion.current.held
    if (!held) return
    const dx = event.clientX - held.x
    const dy = event.clientY - held.y
    held.x = event.clientX
    held.y = event.clientY
    held.travelled += Math.abs(dx) + Math.abs(dy)
    held.turn = turned(held.turn, dx * 0.012, dy * 0.012)
    held.trail.push({ t: performance.now(), x: event.clientX, y: event.clientY })
    if (held.trail.length > 24) held.trail.shift()
  }

  /** How fast the hand was going as it let go, in pixels a second. */
  const swing = (held: Held) => {
    const now = performance.now()
    const trail = held.trail.filter(point => now - point.t < 110)
    if (trail.length < 2) return { vx: 0, vy: 0, speed: 0 }
    const first = trail[0]
    const end = trail[trail.length - 1]
    const span = Math.max(0.016, (end.t - first.t) / 1000)
    const vx = (end.x - first.x) / span
    const vy = (end.y - first.y) / span
    return { vx, vy, speed: Math.hypot(vx, vy) }
  }

  /** Out of the hand and off into the dark, the way it was going. */
  const launch = (held: Held, vx: number, vy: number, speed: number) => {
    // It starts where the hand is, kept just inside the court on a very large window.
    const x = clamp(held.x - window.innerWidth / 2, -ROOM.side + 40, ROOM.side - 40)
    const y = Math.min(held.y - window.innerHeight / 2, ROOM.floor - 40)
    motion.current.flights.push({
      turn: held.turn,
      x, y, z: 0,
      vx: vx * 0.9,
      vy: vy * 0.9 - 260,
      vz: 900 + speed * 2.4,
      wx: clamp(vx * 0.012, -16, 16),
      wy: clamp(vy * 0.012, -16, 16),
      bounced: false,
      surface: 'floor',
      sinceBounce: 0,
      age: 0,
      scale,
    })
    if (motion.current.flights.length > 12) motion.current.flights.shift()
    fieldRef.current?.toss()
  }

  return (
    <>
      {board && createPortal(
        <>
          <canvas ref={fxRef} className={`forum-bomb-void${small ? ' is-under' : ''}`} aria-hidden />
          {!flat && <canvas ref={canvasRef} className={`forum-bomb-void${small ? ' is-over' : ''}`} aria-hidden />}
        </>,
        board,
      )}
      <button
        ref={buttonRef}
        type="button"
        className={small ? 'forum-lockup-bomb' : 'forum-gate-bomb'}
        aria-label={small ? 'Home' : 'Enter'}
        aria-haspopup={small ? undefined : 'dialog'}
        onPointerDown={event => {
          if (flat) return
          const state = motion.current
          state.clicked = false
          state.nudged = 0
          state.held = {
            turn: state.turn,
            x: event.clientX,
            y: event.clientY,
            travelled: 0,
            trail: [{ t: performance.now(), x: event.clientX, y: event.clientY }],
          }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={event => {
          const state = motion.current
          if (!state.held) return
          // Once it has left its place, the next one starts growing there.
          if (state.held.travelled <= 5 && state.grown >= 1) {
            follow(event)
            if (state.held.travelled > 5) state.grown = 0
            return
          }
          follow(event)
        }}
        onPointerUp={() => {
          const state = motion.current
          const held = state.held
          if (!held) return
          if (held.travelled <= 5) {
            // A plain click is only a click: nothing is thrown.
            state.clicked = true
            state.held = null
            return
          }
          const { vx, vy, speed } = swing(held)
          state.held = null
          launch(held, vx, vy, speed)
        }}
        onPointerCancel={() => { motion.current.held = null }}
        onClick={event => {
          // A key press comes with no pointer; a pointer click only counts if it did not drag.
          if (event.detail !== 0 && !motion.current.clicked) return
          onPress?.()
        }}
      >
        {flat ? '💣' : null}
      </button>
    </>
  )
}
