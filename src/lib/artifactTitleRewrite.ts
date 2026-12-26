/** Escape text for HTML text nodes (not attributes). */
function escapeHtmlText(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Keep the visible Surf / object header in sync when a maker renames a chat.
 * Updates `<title>` and `.surf-title` (or the first `<h1>`) when present.
 */
export function rewriteArtifactTitleInHtml(source: string, title: string) {
  const safe = escapeHtmlText(title.trim().slice(0, 120))
  if (!safe || !source) return source

  let next = source
  if (/<title\b[^>]*>[\s\S]*?<\/title>/i.test(next)) {
    next = next.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, `<title>${safe}</title>`)
  }

  if (/class=["'][^"']*\bsurf-title\b[^"']*["']/i.test(next)) {
    next = next.replace(
      /(<([a-z0-9]+)\b[^>]*class=["'][^"']*\bsurf-title\b[^"']*["'][^>]*>)([\s\S]*?)(<\/\2>)/i,
      `$1${safe}$4`,
    )
  } else if (/<h1\b[^>]*>[\s\S]*?<\/h1>/i.test(next)) {
    next = next.replace(/(<h1\b[^>]*>)([\s\S]*?)(<\/h1>)/i, `$1${safe}$3`)
  }

  return next
}
