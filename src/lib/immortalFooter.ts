/**
 * What stands at the foot of IMMORTAL, and the editor's changes to it.
 *
 * Two of its lists make themselves (the books and the people, read out
 * of what has been kept), and so do the site's particulars and the
 * windows onto the other sites. Over those lie the editor's changes:
 * lines added to a list, which stand at its head, and lines taken off,
 * which stay off however the list is made again. Nothing here touches
 * the database: the changes are kept in the editor's record.
 */
import { immortalBareUrl } from './immortalShared'

/** The lists an editor can add a line to. */
export const IMMORTAL_LISTS = ['books', 'people', 'meta'] as const
/** And the windows onto the other sites, which can be taken off and put back. */
export const IMMORTAL_PORTALS = [
  { id: 'bca', name: 'Book Cover Archive', site: 'bookcoverarchive.com', href: 'https://bookcoverarchive.com/' },
  { id: 'gfe', name: 'Graphics from Earth', site: 'graphicsfromearth.com', href: 'https://graphicsfromearth.com/' },
  { id: 'daywreckers', name: 'Daywreckers', site: 'daywreckers.com', href: 'https://www.daywreckers.com/' },
] as const
export type ImmortalPortalId = (typeof IMMORTAL_PORTALS)[number]['id']

/** The site's particulars that can be taken off. The way in is not one: the editor needs it. */
export const IMMORTAL_META = ['Editor', 'Build', 'Host', 'Stack', 'Source', 'Feed', 'Log'] as const

export type ImmortalList = (typeof IMMORTAL_LISTS)[number]
type Group = ImmortalList | 'portals'

export type ImmortalLine = {
  key: string
  text: string
  href: string | null
  /** Whether an editor wrote it. */
  mine: boolean
}

export type ImmortalFooterEdits = {
  added: Record<ImmortalList, { id: string; text: string; href: string | null }[]>
  /** The keys of the lines taken off. */
  off: Record<Group, string[]>
  /** Whose work Graphics from Earth shows, by its id there. Null for whoever is newest. */
  artist: string | null
}

const TEXT_MOST = 300
const LINES_MOST = 100

export function immortalFooterEmpty(): ImmortalFooterEdits {
  return { added: { books: [], people: [], meta: [] }, off: { books: [], people: [], meta: [], portals: [] }, artist: null }
}

const isList = (value: unknown): value is ImmortalList => (IMMORTAL_LISTS as readonly unknown[]).includes(value)
const isGroup = (value: unknown): value is Group => isList(value) || value === 'portals'
const isKey = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 600

/**
 * An address as someone types one: `example.com/a` as well as the whole
 * of it. Only the web's own two schemes, so a line can never run a
 * script. Null where it is not an address.
 */
export function immortalAddress(typed: string): string | null {
  const said = typed.trim()
  if (!said || /\s/.test(said)) return null
  const whole = /^[a-z][a-z0-9+.-]*:/i.test(said) && !/^[^/:]+:\d+(\/|$)/.test(said) ? said : `https://${said}`
  try {
    const url = new URL(whole)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return url.hostname.includes('.') ? url.href : null
  } catch {
    return null
  }
}

/** The changes, read out of the record. Anything that is not one is left out. */
export function immortalFooterOf(value: unknown): ImmortalFooterEdits {
  const edits = immortalFooterEmpty()
  if (!value || typeof value !== 'object') return edits
  const raw = value as { added?: Record<string, unknown>; off?: Record<string, unknown>; artist?: unknown }
  for (const list of IMMORTAL_LISTS) {
    const lines = raw.added?.[list]
    if (!Array.isArray(lines)) continue
    for (const line of lines as { id?: unknown; text?: unknown; href?: unknown }[]) {
      if (!line || !isKey(line.id) || typeof line.text !== 'string' || !line.text) continue
      edits.added[list].push({ id: line.id, text: line.text, href: typeof line.href === 'string' ? immortalAddress(line.href) : null })
    }
  }
  for (const group of [...IMMORTAL_LISTS, 'portals'] as const) {
    const keys = raw.off?.[group]
    if (Array.isArray(keys)) edits.off[group] = [...new Set(keys.filter(isKey))]
  }
  if (isKey(raw.artist)) edits.artist = raw.artist
  return edits
}

/** A change to the foot of the page, as it is posted. */
export type ImmortalFooterChange =
  | { do: 'add'; list: ImmortalList; text: string; href: string }
  | { do: 'off'; list: Group; key: string }
  | { do: 'on'; list: Group; key: string }
  | { do: 'artist'; artist: string | null }

/**
 * Make a posted change. Null if it is not one, or is an empty line.
 *
 * A new line is words, or an address, or words with an address behind
 * them. An address alone is shown as it is said aloud; an `@name` alone,
 * among the people, is their page on X. A line an editor wrote goes for
 * good when it is taken off; any other can be put back.
 */
export function immortalFooterChanged(edits: ImmortalFooterEdits, change: unknown, id: string): ImmortalFooterEdits | null {
  if (!change || typeof change !== 'object') return null
  const asked = change as { do?: unknown; list?: unknown; key?: unknown; text?: unknown; href?: unknown; artist?: unknown }
  if (asked.do === 'artist') {
    return asked.artist === null || isKey(asked.artist) ? { ...edits, artist: asked.artist } : null
  }
  if (asked.do === 'add') {
    if (!isList(asked.list) || typeof asked.text !== 'string') return null
    const typed = typeof asked.href === 'string' ? asked.href.trim() : ''
    let text = asked.text.trim().replace(/\s+/g, ' ').slice(0, TEXT_MOST)
    let href = typed ? immortalAddress(typed) : null
    // A link that is not one is not quietly dropped.
    if (typed && !href) return null
    if (!typed && /^https?:\/\//i.test(text)) href = immortalAddress(text)
    if (!typed && asked.list === 'people' && /^@\w{1,30}$/.test(text)) href = `https://x.com/${text.slice(1)}`
    if (href && (!text || /^https?:\/\//i.test(text))) text = immortalBareUrl(href).slice(0, TEXT_MOST)
    if (!text || edits.added[asked.list].length >= LINES_MOST) return null
    return { ...edits, added: { ...edits.added, [asked.list]: [...edits.added[asked.list], { id, text, href }] } }
  }
  if ((asked.do === 'off' || asked.do === 'on') && isGroup(asked.list) && isKey(asked.key)) {
    const { list, key } = asked
    if (asked.do === 'off' && list !== 'portals' && edits.added[list].some(line => line.id === key)) {
      return { ...edits, added: { ...edits.added, [list]: edits.added[list].filter(line => line.id !== key) } }
    }
    const rest = edits.off[list].filter(other => other !== key)
    return { ...edits, off: { ...edits.off, [list]: asked.do === 'off' ? [...rest, key] : rest } }
  }
  return null
}

/** One list as it stands: the editor's own lines first, then those it makes itself, less what is off; and what is off. */
export function immortalLines(list: ImmortalList, made: Omit<ImmortalLine, 'mine'>[], edits: ImmortalFooterEdits) {
  const off = new Set(edits.off[list])
  const own = edits.added[list].map(({ id, text, href }) => ({ key: id, text, href, mine: true }))
  const lines = made.map(line => ({ ...line, mine: false }))
  return { on: [...own, ...lines.filter(line => !off.has(line.key))], off: lines.filter(line => off.has(line.key)) }
}
