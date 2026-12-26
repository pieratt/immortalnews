export const POST_NAV_TAG_CATEGORY = 'NAV'

export const POST_NAV_TAGS = [
  { slug: 'style', label: 'Style', description: 'products and fashion images', emoji: '◩' },
  { slug: 'art', label: 'Art', description: 'aesthetic links', emoji: '🎨' },
  { slug: 'mind', label: 'Mind', description: 'smart stuff', emoji: '🧠' },
  { slug: 'spirit', label: 'Spirit', description: 'spiritual links', emoji: '✨' },
  { slug: 'history', label: 'History', description: 'historical links', emoji: '🏛️' },
  { slug: 'health', label: 'Health', description: 'health links', emoji: '✚' },
  { slug: 'bio', label: 'Self', description: 'about the user', emoji: '👤' },
  { slug: 'chaos', label: 'Chaos', description: 'unsorted', emoji: '🌀' },
] as const

export type PostNavTagSlug = typeof POST_NAV_TAGS[number]['slug']

export const VISIBLE_POST_NAV_TAGS = POST_NAV_TAGS

export const POST_NAV_TAG_SLUGS = POST_NAV_TAGS.map(tag => tag.slug)

const POST_NAV_TAG_SET = new Set<string>(POST_NAV_TAG_SLUGS)

export function normalizePostNavTagSlugs(value: unknown): PostNavTagSlug[] {
  const rawValues = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : []

  const selected = Array.from(new Set(
    rawValues
      .map(item => typeof item === 'string' ? item.trim().toLowerCase() : '')
      .filter((slug): slug is PostNavTagSlug => POST_NAV_TAG_SET.has(slug)),
  ))

  if (selected.length === 0) return ['chaos']
  if (selected.length > 1 && selected.includes('chaos')) {
    return selected.filter(slug => slug !== 'chaos')
  }
  return selected
}

export function navTagLabel(slug: string) {
  return POST_NAV_TAGS.find(tag => tag.slug === slug)?.label || slug
}

export function navTagEmoji(slug: PostNavTagSlug) {
  return POST_NAV_TAGS.find(tag => tag.slug === slug)?.emoji || '📎'
}
