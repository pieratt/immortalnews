/**
 * Promote both lenses of an object master (prompt design + HTML shell).
 * Update Master from either tab should write the same shared baseline.
 */

export type PromoteObjectMastersResult = {
  promptPromoted: boolean
  htmlPromoted: boolean
  file?: string
  diskWritten?: boolean
  originalPrompt?: string
  errors: string[]
}

async function postMaster(body: Record<string, unknown>) {
  const response = await fetch('/api/artifacts/master-prompt', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = await response.json().catch(() => ({}))
  return { ok: response.ok, result }
}

/** True when HTML carries a <style> block worth promoting as the shell. */
export function htmlHasPromotableShell(html: string) {
  return /<style\b[^>]*>[\s\S]*?<\/style>/i.test(html)
}

export async function promoteObjectMasters(args: {
  type: string
  prompt?: string
  html?: string
}): Promise<PromoteObjectMastersResult> {
  const prompt = typeof args.prompt === 'string' ? args.prompt.trim() : ''
  const html = typeof args.html === 'string' ? args.html.trim() : ''
  const errors: string[] = []
  let promptPromoted = false
  let htmlPromoted = false
  let file: string | undefined
  let diskWritten: boolean | undefined
  let originalPrompt: string | undefined

  if (prompt) {
    const { ok, result } = await postMaster({ prompt, type: args.type })
    if (!ok) {
      errors.push(typeof result.error === 'string' ? result.error : 'Could not update the prompt master')
    } else {
      promptPromoted = true
      if (typeof result.file === 'string') file = result.file
      if (typeof result.diskWritten === 'boolean') diskWritten = result.diskWritten
      if (typeof result.originalPrompt === 'string') originalPrompt = result.originalPrompt
    }
  }

  if (html && htmlHasPromotableShell(html)) {
    const { ok, result } = await postMaster({ html, type: args.type })
    if (!ok) {
      errors.push(typeof result.error === 'string' ? result.error : 'Could not update the HTML master')
    } else {
      htmlPromoted = true
      if (typeof result.file === 'string' && !file) file = result.file
      if (typeof result.diskWritten === 'boolean') {
        diskWritten = diskWritten === undefined
          ? result.diskWritten
          : diskWritten && result.diskWritten
      }
    }
  } else if (html && !htmlHasPromotableShell(html)) {
    errors.push('HTML has no <style> block to promote as the shared shell')
  }

  if (!promptPromoted && !htmlPromoted && !errors.length) {
    errors.push('Nothing to promote — need a prompt and/or HTML with a <style> block')
  }

  return { promptPromoted, htmlPromoted, file, diskWritten, originalPrompt, errors }
}

/** Load companion HTML for the object (session draft → current revision). */
export async function loadCompanionHtml(artifactId: string, fallback?: string) {
  const local = fallback?.trim()
  if (local && htmlHasPromotableShell(local)) return local
  try {
    const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}`, {
      cache: 'no-store',
    })
    if (!response.ok) return local || ''
    const data = await response.json().catch(() => ({}))
    const current = data.artifact?.currentRevision?.source
    const published = data.artifact?.publishedRevision?.source
    const source = typeof current === 'string' ? current : typeof published === 'string' ? published : ''
    return source.trim() || local || ''
  } catch {
    return local || ''
  }
}

/** Load companion prompt for the object (session draft → saved design prompt). */
export async function loadCompanionPrompt(artifactId: string, fallback?: string) {
  const local = fallback?.trim()
  if (local) return local
  try {
    const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/prompt`, {
      cache: 'no-store',
    })
    if (!response.ok) return ''
    const data = await response.json().catch(() => ({}))
    return typeof data.prompt === 'string' ? data.prompt.trim() : ''
  } catch {
    return ''
  }
}
