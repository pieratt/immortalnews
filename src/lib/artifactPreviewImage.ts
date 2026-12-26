/**
 * Usable image URLs from published artifact HTML — for chat footprints.
 * Skips data URIs and tiny inline placeholders; preserves first-seen order.
 */
export function extractArtifactPreviewImages(
  source: string | null | undefined,
  limit = 5,
): string[] {
  if (!source || limit <= 0) return []
  const found: string[] = []
  const seen = new Set<string>()
  const matches = source.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)
  for (const match of matches) {
    const url = match[1]?.trim()
    if (!url) continue
    if (url.startsWith('data:')) continue
    if (!/^https?:\/\//i.test(url)) continue
    if (seen.has(url)) continue
    seen.add(url)
    found.push(url)
    if (found.length >= limit) break
  }
  return found
}

/** @deprecated Prefer extractArtifactPreviewImages — kept for single-image call sites. */
export function extractArtifactPreviewImage(source: string | null | undefined): string | null {
  return extractArtifactPreviewImages(source, 1)[0] || null
}
