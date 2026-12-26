'use client'

/**
 * Wvrld submissions, decoupled from the composer and narrated by the
 * site-wide utility bar (GenerationConstructionBar — mounted in the root
 * layout, so it follows the member across pages).
 *
 * The bar is driven through the same generationActivity storage the sand
 * build uses; each submit gets a pseudo artifact id (`olde-quote-<token>`)
 * so all of the bar's machinery — animated working state, elapsed clock,
 * STOP, Try again, Dismiss, completion states — works unmodified:
 *
 *  - The submit runs here at module level, not inside the composer, so
 *    client-side navigation can't kill it. The bar keeps narrating.
 *  - The token is stored on the Quote row, so a hard reload can re-attach
 *    to a post the server is still filing (reattachOldeSubmission), and a
 *    retry can never file the entry twice (the API returns the existing row).
 *  - STOP leaves no evidence: the bar's Stop finds no attempt row and
 *    announces GENERATION_STOPPED_EVENT; we abort the in-flight fetch and
 *    chase-delete the quote if the server finished anyway. The composer
 *    restores the typed text.
 *  - The bar's "Try again" replays the stashed POST payload verbatim
 *    (generationRetry), which our idempotent API accepts.
 */

import {
  GENERATION_STOPPED_EVENT,
  startGenerationActivity,
  updateGenerationActivity,
  finishGenerationActivity,
  readGenerationActivities,
  clearGenerationActivity,
} from '@/lib/generationActivity'
import { stashGenerationRetry, clearGenerationRetry } from '@/lib/generationRetry'
import { oldeKind } from '@/lib/oldeLinks'
import { oldeQuotePath } from '@/lib/oldeTechShared'
import { OLDE_LOGIN_EVENT } from './OldeNav'
import { prepareOldeUpload } from './oldeImageFile'
import { announceOldeFeedInsert, oldeConfirmationFolderHref, oldeDeskKind, oldeKindFromPaste, oldePostedFolderStatus, oldeSubmitErrorStatus } from './oldePendingPost'

/** Fired after a submit lands so wvrld pages refresh their feeds. */
export const OLDE_POSTED_EVENT = 'olde:posted'

/** Last successful file — the feed uses this to pull the new row in. */
export let lastOldePostedAt = 0
/** True when the new row was injected into the live feed (no refresh). */
export let lastOldePostedLive = false

export type OldePostedDetail = {
  /** The post that was filed. */
  id?: number
  /** It was a picture, pasted or picked. */
  picture?: boolean
  quote?: Record<string, unknown>
  live?: boolean
}

export function markOldePosted(detail?: OldePostedDetail) {
  lastOldePostedAt = Date.now()
  lastOldePostedLive = Boolean(detail?.live && detail.quote)
  window.dispatchEvent(new CustomEvent(OLDE_POSTED_EVENT, { detail }))
}

const ACTIVITY_PREFIX = 'olde-quote-'

/** Submits running in this JS context — reattach polling stays out of their way. */
const activeTokens = new Set<string>()
/** Stopped submits already being chase-deleted — never chase one twice. */
const chasingTokens = new Set<string>()

export function oldeActivityToken(artifactId: string | undefined | null): string | null {
  if (!artifactId?.startsWith(ACTIVITY_PREFIX)) return null
  return artifactId.slice(ACTIVITY_PREFIX.length) || null
}

/** Pre-generated so a composer can match bar events to its own submit. */
export function newOldeArtifactId(): string {
  return `${ACTIVITY_PREFIX}${crypto.randomUUID()}`
}

export type OldeSubmission = {
  text: string
  image?: File | null
  /** Extra pasted pictures after the lead. */
  images?: File[]
  /** Links tab: the note is a url dump; the server unfurls it. */
  links?: boolean
  replyToId?: number
  /** Reply without a reference — plain talk, no librarian. */
  plain?: boolean
}

export type OldeSubmitOutcome = 'posted' | 'stopped' | 'failed' | 'login'

function submissionFiles(input: OldeSubmission): File[] {
  if (input.images?.length) return input.images
  return input.image ? [input.image] : []
}

function submissionTitle(input: OldeSubmission): string {
  const text = input.text.trim()
  if (text) return text.length <= 64 ? text : `${text.slice(0, 63)}…`
  if (input.links) return 'Link list'
  return 'Picture entry'
}

