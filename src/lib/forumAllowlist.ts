import { prisma } from '@/lib/prisma'

export type ForumAllowlistKind = 'email' | 'username'

export function normalizeForumEmail(value: string) {
  return value.trim().toLowerCase()
}

export function normalizeForumUsername(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
}

export function detectForumAllowlistKind(raw: string): ForumAllowlistKind | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const email = normalizeForumEmail(trimmed)
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'email'
  // Bare @handle is a username; a broken email address is not.
  if (trimmed.includes('@') && !trimmed.startsWith('@')) return null
  const username = normalizeForumUsername(trimmed)
  return username.length >= 2 ? 'username' : null
}

export function normalizeForumAllowlistValue(kind: ForumAllowlistKind, raw: string) {
  return kind === 'email' ? normalizeForumEmail(raw) : normalizeForumUsername(raw)
}

export async function isForumAllowlisted(kind: ForumAllowlistKind, value: string) {
  const normalized = normalizeForumAllowlistValue(kind, value)
  if (!normalized) return false
  const row = await prisma.forumAllowlistEntry.findUnique({
    where: { kind_value: { kind, value: normalized } },
    select: { id: true },
  })
  return Boolean(row)
}
