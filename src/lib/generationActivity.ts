export const GENERATION_ACTIVITY_EVENT = 'wvrld:generation-activity'
export const GENERATION_ACTIVITY_KEY = 'wvrld-generation-activity'
export const GENERATION_ACTIVITIES_KEY = 'wvrld-generation-activities'
/** Queue "More pictures" bars — one per post so several can stack. */
export const OLDE_EXPAND_ACTIVITY_PREFIX = 'olde-expand-'

export function oldeExpandArtifactId(quoteId: number) {
  return `${OLDE_EXPAND_ACTIVITY_PREFIX}${quoteId}`
}

export function isOldeExpandActivity(artifactId: string) {
  return artifactId.startsWith(OLDE_EXPAND_ACTIVITY_PREFIX)
}

/**
 * Explicit maker STOP — distinct from dismissing the bar (which lets the
 * build finish). The composer that owns the in-flight submit listens and
 * erases all evidence of the stopped post.
 */
export const GENERATION_STOPPED_EVENT = 'wvrld:generation-stopped'

export function announceGenerationStopped(artifactId: string) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(GENERATION_STOPPED_EVENT, {
    detail: { artifactId },
  }))
}

export type GenerationActivity = {
  artifactId: string
  attemptId?: string
  href: string
  title: string
  status: string
  state: 'working' | 'complete' | 'failed' | 'testing' | 'ready'
  startedAt: number
  /** When the bar flipped to complete — used to settle confirmations. */
  completedAt?: number
  /** Safe provider/app error code when state is failed (e.g. credential_required). */
  errorCode?: string
  /** Image jobs are `fal`; object builds use the chat provider. */
  provider?: string
  model?: string
  /** Wvrld folder this paste belongs to, once it can be named. */
  desk?: string
}