/** After a dropped POST, the server may still have filed the quote. */
async function recoverPostedQuote(token: string, waitMs = 45_000): Promise<number | null> {
  const deadline = Date.now() + waitMs
  while (Date.now() < deadline) {
    const response = await fetch(
      `/api/quotes/status?token=${encodeURIComponent(token)}`,
      { cache: 'no-store' },
    ).catch(() => null)
    const data = await response?.json().catch(() => null)
    if (typeof data?.quote?.id === 'number') return data.quote.id
    await new Promise(resolve => setTimeout(resolve, 2_000))
  }
  return null
}

function workingStatus(input: OldeSubmission): string {
  if (input.plain) return 'Posting your reply…'
  if (input.links) return 'GPT is unfurling links and sorting the entry…'
  if (submissionFiles(input).length) return 'GPT is sourcing the picture…'
  return 'GPT is sorting the entry — passage, source, remarks…'
}

function doneStatus(input: OldeSubmission, kind = oldeKindFromPaste(input.text, submissionFiles(input).length > 0)): string {
  if (input.plain) return 'Reply posted'
  return oldePostedFolderStatus(kind)
}

/** Confirmation opens the folder for this post, not the single-link page. */
function filedFolderHref(
  input: { text: string; image?: File | null; images?: File[]; replyToId?: number },
  quote: Record<string, unknown> | null,
) {
  if (input.replyToId) return oldeQuotePath(input.replyToId)
  const fromQuote = quote ? oldeKind(quote) : null
  const kind = fromQuote || oldeKindFromPaste(input.text, submissionFiles(input).length > 0)
  return oldeConfirmationFolderHref(window.location.pathname, kind)
}

/**
 * If a stopped submit's quote made it into the record anyway (the server
 * keeps going after the client aborts), hunt it down by token and remove
 * it — Stop leaves no evidence. Polls for up to ~80s to outlast the
 * server's own intake budget.
 */
export async function chaseDeleteStoppedPost(token: string): Promise<void> {
  if (chasingTokens.has(token)) return
  chasingTokens.add(token)
  try {
    const deadline = Date.now() + 80_000
    while (Date.now() < deadline) {
      const response = await fetch(
        `/api/quotes/status?token=${encodeURIComponent(token)}`,
        { cache: 'no-store' },
      ).catch(() => null)
      if (response?.status === 401) return
      const data = await response?.json().catch(() => null)
      const id = data?.quote?.id
      if (typeof id === 'number') {
        const removed = await fetch(`/api/quotes/${id}`, { method: 'DELETE' })
          .catch(() => null)
        if (removed?.ok || removed?.status === 404) return
      }
      await new Promise(resolve => setTimeout(resolve, 3_000))
    }
  } finally {
    chasingTokens.delete(token)
  }
}

