// Addresses that may make things on Sand: BOOTSTRAP_EMAILS, comma-separated.
export const SAND_CREATOR_EMAIL_ALLOWLIST = new Set([
  'visitor@wvrld.app',
  ...(process.env.BOOTSTRAP_EMAILS ?? '').split(',').map(email => email.trim().toLowerCase()).filter(Boolean),
])

export function isSandCreatorEmail(email: string) {
  return SAND_CREATOR_EMAIL_ALLOWLIST.has(email.trim().toLowerCase())
}
