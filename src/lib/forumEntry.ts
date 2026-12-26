/**
 * The one box on the front door takes whatever a person might be holding:
 * the address they joined with, their name here, or the invite link someone
 * sent them.
 */
export type ForumEntry =
  | { kind: 'email'; email: string }
  | { kind: 'invite'; code: string }
  /** A bare word: a member's name, or an invite code typed without its link. */
  | { kind: 'word'; name: string; code: string | null }
  | null

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CODE = /^[a-z0-9-]{4,64}$/
const NAME = /^@?[a-z0-9_-]{2,32}$/

export function readForumEntry(raw: string): ForumEntry {
  const text = raw.trim()
  if (!text) return null
  if (EMAIL.test(text)) return { kind: 'email', email: text.toLowerCase() }

  const lower = text.toLowerCase()
  const linked = lower.match(/\/i\/([a-z0-9-]+)/) || lower.match(/[?&]invite=([a-z0-9-]+)/)
  if (linked) return CODE.test(linked[1]) ? { kind: 'invite', code: linked[1] } : null
  if (!NAME.test(lower)) return null
  return { kind: 'word', name: lower.replace(/^@/, ''), code: CODE.test(lower) ? lower : null }
}
