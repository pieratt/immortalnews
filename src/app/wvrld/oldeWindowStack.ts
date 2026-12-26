const BASE_Z = 200

export type OldeWindowEntry = {
  id: string
  close: () => void
  locked: boolean
}

let stack: OldeWindowEntry[] = []
const listeners = new Set<() => void>()
let keyBound = 0

function emit() {
  listeners.forEach(fn => fn())
}

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i].locked) continue
    event.preventDefault()
    stack[i].close()
    return
  }
}

function bindKey() {
  if (typeof window === 'undefined') return
  if (keyBound === 0) window.addEventListener('keydown', onKey)
  keyBound += 1
}

function unbindKey() {
  if (typeof window === 'undefined') return
  keyBound = Math.max(0, keyBound - 1)
  if (keyBound === 0) window.removeEventListener('keydown', onKey)
}

export function subscribeOldeWindows(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function registerOldeWindow(entry: OldeWindowEntry) {
  stack = [...stack.filter(item => item.id !== entry.id), entry]
  bindKey()
  emit()
  return () => {
    stack = stack.filter(item => item.id !== entry.id)
    unbindKey()
    emit()
  }
}

export function updateOldeWindow(
  id: string,
  patch: Partial<Pick<OldeWindowEntry, 'close' | 'locked'>>,
) {
  let changed = false
  stack = stack.map(item => {
    if (item.id !== id) return item
    const next = { ...item, ...patch }
    if (next.close !== item.close || next.locked !== item.locked) changed = true
    return next
  })
  if (changed) emit()
}

export function bringOldeWindowFront(id: string) {
  const found = stack.find(item => item.id === id)
  if (!found || stack[stack.length - 1]?.id === id) return
  stack = [...stack.filter(item => item.id !== id), found]
  emit()
}

export function oldeWindowZ(id: string) {
  const index = stack.findIndex(item => item.id === id)
  return BASE_Z + Math.max(0, index)
}

/** The window Escape would close: the frontmost one that isn't locked. */
export function oldeTopWindowId() {
  for (let i = stack.length - 1; i >= 0; i--) {
    if (!stack[i].locked) return stack[i].id
  }
  return null
}

export function oldeWindowCount() {
  return stack.length
}
