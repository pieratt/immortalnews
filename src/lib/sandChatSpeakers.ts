/**
 * Helpers for multi-human / multi-twin Sand chats.
 * `&handle` in a prompt summons that maker's twin into the thread.
 */

export type SpeakerProfile = {
  id: number
  username: string
  slug: string
  makerAesthetic?: unknown
}

const MENTION_RE = /(?:^|[\s([{])&([a-zA-Z0-9_]{1,32})\b/g

/** Unique lowercase handles mentioned as &handle, in order of appearance. */
export function parseAiMentions(text: string): string[] {
  const found: string[] = []
  const seen = new Set<string>()
  for (const match of text.matchAll(MENTION_RE)) {
    const handle = match[1].toLowerCase()
    if (seen.has(handle)) continue
    seen.add(handle)
    found.push(handle)
  }
  return found
}

/**
 * Who should answer this turn?
 * - Explicit `&handle` summons those twins (capped).
 * - Replying directly to an AI bubble (Reply on a & message) summons the owner twin.
 * - Owner posting on their own chat (front page / thread composer) summons their twin
 *   so Sand stays conversational — vague asks still get a follow-up.
 * - Visitor comments, and Reply on a human @ bubble, stay human-only unless &summoned.
 */
export function resolveAiSpeakers(args: {
  prompt: string
  askerProfileId: number
  owner: SpeakerProfile
  mentioned: SpeakerProfile[]
  /** True when the reply target is an AI & bubble. */
  replyToAi?: boolean
  /** True when the reply target is a human @ bubble. */
  replyToHuman?: boolean
  maxSpeakers?: number
}): SpeakerProfile[] {
  const max = args.maxSpeakers ?? 3
  if (args.mentioned.length > 0) {
    return args.mentioned.slice(0, max)
  }
  if (args.replyToAi) {
    return [args.owner]
  }
  if (args.replyToHuman) {
    return []
  }
  // Own-chat main composer: keep the twin in the loop.
  if (args.askerProfileId === args.owner.id) {
    return [args.owner]
  }
  return []
}

/** Label a history turn so the model can tell speakers apart. */
export function labeledHistoryContent(args: {
  role: string
  content: string
  speakerUsername?: string | null
  ownerUsername: string
}): string {
  const handle = (args.speakerUsername || args.ownerUsername).replace(/^[@&]/, '')
  const prefix = args.role === 'assistant' ? `&${handle}` : `@${handle}`
  return `${prefix}: ${args.content}`
}
