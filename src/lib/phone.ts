/**
 * Phone numbers for text-in. Stored and compared as E.164 (`+15551234567`).
 * A bare 10-digit US number gets +1. Anything else must already include
 * the country code.
 */

export function normalizePhone(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  const digits = trimmed.replace(/\D/g, '')
  if (trimmed.startsWith('+')) {
    if (digits.length < 8 || digits.length > 15) return null
    return `+${digits}`
  }
  if (digits.length === 10) return `+1${digits}`
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`
  return null
}

/** Readable form for a US number. Other countries stay E.164. */
export function formatPhone(e164: string): string {
  const digits = e164.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+1 ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`
  }
  return e164.startsWith('+') ? e164 : `+${digits}`
}
