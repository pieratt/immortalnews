/**
 * Who posted a thing elsewhere, and how what they wrote begins, so the
 * page can sign it the way it is signed there: the face, the name, the
 * @, and the first of their words.
 *
 * X's posts carry all of that already. An Instagram post says it in the
 * title and the description of its own page; a post on Ben's Tumblrs is
 * his. What a page did not say when it was filed is looked up in
 * `immortalSaid.ts`, or by `immortalFaces.ts` when it is first shown.
 */
import { decodeEntities } from './forumEmbeds'

export type ImmortalSaid = { handle: string; name: string; text: string }

/** How much of what someone wrote under a picture is shown. The rest is where they wrote it. */
export const IMMORTAL_OPENING = 180

/** How a piece of writing begins: whole if it is short, else cut between two words. */
export function immortalOpening(text: string, most = IMMORTAL_OPENING) {
  const clean = text.replace(/\r/g, '').replace(/[^\S\n]+/g, ' ').replace(/(^| ?\n)[\s.•·]*(?=\n|$)/g, '').replace(/ ?\n\s*/g, '\n').trim()
  const chars = Array.from(clean)
  if (chars.length <= most) return clean
  const cut = chars.slice(0, most + 1).join('')
  // Writing with no spaces in it (Japanese, say) is cut where it falls.
  const gap = cut.search(/\s\S*$/)
  const kept = gap > most / 2 ? cut.slice(0, gap) : chars.slice(0, most).join('')
  return `${kept.replace(/[\s,;:.–—-]+$/, '')}…`
}

/**
 * An Instagram post's account and words, out of its page's title
 * (`Name on Instagram: "…"`) and description (`95 likes, 14 comments -
 * handle on December 16, 2020: "…".`). What neither says is empty.
 */
export function immortalInstagramSaid(title: string | null | undefined, description: string | null | undefined): ImmortalSaid {
  const [head, about] = [title?.trim() ?? '', description?.trim() ?? '']
  const told = about.match(/^(?:[\d.,]+[KMB]? likes?, [\d.,]+[KMB]? comments? - )?([\w.]+) on [A-Z][a-z]+ \d{1,2}, \d{4}(?::\s*"([\s\S]*?)"?\.?)?$/)
  const titled = head.match(/^([\s\S]*?) on Instagram(?::\s*"([\s\S]*?)"?)?$/)
  const signed = head.match(/^([\s\S]*?) \(@([\w.]+)\)/)
  return {
    // Told in another language, the handle comes last.
    handle: told?.[1] ?? signed?.[2] ?? (titled ? about.match(/ - ([\w.]+)$/)?.[1] : undefined) ?? '',
    name: (titled?.[1] ?? signed?.[1] ?? '').replace(/^@/, '').trim(),
    text: (told?.[2] ?? titled?.[2] ?? '').trim(),
  }
}

/** The same, out of the page itself. Null where it is not a post's page (a wall to sign in at, say). */
export function immortalInstagramPage(html: string): ImmortalSaid | null {
  const meta = (name: string) => decodeEntities(html.match(new RegExp(`<meta property="og:${name}" content="([^"]*)"`))?.[1] ?? '')
  const said = immortalInstagramSaid(meta('title'), meta('description'))
  return said.handle ? said : null
}

/** Ben's own Tumblrs that stand at an address of their own. */
const TUMBLRS: Record<string, { handle: string; name: string }> = {
  'gimmickbook.com': { handle: 'gimmickbook', name: 'Gimmick Book' },
  'blog.pieratt.com': { handle: 'pieratt', name: 'Ben Pieratt' },
}

/** Whose Tumblr an address is on, with their picture there. Null where it is not a Tumblr. */
export function immortalTumblrBy(url: string) {
  let host = ''
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return null
  }
  const name = host.match(/^([a-z0-9-]+)\.tumblr\.com$/)?.[1]
  const blog = TUMBLRS[host] ?? (name ? { handle: name, name } : null)
  return blog ? { ...blog, avatar: `https://api.tumblr.com/v2/blog/${host}/avatar/64` } : null
}
