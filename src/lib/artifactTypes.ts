/**
 * Artifact type ids.
 *
 * Live product templates (composer + NL intent):
 *   postcard (Postcard)
 *
 * Other ids remain for old DB rows / aliases only.
 *
 * Legacy stored ids kept for existing DB rows / aliases:
 *   zine → presents as Player
 *   music · analysis → retired create paths; labels remain for old objects
 */
export const ARTIFACT_POST_TYPES = [
  'text',
  'page',
  'scroll',
  'postcard',
  'music',
  'gallery',
  'research',
  'analysis',
  'zine',
  'blank',
] as const

export type ArtifactPostType = (typeof ARTIFACT_POST_TYPES)[number]

/** Types makers can still create from the composer / API. */
export const ARTIFACT_LIVE_TYPES = [
  'postcard',
] as const

export type ArtifactLiveType = (typeof ARTIFACT_LIVE_TYPES)[number]

export function isArtifactPostType(value: unknown): value is ArtifactPostType {
  return typeof value === 'string' && ARTIFACT_POST_TYPES.includes(value as ArtifactPostType)
}

export function isLiveArtifactType(value: unknown): value is ArtifactLiveType {
  return typeof value === 'string' && ARTIFACT_LIVE_TYPES.includes(value as ArtifactLiveType)
}

/** True for retired types that still render from the DB. */
export function isRetiredArtifactType(value: unknown): value is 'music' | 'analysis' {
  return value === 'music' || value === 'analysis'
}

export const ARTIFACT_TYPE_LABELS: Record<ArtifactPostType, string> = {
  text: 'Chat',
  // Player (page) starts from the pre-served prompts/page.md design, fully
  // editable in the prompt X-ray. `zine` survives only as a legacy stored
  // type (old link-carousel artifacts); it presents as Player everywhere.
  // `blank` is the raw Sandbox slate: describe what to build, or paste a
  // complete HTML document and it publishes verbatim.
  page: 'Player',
  scroll: 'Scroll',
  postcard: 'Postcard',
  music: 'Music',
  gallery: 'Moodboard',
  research: 'Primer',
  analysis: 'Analysis',
  zine: 'Player',
  blank: 'Sandbox',
}

export const ARTIFACT_TYPE_ICONS: Record<ArtifactPostType, string> = {
  text: '💬',
  page: '▭',
  scroll: '☰',
  postcard: '✉',
  music: '♫',
  gallery: '▧',
  research: '⌕',
  analysis: '✦',
  zine: '▭',
  // Prefer <ArtifactTypeIcon type="blank" /> for UI — this is a text fallback.
  blank: '</>',
}

/** Brand tints for object types (composer chips, nav, AI bubbles). */
export const ARTIFACT_TYPE_COLORS: Record<ArtifactPostType, string> = {
  text: '#9aa4b2',
  page: '#00aeef',
  scroll: '#c4a484',
  postcard: '#e45a3c',
  music: '#1db954',
  gallery: '#da1c5c',
  research: '#8dc63f',
  analysis: '#a78bfa',
  zine: '#00aeef',
  blank: '#fbb040',
}
