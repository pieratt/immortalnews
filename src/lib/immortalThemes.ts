/**
 * The themes the editor's queue can be narrowed to. The first eighteen
 * are what the passages turn out to be about, and where a picture is
 * about one of them it carries it too, so "Death" finds the passages
 * and the pictures alike. The last eight are kinds of picture.
 *
 * Which passage and which picture carries which is in `immortalTags`.
 * Runs on the server and in the browser alike.
 */
import type { ImmortalRef } from './immortalShared'
import { IMMORTAL_POST_THEMES, IMMORTAL_QUOTE_THEMES } from './immortalTags'

export type ImmortalTheme = { id: string; name: string }

export const IMMORTAL_THEMES: ImmortalTheme[] = [
  { id: 'de', name: 'Death' },
  { id: 'go', name: 'God' },
  { id: 'ma', name: 'Magic' },
  { id: 'my', name: 'Myth' },
  { id: 'as', name: 'Astrology' },
  { id: 'co', name: 'The cosmos' },
  { id: 'na', name: 'Nature' },
  { id: 'mi', name: 'Mind' },
  { id: 'se', name: 'The self' },
  { id: 'lo', name: 'Love' },
  { id: 'su', name: 'Suffering' },
  { id: 'wi', name: 'Wisdom' },
  { id: 'tr', name: 'Trickster' },
  { id: 'ar', name: 'Art' },
  { id: 'gi', name: 'The gift' },
  { id: 'po', name: 'Power' },
  { id: 'te', name: 'Machines' },
  { id: 'sy', name: 'Words' },
  { id: 'gd', name: 'Graphic design' },
  { id: 'bu', name: 'Buildings' },
  { id: 've', name: 'Vehicles' },
  { id: 'ob', name: 'Objects' },
  { id: 'cl', name: 'Clothes' },
  { id: 'pe', name: 'People' },
  { id: 'pa', name: 'Pattern' },
  { id: 'di', name: 'Diagrams' },
]

const KNOWN = new Set(IMMORTAL_THEMES.map(theme => theme.id))

export function isImmortalTheme(value: unknown): value is string {
  return typeof value === 'string' && KNOWN.has(value)
}

/** The themes a post or a passage carries. */
export function immortalThemesOf(ref: ImmortalRef): string[] {
  const tags = typeof ref === 'number' ? IMMORTAL_POST_THEMES[ref] : IMMORTAL_QUOTE_THEMES[Number(ref.slice(1))]
  return tags ? tags.split(' ').filter(tag => KNOWN.has(tag)) : []
}

export function immortalThemeName(id: string) {
  return IMMORTAL_THEMES.find(theme => theme.id === id)?.name ?? id
}