function clip(value: string, max: number) {
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`
}

/** Keep the persisted blob tiny — only UI chrome, never prompts or HTML. */
function compact(activity: GenerationActivity): GenerationActivity {
  return {
    artifactId: activity.artifactId.slice(0, 64),
    ...(activity.attemptId ? { attemptId: activity.attemptId.slice(0, 64) } : {}),
    href: clip(activity.href || '/', 400),
    title: clip(activity.title || 'Object', 120),
    status: clip(activity.status || '', 200),
    state: activity.state,
    startedAt: activity.startedAt,
    ...(activity.completedAt ? { completedAt: activity.completedAt } : {}),
    ...(activity.errorCode ? { errorCode: activity.errorCode.slice(0, 64) } : {}),
    ...(activity.provider ? { provider: clip(activity.provider, 32) } : {}),
    ...(activity.model ? { model: clip(activity.model, 80) } : {}),
    ...(activity.desk ? { desk: clip(activity.desk, 32) } : {}),
  }
}

function isQuotaError(error: unknown) {
  return (
    error instanceof DOMException
    && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  ) || (
    typeof error === 'object'
    && error !== null
    && 'name' in error
    && (error as { name?: string }).name === 'QuotaExceededError'
  )
}

function writeStorage(key: string, payload: string) {
  try {
    localStorage.setItem(key, payload)
    return
  } catch (error) {
    if (!isQuotaError(error)) throw error
    localStorage.removeItem(key)
    try {
      localStorage.setItem(key, payload)
      return
    } catch {
      try {
        sessionStorage.setItem(key, payload)
      } catch {
        // Memory-only via the CustomEvent below — still enough for the bar.
      }
    }
  }
}

function persistList(list: GenerationActivity[]) {
  if (typeof window === 'undefined') return
  try {
    if (!list.length) {
      localStorage.removeItem(GENERATION_ACTIVITIES_KEY)
      localStorage.removeItem(GENERATION_ACTIVITY_KEY)
      sessionStorage.removeItem(GENERATION_ACTIVITIES_KEY)
      sessionStorage.removeItem(GENERATION_ACTIVITY_KEY)
      return
    }
    const compacted = list.map(compact)
    writeStorage(GENERATION_ACTIVITIES_KEY, JSON.stringify(compacted))
    writeStorage(GENERATION_ACTIVITY_KEY, JSON.stringify(compacted[compacted.length - 1]))
  } catch {
    // Never let a storage hiccup break a build.
  }
}

function readSingleActivity(): GenerationActivity | null {
  try {
    const raw = localStorage.getItem(GENERATION_ACTIVITY_KEY)
      || sessionStorage.getItem(GENERATION_ACTIVITY_KEY)
    return raw ? JSON.parse(raw) as GenerationActivity : null
  } catch {
    return null
  }
}

export function readGenerationActivities(): GenerationActivity[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(GENERATION_ACTIVITIES_KEY)
      || sessionStorage.getItem(GENERATION_ACTIVITIES_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // Fall through to the single-key snapshot.
  }
  const one = readSingleActivity()
  return one ? [one] : []
}

function publishList(list: GenerationActivity[]) {
  if (typeof window === 'undefined') return
  persistList(list)
  window.dispatchEvent(new CustomEvent(GENERATION_ACTIVITY_EVENT, {
    detail: list[list.length - 1] ?? null,
  }))
}

function upsertActivity(next: GenerationActivity) {
  const list = readGenerationActivities().filter(row => row.artifactId !== next.artifactId)
  publishList([...list, next])
}

export function startGenerationActivity(input: {
  artifactId: string
  href?: string
  title?: string
  status?: string
  provider?: string
  model?: string
  errorCode?: string
  /** Waiting for Enter — same chip later flips to working. */
  state?: GenerationActivity['state']
  /** Folder the paste already belongs to. Kept if a later start omits it. */
  desk?: string
}) {
  const existing = readGenerationActivities().find(row => row.artifactId === input.artifactId)
  const desk = input.desk || existing?.desk
  upsertActivity({
    artifactId: input.artifactId,
    href: input.href || existing?.href || window.location.href,
    title: input.title || existing?.title || 'Object',
    status: input.status || 'Preparing…',
    state: input.state || 'working',
    startedAt: (input.state || 'working') === 'working' && existing?.state === 'ready'
      ? Date.now()
      : (existing?.startedAt || Date.now()),
    ...(input.provider ? { provider: input.provider } : {}),
    ...(input.model ? { model: input.model } : {}),
    ...(input.errorCode ? { errorCode: input.errorCode } : {}),
    ...(desk ? { desk } : {}),
  })
}

export function updateGenerationActivity(
  artifactId: string,
  update: Partial<Pick<GenerationActivity, 'attemptId' | 'href' | 'title' | 'status' | 'state' | 'errorCode' | 'provider' | 'model' | 'desk'>>,
) {
  if (typeof window === 'undefined') return
  const list = readGenerationActivities()
  const index = list.findIndex(row => row.artifactId === artifactId)
  if (index < 0) return
  list[index] = { ...list[index], ...update }
  publishList(list)
}

/** True for `/:handle/:slug` object pages (legacy `/sand/…` still accepted). */
function isSandObjectHref(href: string) {
  try {
    const path = (href.startsWith('http') ? new URL(href).pathname : href.split('?')[0] || '')
      .replace(/\/+$/, '')
    return /^\/(?:sand\/)?[^/]+\/[^/]+$/.test(path)
  } catch {
    return false
  }
}

/**
 * Prefer a stable object URL over whatever tab the maker happens to be on.
 * Finishing a long build must not rewrite Preview to a profile/feed page.
 */
function resolveActivityHref(currentHref: string, nextHref?: string) {
  if (!nextHref) return currentHref
  if (isSandObjectHref(nextHref)) return nextHref
  if (isSandObjectHref(currentHref)) return currentHref
  return nextHref
}

export function finishGenerationActivity(
  artifactId: string,
  result: {
    href?: string
    title?: string
    error?: string
    errorCode?: string
    attemptId?: string
    provider?: string
    model?: string
    /** Prompt Test finished — HTML preview only until the maker Saves. */
    testing?: boolean
    status?: string
    desk?: string
  } = {},
) {
  if (typeof window === 'undefined') return
  const list = readGenerationActivities()
  const current = list.find(row => row.artifactId === artifactId)
  if (!current) return
  upsertActivity({
    ...current,
    href: resolveActivityHref(current.href, result.href),
    title: result.title || current.title,
    ...(result.attemptId ? { attemptId: result.attemptId } : {}),
    status: result.error
      || result.status
      || result.title
      || current.title
      || 'Build complete',
    state: result.error ? 'failed' : result.testing ? 'testing' : 'complete',
    ...(result.error || result.testing
      ? {}
      : { completedAt: current.completedAt || Date.now() }),
    ...(result.error
      ? { errorCode: result.errorCode || current.errorCode }
      : { errorCode: undefined }),
    ...(result.provider || current.provider
      ? { provider: result.provider || current.provider }
      : {}),
    ...(result.model || current.model
      ? { model: result.model || current.model }
      : {}),
    ...(result.desk || current.desk ? { desk: result.desk || current.desk } : {}),
  })
}

/** Write a full activity snapshot (used by the construction bar for terminal states). */
export function setGenerationActivity(activity: GenerationActivity) {
  upsertActivity(activity)
}

/** Dismiss one bar, or every bar when no id is given. */
export function clearGenerationActivity(artifactId?: string) {
  if (!artifactId) {
    publishList([])
    return
  }
  publishList(readGenerationActivities().filter(row => row.artifactId !== artifactId))
}

/** Latest activity — sand editors that only track one chip. */
export function readGenerationActivity(): GenerationActivity | null {
  const list = readGenerationActivities()
  return list[list.length - 1] ?? null
}

/**
 * While a long /generate fetch is in flight, poll for the attempt row so the
 * construction-bar STOP can abort mid-build (attemptId is only in the final
 * JSON response otherwise).
 */
export function watchGenerationAttempt(artifactId: string): () => void {
  if (typeof window === 'undefined') return () => undefined
  const timer = window.setInterval(() => {
    void fetch(
      `/api/artifacts/attempts?artifactId=${encodeURIComponent(artifactId)}`,
      { cache: 'no-store' },
    )
      .then(response => response.json().catch(() => ({})))
      .then(data => {
        const attempt = data?.attempt
        if (
          attempt?.id
          && ['queued', 'running'].includes(attempt.status)
        ) {
          updateGenerationActivity(artifactId, {
            attemptId: attempt.id,
            ...(typeof attempt.stage === 'string' && attempt.stage
              ? { status: attempt.stage }
              : {}),
          })
        }
      })
      .catch(() => undefined)
  }, 800)
  return () => window.clearInterval(timer)
}
