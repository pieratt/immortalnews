/**
 * Shared bug report for failed builds and chat replies.
 * Same payload the utility bar copies — keep it free of prompts/HTML.
 */

import { readGenerationActivity } from './generationActivity'

export type WvrldErrorReport = {
  status: string
  kind?: string
  errorCode?: string
  title?: string
  artifactId?: string
  attemptId?: string
  href?: string
  provider?: string
  model?: string
}

export function formatWvrldErrorReport(input: WvrldErrorReport): string {
  const page = input.href
    || (typeof window !== 'undefined' ? window.location.href : '')
  return [
    `WVRLD error report — ${new Date().toISOString()}`,
    input.kind ? `kind: ${input.kind}` : '',
    `status: ${input.status}`,
    input.errorCode ? `code: ${input.errorCode}` : '',
    input.provider ? `provider: ${input.provider}` : '',
    input.model ? `model: ${input.model}` : '',
    input.title ? `object: ${input.title}` : '',
    input.artifactId ? `artifact: ${input.artifactId}` : '',
    input.attemptId ? `attempt: ${input.attemptId}` : '',
    page ? `page: ${page}` : '',
    typeof navigator !== 'undefined' ? `ua: ${navigator.userAgent}` : '',
  ].filter(Boolean).join('\n')
}

/** Only attach generate-attempt metadata when this job minted that attempt. */
export function attachAttemptToErrorReport(
  merged: WvrldErrorReport,
  attempt: {
    id?: string
    provider?: string | null
    model?: string | null
    safeErrorCode?: string | null
    artifact?: { title?: string }
  } | null,
): WvrldErrorReport {
  if (!attempt?.id) return merged
  // Image / FAL jobs never mint a generate attempt. Do not inherit the
  // leftover OpenAI row for this object.
  if (!merged.attemptId) return merged
  if (attempt.id !== merged.attemptId) return merged
  return {
    ...merged,
    errorCode: merged.errorCode || attempt.safeErrorCode || undefined,
    provider: merged.provider || attempt.provider || undefined,
    model: merged.model || attempt.model || undefined,
    title: merged.title || attempt.artifact?.title || undefined,
  }
}

/** Merge live utility-bar state + latest attempt metadata into a copyable report. */
export async function collectWvrldErrorReport(
  base: WvrldErrorReport,
): Promise<WvrldErrorReport> {
  const activity = typeof window !== 'undefined' ? readGenerationActivity() : null
  const sameObject = Boolean(
    activity
    && (!base.artifactId || activity.artifactId === base.artifactId),
  )
  const merged: WvrldErrorReport = {
    ...base,
    status: base.status || (sameObject ? activity?.status : '') || 'Request failed',
    errorCode: base.errorCode || (sameObject ? activity?.errorCode : undefined),
    title: base.title || (sameObject ? activity?.title : undefined),
    artifactId: base.artifactId || (sameObject ? activity?.artifactId : undefined),
    attemptId: base.attemptId || (sameObject ? activity?.attemptId : undefined),
    provider: base.provider || (sameObject ? activity?.provider : undefined),
    model: base.model || (sameObject ? activity?.model : undefined),
    href: base.href || (sameObject ? activity?.href : undefined)
      || (typeof window !== 'undefined' ? window.location.href : undefined),
  }

  const artifactId = merged.artifactId
  if (!artifactId) return merged
  try {
    const response = await fetch(
      `/api/artifacts/attempts?artifactId=${encodeURIComponent(artifactId)}`,
      { cache: 'no-store' },
    )
    const data = await response.json().catch(() => ({}))
    const attempt = data.attempt as {
      id?: string
      status?: string
      provider?: string | null
      model?: string | null
      safeErrorCode?: string | null
      artifact?: { title?: string }
    } | null
    return attachAttemptToErrorReport(merged, attempt)
  } catch {
    return merged
  }
}

export async function copyWvrldErrorReport(base: WvrldErrorReport) {
  const text = collectWvrldErrorReport(base).then(formatWvrldErrorReport)
  // Safari only lets a click write to the pasteboard if the write starts
  // during the click itself. Gathering the report takes a request, so hand
  // the pasteboard a promise now rather than the text later.
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': text.then(report => new Blob([report], { type: 'text/plain' })),
        }),
      ])
      return
    } catch {
      // Fall through to the plain write for browsers that refuse a promise.
    }
  }
  await navigator.clipboard.writeText(await text)
}
