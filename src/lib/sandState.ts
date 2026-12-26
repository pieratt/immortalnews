/**
 * Shared JSON memory for a sandboxed object.
 * The iframe cannot persist; the host stores one JSON document per artifact.
 * Counters are durable integers (safe through millions of years of clicks).
 * Lists (guestbooks) stay writable forever by dropping the oldest row.
 */

export const SAND_STATE_MAX_BYTES = 128_000
export const SAND_STATE_MAX_KEYS = 80
export const SAND_STATE_MAX_APPEND = 500
export const SAND_STATE_MAX_STRING = 2_000
export const SAND_STATE_MAX_DEPTH = 4
export const SAND_STATE_MAX_INT = Number.MAX_SAFE_INTEGER
export const SAND_STATE_KEY = /^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/

export type SandStateOp = 'getAll' | 'get' | 'set' | 'increment' | 'append' | 'delete'
export type SandStateData = Record<string, unknown>

export type SandStateRequest = {
  op: SandStateOp
  key?: string
  value?: unknown
  by?: number
}

export type SandStateResult = {
  data: SandStateData
  value?: unknown
}

export class SandStateError extends Error {
  constructor(
    public readonly code: 'invalid_op' | 'invalid_key' | 'invalid_value' | 'too_large',
    message: string,
  ) {
    super(message)
    this.name = 'SandStateError'
  }
}

const OPS = new Set<SandStateOp>(['getAll', 'get', 'set', 'increment', 'append', 'delete'])

export function isSandStateOp(value: unknown): value is SandStateOp {
  return typeof value === 'string' && OPS.has(value as SandStateOp)
}

function cloneData(data: SandStateData): SandStateData {
  return JSON.parse(JSON.stringify(data || {})) as SandStateData
}

function byteSize(data: SandStateData) {
  return Buffer.byteLength(JSON.stringify(data), 'utf8')
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > SAND_STATE_MAX_DEPTH) {
    throw new SandStateError('invalid_value', 'Value is nested too deeply')
  }
  if (value == null) return null
  if (typeof value === 'boolean') return value
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (!Number.isInteger(value)) return Math.round(value * 1000) / 1000
    return value
  }
  if (typeof value === 'string') {
    if (value.length > SAND_STATE_MAX_STRING) {
      throw new SandStateError('invalid_value', `Text may be at most ${SAND_STATE_MAX_STRING} characters`)
    }
    return value
  }
  if (Array.isArray(value)) {
    if (value.length > SAND_STATE_MAX_APPEND) {
      throw new SandStateError('invalid_value', `Lists may have at most ${SAND_STATE_MAX_APPEND} items`)
    }
    return value.map(item => sanitizeValue(item, depth + 1))
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length > 24) {
      throw new SandStateError('invalid_value', 'Objects may have at most 24 fields')
    }
    const next: Record<string, unknown> = {}
    for (const [key, item] of entries) {
      if (!SAND_STATE_KEY.test(key)) {
        throw new SandStateError('invalid_key', `Invalid field name: ${key}`)
      }
      next[key] = sanitizeValue(item, depth + 1)
    }
    return next
  }
  throw new SandStateError('invalid_value', 'Unsupported value type')
}

function requireKey(key: unknown): string {
  if (typeof key !== 'string' || !SAND_STATE_KEY.test(key)) {
    throw new SandStateError('invalid_key', 'Keys must start with a letter and use only letters, numbers, dots, dashes, or underscores')
  }
  return key
}

export function applySandStateOp(
  current: SandStateData | null | undefined,
  request: SandStateRequest,
): SandStateResult {
  if (!isSandStateOp(request.op)) {
    throw new SandStateError('invalid_op', 'Unknown state operation')
  }
  const data = cloneData(current && typeof current === 'object' && !Array.isArray(current) ? current : {})

  if (request.op === 'getAll') return { data }

  const key = requireKey(request.key)
  if (request.op === 'get') return { data, value: data[key] ?? null }

  if (request.op === 'delete') {
    delete data[key]
    return { data, value: null }
  }

  if (request.op === 'set') {
    data[key] = sanitizeValue(request.value)
  } else if (request.op === 'increment') {
    const by = typeof request.by === 'number' && Number.isFinite(request.by) ? request.by : 1
    const prior = data[key]
    const base = typeof prior === 'number' && Number.isFinite(prior) ? prior : 0
    const next = base + by
    if (!Number.isFinite(next) || Math.abs(next) > SAND_STATE_MAX_INT) {
      throw new SandStateError('too_large', 'Counter is out of range')
    }
    data[key] = next
  } else if (request.op === 'append') {
    const prior = Array.isArray(data[key]) ? [...data[key] as unknown[]] : []
    prior.push(sanitizeValue(request.value))
    data[key] = prior.length > SAND_STATE_MAX_APPEND
      ? prior.slice(prior.length - SAND_STATE_MAX_APPEND)
      : prior
  }

  if (Object.keys(data).length > SAND_STATE_MAX_KEYS) {
    throw new SandStateError('too_large', `State may have at most ${SAND_STATE_MAX_KEYS} keys`)
  }
  if (byteSize(data) > SAND_STATE_MAX_BYTES) {
    throw new SandStateError('too_large', 'This object’s memory is full')
  }
  return { data, value: data[key] }
}

/** Paint stored values into data-sand-state nodes so a reload cannot show 0. */
export function applySandStateDisplay(html: string, data: SandStateData): string {
  if (!html || !data || typeof data !== 'object') return html
  return html.replace(
    /<([a-zA-Z][\w:-]*)([^>]*?\sdata-sand-state=["']([^"']+)["'][^>]*)>([\s\S]*?)<\/\1>/gi,
    (full, tag: string, attrs: string, key: string) => {
      const val = data[key]
      if (val == null || typeof val === 'object') return full
      return `<${tag}${attrs}>${String(val)}</${tag}>`
    },
  )
}

export function asSandStateData(value: unknown): SandStateData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as SandStateData
}

export function isSandStateReadOp(op: SandStateOp) {
  return op === 'getAll' || op === 'get'
}

const writeTimes = new Map<string, number[]>()
const WRITE_WINDOW_MS = 60_000
const WRITE_PER_IP = 80
const WRITE_PER_ARTIFACT = 40

function recordWrite(key: string, max: number, now: number) {
  const times = (writeTimes.get(key) || []).filter(time => now - time < WRITE_WINDOW_MS)
  if (times.length >= max) {
    writeTimes.set(key, times)
    return false
  }
  times.push(now)
  writeTimes.set(key, times)
  return true
}

/** In-memory cap for anonymous state writes. Soft on multi-instance hosts. */
export function allowSandStateWrite(ipHash: string, artifactId: string) {
  const now = Date.now()
  if (!recordWrite(`ip:${ipHash}`, WRITE_PER_IP, now)) return false
  if (!recordWrite(`art:${ipHash}:${artifactId}`, WRITE_PER_ARTIFACT, now)) return false
  return true
}
