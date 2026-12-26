/**
 * Lightweight session memory for Prompt / HTML editor drafts.
 * Survives tab switches and router.refresh remounts within the same tab.
 */

export type EditorDraftKind = 'prompt' | 'html' | 'card-prompt' | 'card-html' | 'postcard-editor'

const MAX_CHARS = 1_000_000

function storageKey(kind: EditorDraftKind, artifactId: string) {
  return `sand-editor-draft:${kind}:${artifactId.slice(0, 64)}`
}

export function stashEditorDraft(
  kind: EditorDraftKind,
  artifactId: string,
  text: string,
) {
  if (typeof window === 'undefined' || !artifactId) return
  const next = text.slice(0, MAX_CHARS)
  try {
    if (!next.trim()) {
      sessionStorage.removeItem(storageKey(kind, artifactId))
      return
    }
    sessionStorage.setItem(storageKey(kind, artifactId), next)
  } catch {
    // Private mode / quota — drafts only last until remount.
  }
}

export function readEditorDraft(
  kind: EditorDraftKind,
  artifactId: string,
): string | null {
  if (typeof window === 'undefined' || !artifactId) return null
  try {
    const raw = sessionStorage.getItem(storageKey(kind, artifactId))
    return typeof raw === 'string' && raw.length ? raw : null
  } catch {
    return null
  }
}

export function clearEditorDraft(kind: EditorDraftKind, artifactId: string) {
  if (typeof window === 'undefined' || !artifactId) return
  try {
    sessionStorage.removeItem(storageKey(kind, artifactId))
  } catch {
    /* ignore */
  }
}