export async function submitOldeQuote(
  input: OldeSubmission,
  presetArtifactId?: string,
): Promise<OldeSubmitOutcome> {
  const artifactId = oldeActivityToken(presetArtifactId)
    ? presetArtifactId!
    : newOldeArtifactId()
  const token = oldeActivityToken(artifactId)!
  const title = submissionTitle(input)
  const controller = new AbortController()
  let stopped = false

  const onStopped = (event: Event) => {
    const detail = (event as CustomEvent<{ artifactId?: string }>).detail
    if (detail?.artifactId !== artifactId) return
    stopped = true
    controller.abort()
  }
  window.addEventListener(GENERATION_STOPPED_EVENT, onStopped)
  activeTokens.add(token)

  const loginRequired = () => {
    clearGenerationActivity(artifactId)
    clearGenerationRetry()
    window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
    return 'login' as const
  }

  try {
    startGenerationActivity({
      artifactId,
      href: input.replyToId
        ? oldeQuotePath(input.replyToId)
        : oldeConfirmationFolderHref(
            window.location.pathname,
            oldeKindFromPaste(input.text, submissionFiles(input).length > 0),
          ),
      title,
      status: input.links
        ? 'Reading the links…'
        : submissionFiles(input).length
          ? 'Posting the picture…'
          : workingStatus(input),
    })

    // Phase 1 — pictures go up first (Cloudinary), so the curator's
    // vision pass has a URL to look at.
    const imageUrls: string[] = []
    for (const raw of submissionFiles(input)) {
      let file: File
      try {
        file = await prepareOldeUpload(raw)
      } catch (error) {
        finishGenerationActivity(artifactId, {
          error:
            error instanceof Error && error.message
              ? error.message
              : 'The picture would not take — try again.',
        })
        return 'failed'
      }
      const form = new FormData()
      form.append('file', file)
      const uploadRes = await fetch('/api/uploads', {
        method: 'POST',
        body: form,
        signal: controller.signal,
      })
      if (uploadRes.status === 401) return loginRequired()
      if (!uploadRes.ok) {
        const body = await uploadRes.json().catch(() => null)
        const fromServer = typeof body?.error === 'string' ? body.error : ''
        finishGenerationActivity(artifactId, {
          error:
            uploadRes.status === 413
              ? 'That picture is too large — try a smaller one.'
              : fromServer || 'The picture would not take — try again.',
        })
        return 'failed'
      }
      const uploaded = await uploadRes.json().catch(() => ({}))
      const imageUrl = typeof uploaded.url === 'string' ? uploaded.url : ''
      if (!imageUrl) {
        finishGenerationActivity(artifactId, {
          error: 'The picture would not take — try again.',
        })
        return 'failed'
      }
      imageUrls.push(imageUrl)
    }

    // Phase 2 — the post itself. Stash it first so the bar's "Try again"
    // can replay the exact payload (idempotent via clientToken).
    const payload: Record<string, unknown> = {
      text: input.text,
      clientToken: token,
      ...(imageUrls[0] ? { imageUrl: imageUrls[0] } : {}),
      ...(imageUrls.length > 1 ? { imageUrls } : {}),
      ...(input.links ? { links: true } : {}),
      ...(input.replyToId ? { replyToId: input.replyToId, plain: input.plain === true } : {}),
    }
    stashGenerationRetry({
      artifactId,
      endpoint: '/api/quotes',
      payload,
      title,
    })

    updateGenerationActivity(artifactId, { status: workingStatus(input) })

    const res = await fetch('/api/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
    if (res.status === 401) return loginRequired()
    const result = await res.json().catch(() => ({}))
    const serverError = typeof result.error === 'string' ? result.error : ''
    const quote =
      result.quote && typeof result.quote === 'object'
        ? (result.quote as Record<string, unknown>)
        : null
    // A 4xx is a refusal — the row was not filed. Hunting the token and
    // then celebrating painted the confirmation on a post that did nothing.
    const postedId = res.ok && typeof result.id === 'number'
      ? result.id
      : res.status >= 500
        ? await recoverPostedQuote(token)
        : null
    if (postedId != null) {
      clearGenerationRetry()
      const filedKind = quote ? oldeKind(quote) : oldeKindFromPaste(input.text, submissionFiles(input).length > 0)
      finishGenerationActivity(artifactId, {
        href: filedFolderHref(input, quote),
        title,
        status: doneStatus(input, filedKind),
        desk: input.plain ? undefined : (oldeDeskKind(filedKind, 'mosaic') ?? filedKind),
      })
      if (quote) announceOldeFeedInsert(quote)
      const picture = submissionFiles(input).length > 0
      markOldePosted(quote ? { id: postedId, picture, quote, live: true } : { id: postedId, picture })
      return 'posted'
    }
    finishGenerationActivity(artifactId, {
      error: oldeSubmitErrorStatus(serverError),
      ...(serverError ? { errorCode: serverError } : {}),
    })
    return 'failed'
  } catch (error) {
    if (stopped || (error instanceof DOMException && error.name === 'AbortError')) {
      // The bar already cleared the activity; erase whatever the server
      // managed to file before the abort reached it.
      clearGenerationRetry()
      void chaseDeleteStoppedPost(token)
      return 'stopped'
    }
    // A dropped response (proxy timeout, tab blip) can land after the
    // server already filed the quote — recover before calling it jammed.
    const postedId = await recoverPostedQuote(token)
    if (postedId != null) {
      clearGenerationRetry()
      const recoveredKind = oldeKindFromPaste(input.text, submissionFiles(input).length > 0)
      finishGenerationActivity(artifactId, {
        href: filedFolderHref(input, null),
        title,
        status: doneStatus(input, recoveredKind),
        desk: input.plain ? undefined : (oldeDeskKind(recoveredKind, 'mosaic') ?? recoveredKind),
      })
      markOldePosted()
      return 'posted'
    }
    finishGenerationActivity(artifactId, {
      error: 'The press jammed — try again.',
    })
    return 'failed'
  } finally {
    window.removeEventListener(GENERATION_STOPPED_EVENT, onStopped)
    activeTokens.delete(token)
  }
}

export type OldeEmend = {
  quoteId: number
  text: string
  comment: string
  authorName: string
  workTitle: string
  workKind: string
  workYear: string
  citation: string
  /** Category override ('' = auto: picture → Images, links sniff, else Words). */
  kind: string
  imageUrl?: string
  /** Posted pictures: lead plus companions. Always sent from Emend so extras survive a text-only save. */
  imageUrls?: string[]
  workImageUrl?: string
  /** Pieratt: move the post onto another house account. */
  postAs?: string
}

function emendErrorMessage(code: string): string {
  switch (code) {
    case 'bad_image':
      return 'Pictures must be uploaded here — pasted image links cannot be saved as the cover.'
    case 'empty_quote':
      return 'The passage cannot be empty.'
    case 'forbidden':
      return 'You can only edit your own posts.'
    case 'not_found':
      return 'That post is no longer in the record.'
    default:
      return 'The correction did not take — try again.'
  }
}

/**
 * An emendation rides the same utility bar as a fresh post: the bar narrates
 * while GPT sorts the edit into its parts (new links unfurl, prose splits
 * into passage vs. remark) server-side. Runs at module level so navigation
 * can't kill the narration; STOP aborts the request.
 */
export async function submitOldeEmend(input: OldeEmend): Promise<'saved' | 'stopped' | 'failed' | 'login'> {
  const artifactId = newOldeArtifactId()
  const title = input.text.trim()
    ? (input.text.length <= 64 ? input.text : `${input.text.slice(0, 63)}…`)
    : 'Emendation'
  const controller = new AbortController()
  let stopped = false

  const onStopped = (event: Event) => {
    const detail = (event as CustomEvent<{ artifactId?: string }>).detail
    if (detail?.artifactId !== artifactId) return
    stopped = true
    controller.abort()
  }
  window.addEventListener(GENERATION_STOPPED_EVENT, onStopped)

  try {
    startGenerationActivity({
      artifactId,
      href: oldeQuotePath(input.quoteId),
      title,
      status: 'GPT is sorting the edit — links, passage, remarks…',
    })

    const res = await fetch(`/api/quotes/${input.quoteId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: controller.signal,
    })
    if (res.status === 401) {
      clearGenerationActivity(artifactId)
      window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
      return 'login'
    }
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      const code = typeof body?.error === 'string' ? body.error : ''
      finishGenerationActivity(artifactId, {
        error: emendErrorMessage(code),
      })
      return 'failed'
    }

    finishGenerationActivity(artifactId, {
      href: oldeQuotePath(input.quoteId),
      title,
      status: 'edit complete',
    })
    markOldePosted()
    return 'saved'
  } catch (error) {
    if (stopped || (error instanceof DOMException && error.name === 'AbortError')) {
      return 'stopped'
    }
    finishGenerationActivity(artifactId, {
      error: 'The correction did not take — try again.',
    })
    return 'failed'
  } finally {
    window.removeEventListener(GENERATION_STOPPED_EVENT, onStopped)
  }
}

/**
 * After a reload, a persisted "working" olde activity has no live fetch
 * behind it — but the server kept filing the post. Poll the token until the
 * quote lands (finish the bar), or give up past the server's time budget.
 * Returns a cleanup function.
 */
export function reattachOldeSubmission(onPosted: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  const working = readGenerationActivities().filter(row => {
    const token = oldeActivityToken(row.artifactId)
    return row.state === 'working' && Boolean(token) && !activeTokens.has(token!)
  })
  if (!working.length) return () => undefined

  const timers = working.map(activity => {
    const token = oldeActivityToken(activity.artifactId)!
    const artifactId = activity.artifactId
    const startedAt = activity.startedAt
    const timer = window.setInterval(() => {
      const current = readGenerationActivities().find(row => row.artifactId === artifactId)
      if (!current || current.state !== 'working') {
        window.clearInterval(timer)
        return
      }
      void fetch(
        `/api/quotes/status?token=${encodeURIComponent(token)}`,
        { cache: 'no-store' },
      )
        .then(response => (response.ok ? response.json() : null))
        .then(data => {
          if (typeof data?.quote?.id === 'number') {
            window.clearInterval(timer)
            clearGenerationRetry()
            finishGenerationActivity(artifactId, {
              href: activity.href.startsWith('/quote/')
                ? oldeConfirmationFolderHref(window.location.pathname, oldeKindFromPaste(activity.title, false))
                : activity.href,
              status: oldePostedFolderStatus(oldeKindFromPaste(activity.title, false)),
            })
            onPosted()
            return
          }
          if (Date.now() - startedAt > 150_000) {
            window.clearInterval(timer)
            finishGenerationActivity(artifactId, {
              error: 'The press may have jammed — check the record, then try again.',
            })
          }
        })
        .catch(() => undefined)
    }, 2_500)
    return timer
  })

  return () => {
    for (const timer of timers) window.clearInterval(timer)
  }
}
