/**
 * Addresses of the Rows site: the shelves drawn as a plain index. It is
 * a site of its own under `/rows`, with its own front page and its own
 * member pages, reading the same record as wvrld:
 *
 *   /rows                    everyone, every shelf
 *   /rows/spotify            everyone, one shelf
 *   /rows/pieratt            one member
 *   /rows/pieratt/spotify    one member, one shelf
 *
 * Middleware rewrites these to `src/app/wvrld/rows/[[...path]]`, so the
 * pages sit inside the wvrld layout and keep its Login, Add, and
 * Settings windows.
 */

import { oldeDeskFromSlug, oldeDeskSlug } from '@/lib/oldeDeskSlugs'
import { isShelfKind, type ShelfKind } from '@/lib/shelfShared'

export const ROWS_ROOT = '/rows'

/** Any Rows address. No handle is everyone; no kind is every shelf. */
export function rowsHref(handle?: string | null, kind?: ShelfKind | null): string {
  const parts = [ROWS_ROOT]
  if (handle) parts.push(`/${encodeURIComponent(handle)}`)
  if (kind) parts.push(`/${oldeDeskSlug(kind)}`)
  return parts.join('')
}

function kindFromSlug(slug: string): ShelfKind | null {
  const desk = oldeDeskFromSlug(slug)
  return isShelfKind(desk) ? desk : null
}

/** The segments after `/rows` → whose page and which shelf. Null is no such page. */
export function rowsParse(path: readonly string[]): { handle: string | null; kind: ShelfKind | null } | null {
  if (path.length === 0) return { handle: null, kind: null }
  if (path.length === 1) {
    const kind = kindFromSlug(path[0])
    return kind ? { handle: null, kind } : { handle: path[0], kind: null }
  }
  if (path.length === 2) {
    const kind = kindFromSlug(path[1])
    return kind ? { handle: path[0], kind } : null
  }
  return null
}
