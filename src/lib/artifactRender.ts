const configuredOrigin = (process.env.NEXT_PUBLIC_ARTIFACT_RENDER_ORIGIN || '').replace(/\/$/, '')

export function artifactRenderUrl(
  artifactId: string,
  version?: string | number | null,
  options?: { draft?: boolean; tilt?: 'soft' },
) {
  const path = `/api/artifacts/render/${encodeURIComponent(artifactId)}`
  const url = configuredOrigin ? `${configuredOrigin}${path}` : path
  const params = new URLSearchParams()
  if (version != null && version !== '') params.set('v', String(version))
  // Owner-only: serve currentRevision instead of published (Test drafts).
  if (options?.draft) params.set('draft', '1')
  // Calms the postcard's random rest tilt (read by the card's own script) —
  // the vertical /stack feed reads messy at the full scatter band.
  if (options?.tilt) params.set('tilt', options.tilt)
  const query = params.toString()
  return query ? `${url}?${query}` : url
}
