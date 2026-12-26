export type WindowLayout = {
  x: number
  y: number
  w: number
  h: number
  collapsed: boolean
}

const STORE = 'wvrld-modal-state'

function readStore(): Record<string, unknown> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(STORE)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {}
  return {}
}

function isLayout(value: unknown): value is WindowLayout {
  if (!value || typeof value !== 'object') return false
  const next = value as Record<string, unknown>
  return (
    typeof next.x === 'number' &&
    typeof next.y === 'number' &&
    typeof next.w === 'number' &&
    typeof next.h === 'number' &&
    typeof next.collapsed === 'boolean'
  )
}

export function getWindowPosition(id: string): WindowLayout | undefined {
  const stored = readStore()[id]
  return isLayout(stored) ? stored : undefined
}

export function updateWindowPosition(id: string, layout: WindowLayout) {
  if (typeof window === 'undefined') return
  const store = readStore()
  store[id] = layout
  try {
    window.localStorage.setItem(STORE, JSON.stringify(store))
  } catch {}
}
