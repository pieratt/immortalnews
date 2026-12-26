export const SAND_BOOKMARKS_KEY = 'sand-bookmarks-v1'

export type SandBookmark = {
  key: string
  target: 'artifact' | 'url' | 'message'
  href: string
  title: string
  savedAt: string
}

export function readSandBookmarks(): SandBookmark[] {
  if (typeof window === 'undefined') return []
  try {
    const value = JSON.parse(localStorage.getItem(SAND_BOOKMARKS_KEY) || '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

export function hasSandBookmark(key: string) {
  return readSandBookmarks().some(bookmark => bookmark.key === key)
}

export function setSandBookmark(bookmark: SandBookmark, on: boolean) {
  const bookmarks = readSandBookmarks().filter(item => item.key !== bookmark.key)
  if (on) bookmarks.unshift(bookmark)
  localStorage.setItem(SAND_BOOKMARKS_KEY, JSON.stringify(bookmarks))
  window.dispatchEvent(new CustomEvent('sand-bookmarks-change'))
}
