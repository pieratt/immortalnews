/** Live Exploders Club posts. Archived WVRLD-era threads use `FORUM_LEGACY_KIND`. */
export const FORUM_KIND = 'forum' as const
export const FORUM_LEGACY_KIND = 'forum_legacy' as const

/** Forum topics a new discussion can be filed under. */
export const FORUM_TOPICS = ['discussions', 'projects', 'favorites', 'meta'] as const

export type ForumTopic = (typeof FORUM_TOPICS)[number]

/**
 * Topics a new post can be filed under. Favorites is retired from the
 * choices but stays a real topic, so anything already filed there keeps it.
 */
export const FORUM_TOPIC_CHOICES: readonly ForumTopic[] = FORUM_TOPICS.filter(
  topic => topic !== 'favorites',
)

export const FORUM_TOPIC_LABELS: Record<ForumTopic, string> = {
  discussions: 'Talk',
  projects: 'Projects',
  favorites: 'Favorites',
  meta: 'Meta',
}

export const FORUM_TOPIC_EMOJI: Record<ForumTopic, string> = {
  discussions: '💬',
  projects: '🛠️',
  favorites: '⭐',
  meta: '🌀',
}

export function forumTopic(value: string | null | undefined): ForumTopic {
  if (value && (FORUM_TOPICS as readonly string[]).includes(value)) return value as ForumTopic
  return 'discussions'
}

const GLYPHS = [
  '·', '•', '…', '—', '–', '~', '≈',
  '#', '@', '%', '&', '*', '!', '?', '+', '=',
  '░', '▒', '▓', '█',
  '⌂', '⌘', '∆', '◊', '○', '●', '□', '■', '¤', '†',
]

function nextRand(state: number) {
  let x = state || 1
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  x = (x ^ (x >>> 16)) >>> 0
  return x
}

/** Symbols only. Length comes from the seed, never from the hidden text. */
export function alienGlyphs(seed: number, min = 16, max = 40) {
  let x = nextRand(seed)
  const span = Math.max(1, max - min + 1)
  const len = min + (x % span)
  let out = ''
  let sinceSpace = 0
  for (let i = 0; i < len; i++) {
    x = nextRand(x)
    out += GLYPHS[x % GLYPHS.length]
    sinceSpace += 1
    x = nextRand(x)
    if (sinceSpace > 2 && x % 5 === 0 && i < len - 1) {
      out += ' '
      sinceSpace = 0
    }
  }
  return out.trim()
}

export function alienFromText(text: string, min = 6, max = 12) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  }
  return alienGlyphs(h >>> 0, min, max)
}

type VeilProfile = {
  id?: number
  username?: string
  slug?: string
  title?: string | null
  avatarUrl?: string | null
  description?: string | null
  website?: string | null
}

type Veilable = {
  id: number
  comment?: string | null
  userProfile?: VeilProfile | null
  url?: unknown
  replies?: Veilable[]
  lastReply?: { id: number; createdAt: string; userProfile?: VeilProfile | null } | null
  participants?: VeilProfile[]
  parent?: { id: number; comment?: string | null } | null
  images?: string[]
}

function veilProfile(profile: VeilProfile | null | undefined, seed: number): VeilProfile | null | undefined {
  if (!profile) return profile
  return {
    ...profile,
    id: 0,
    username: alienGlyphs(seed, 4, 8).replace(/\s/g, ''),
    slug: '',
    title: null,
    avatarUrl: null,
    description: null,
    website: null,
  }
}

/**
 * Replace writing, names, avatars, and links with stable glyphs.
 * Call this on the server before a logged-out response is sent.
 * The stand-in length is seeded, so it does not reveal how long the post was.
 */
export function veilForumPost<T extends Veilable>(post: T): T {
  return {
    ...post,
    comment: alienGlyphs(post.id, 22, 64),
    userProfile: veilProfile(post.userProfile, post.id * 13 + 3),
    url: null,
    // Pictures are part of what was posted: they stay inside too.
    images: post.images ? [] : post.images,
    replies: post.replies?.map(reply => veilForumPost(reply)),
    parent: post.parent
      ? { ...post.parent, comment: alienGlyphs(post.parent.id, 12, 28) }
      : post.parent,
    lastReply: post.lastReply
      ? {
          ...post.lastReply,
          userProfile: veilProfile(post.lastReply.userProfile, post.lastReply.id * 13 + 9),
        }
      : post.lastReply,
    participants: post.participants?.map((person, index) =>
      veilProfile(person, post.id * 17 + index * 5 + 2) as VeilProfile,
    ),
  }
}
