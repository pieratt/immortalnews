import { createHash } from 'crypto'
import { RESERVED_PUBLIC_HANDLES } from '@/lib/reservedHandles'

/** Shared identity helpers used by sand guest auth + magazine actor cookies. */

export function normalizeEmail(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export function cleanMakerHandle(value: unknown) {
  if (typeof value !== 'string') return ''
  return value
    .trim()
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 32)
}

export function validateMakerHandle(handle: string) {
  if (!handle) return 'Add a name.'
  if (handle.length < 2) return 'Name must be at least 2 characters.'
  if (/^\d+$/.test(handle)) return 'Name cannot be only numbers.'
  if (RESERVED_PUBLIC_HANDLES.has(handle.toLowerCase())) return 'That name is reserved.'
  return null
}

export function hashValue(value: string) {
  return createHash('sha256').update(value).digest('hex')
}
