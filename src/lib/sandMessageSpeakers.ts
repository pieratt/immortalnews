/** Shared speaker fields loaded with chat messages for attribution. */
export type MessageSpeaker = {
  id: number
  username: string
  slug: string
  avatarUrl?: string | null
  makerAesthetic?: unknown
} | null | undefined

export type MessageWithSpeakers = {
  id: string
  role: string
  content: string
  provider: string | null
  model?: string | null
  createdAt: Date
  authorProfile?: MessageSpeaker
  speakerProfile?: MessageSpeaker
}

type OwnerProfile = {
  id?: number
  username: string
  slug: string
  avatarUrl?: string | null
  makerAesthetic?: unknown
}

/** Sand handles are simple; LLM ids like `gpt-5.6-sol` / `claude-sonnet-4-6` are not. */
export function looksLikeSandHandle(value: string) {
  return /^[a-zA-Z][a-zA-Z0-9_]{0,31}$/.test(value)
}

function asSpeaker(profile: NonNullable<MessageSpeaker> | OwnerProfile) {
  return {
    id: profile.id ?? 0,
    username: profile.username,
    slug: profile.slug,
    avatarUrl: profile.avatarUrl ?? null,
    makerAesthetic: profile.makerAesthetic,
  }
}

/**
 * Profile shown for a bubble.
 * Humans (@): authorProfile, never the LLM `model` field.
 * Twins (&): speakerProfile (whose twin spoke), falling back to the artifact owner.
 *
 * Generation requests always show as the chat owner — admins posting-as another
 * member must not leave their own @handle / avatar on the opening prompt.
 */
export function resolveBubbleSpeaker(
  message: Pick<MessageWithSpeakers, 'role' | 'provider' | 'authorProfile' | 'speakerProfile' | 'model'>,
  owner: OwnerProfile,
) {
  if (message.role === 'assistant') {
    if (message.speakerProfile) return asSpeaker(message.speakerProfile)
    return asSpeaker(owner)
  }

  if (
    message.provider === 'artifact-generation-user'
    || message.provider === 'artifact-generation-prompt'
  ) {
    return asSpeaker(owner)
  }

  if (message.authorProfile) return asSpeaker(message.authorProfile)
  if (message.speakerProfile) return asSpeaker(message.speakerProfile)

  // Legacy public-chat-user rows stashed the asker username in `model`.
  // Generation rows also put the LLM id there — never treat those as people.
  if (
    message.provider === 'public-chat-user'
    && message.model
    && message.model !== owner.username
    && looksLikeSandHandle(message.model)
  ) {
    return {
      id: owner.id ?? 0,
      username: message.model,
      slug: message.model.toLowerCase(),
      avatarUrl: null as string | null,
      makerAesthetic: undefined as unknown,
      legacy: true as const,
    }
  }

  return asSpeaker(owner)
}

export function speakerWhoLabel(role: string, username: string) {
  return role === 'assistant' ? `&${username}` : `@${username}`
}

/** LLM id shown only on twin (&) bubbles — never beside a human @handle. */
export function aiModelLabel(
  message: Pick<MessageWithSpeakers, 'role' | 'provider' | 'model'>,
) {
  if (message.role !== 'assistant' || !message.model) return null
  if (looksLikeSandHandle(message.model)) return null
  if (
    message.provider === 'public-chat-ai'
    || message.provider === 'artifact-generation-ai'
    || message.provider === 'artifact-generation-error'
  ) {
    return message.model
  }
  return null
}
