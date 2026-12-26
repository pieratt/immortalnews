'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  announceGenerationStopped,
  clearGenerationActivity,
  GENERATION_ACTIVITY_EVENT,
  type GenerationActivity,
  isOldeExpandActivity,
  readGenerationActivities,
  setGenerationActivity,
  startGenerationActivity,
  updateGenerationActivity,
  finishGenerationActivity,
} from '@/lib/generationActivity'
import { clearGenerationRetry, readGenerationRetry } from '@/lib/generationRetry'
import {
  clearGenerationTestPending,
  readGenerationTestPending,
} from '@/lib/generationTestPending'
import { copyWvrldErrorReport } from '@/lib/wvrldErrorReport'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'
import { OLDE_SETTINGS_ACTIVITY } from '@/app/wvrld/oldeSettingsActivity'
import { oldeActivityToken } from '@/app/wvrld/oldeSubmission'
import { announceOldePendingConfirm, clearOldePending } from '@/app/wvrld/oldePendingPost'
import OldeTabFolder from '@/app/wvrld/OldeTabFolder'
import { MOSAIC_APP_FACE } from '@/app/wvrld/OldeFeedTabs'
import { OLDE_CHANNELS } from '@/lib/oldeTechShared'
import { isOldeKind, oldeFaviconSrc, OLDE_CHAT_UNSHAREABLE_CODE, type OldeKind } from '@/lib/oldeLinks'

type Attempt = {
  id: string
  artifactId: string
  status: string
  createdAt: string
  stage?: string | null
  provider?: string | null
  model?: string | null
  safeErrorCode?: string | null
  artifact?: {
    title: string
    slug: string
    userProfile: { slug: string | null; username: string }
  }
}

function attemptHref(attempt: Attempt) {
  const profile = attempt.artifact?.userProfile
  if (!profile || !attempt.artifact) return ''
  return `${WWWISH_PREFIX}/${profile.slug || profile.username}/${attempt.artifact.slug}?object=1`
}

function elapsedLabel(startedAt: number) {
  const seconds = Math.max(0, Math.round((Date.now() - startedAt) / 1000))
  if (seconds < 60) return `${seconds}s`
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

function activityPath(href: string) {
  try {
    return (href.startsWith('http') ? new URL(href).pathname : href.split('?')[0]) || '/'
  } catch {
    return href.split('?')[0] || '/'
  }
}

function isOldePostChip(activity: GenerationActivity) {
  return Boolean(oldeActivityToken(activity.artifactId))
    && (activity.state === 'ready' || Boolean(activity.desk) || !activity.href.includes('/quote/'))
}

function FolderBadge({ kind }: { kind: 'posted' | 'error' }) {
  return (
    <span className={`generation-construction-folder-badge is-${kind}`} aria-hidden="true">
      {kind === 'posted' ? (
        <svg viewBox="0 0 12 12" width="8" height="8">
          <path d="M2.4 6.2 4.7 8.5 9.6 3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 12 12" width="8" height="8">
          <path d="M3 3l6 6M9 3 3 9" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      )}
    </span>
  )
}

function UtilityFolder({ desk, state }: { desk?: string; state: GenerationActivity['state'] }) {
  const kind: OldeKind | null = isOldeKind(desk) ? desk : null
  const channel = kind ? OLDE_CHANNELS.find(item => item.kind === kind) : null
  const face = kind ? MOSAIC_APP_FACE[kind] : null
  const emoji = kind === 'websites' ? '🌐' : kind === 'xusers' ? '@' : kind === 'gif' ? 'GIF' : kind === 'radio' ? 'VV' : undefined
  const icon = kind && kind !== 'websites' && kind !== 'xusers' && kind !== 'gif' && kind !== 'images' && kind !== 'radio'
    ? (face?.icon ?? channel?.icon)
    : undefined
  const badge = state === 'complete' ? 'posted' : state === 'failed' ? 'error' : null
  return (
    <span className={`generation-construction-folder${kind ? ` is-${kind}` : ' is-ghost'}`}>
      {kind && channel ? (
        <OldeTabFolder
          id={`utility-${kind}`}
          brand={channel.folder ?? channel.brand}
          wash={face?.wash ?? channel.folder ?? channel.brand}
          icon={icon}
          emoji={emoji}
          tilt={false}
          shape="lozenge"
        />
      ) : (
        <span className="generation-construction-folder-ghost" />
      )}
      {badge ? <FolderBadge kind={badge} /> : null}
    </span>
  )
}

function needsApiKey(activity: GenerationActivity) {
  if (activity.errorCode === 'credential_required' || activity.errorCode === 'credential_invalid') {
    return true
  }
  return /api key/i.test(activity.status) && /settings/i.test(activity.status)
}

export default function GenerationConstructionBar() {
  const [list, setList] = useState<GenerationActivity[]>([])

  useEffect(() => {
    const apply = () => setList(readGenerationActivities())
    apply()
    window.addEventListener(GENERATION_ACTIVITY_EVENT, apply)
    window.addEventListener('storage', apply)
    return () => {
      window.removeEventListener(GENERATION_ACTIVITY_EVENT, apply)
      window.removeEventListener('storage', apply)
    }
  }, [])

  useEffect(() => {
    document.documentElement.style.setProperty('--construction-bar-h', '0px')
  }, [])

  if (!list.length) return null

  return (
    <div className="generation-construction-stack">
      {list.map(activity => (
        <GenerationBarChip key={activity.artifactId} activity={activity} />
      ))}
    </div>
  )
}

function GenerationBarChip({ activity }: { activity: GenerationActivity }) {
  const router = useRouter()
  const [, setClock] = useState(0)
  const [copied, setCopied] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [savingTest, setSavingTest] = useState(false)
  const [discardingTest, setDiscardingTest] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [settled, setSettled] = useState(false)
  const [statusMarquee, setStatusMarquee] = useState(false)
  const statusMeasureRef = useRef<HTMLSpanElement>(null)
  const statusViewportRef = useRef<HTMLSpanElement>(null)
  const heldRef = useRef<GenerationActivity | null>(activity)
  heldRef.current = activity

  // A once-per-second tick keeps the elapsed counter honest while working.
  useEffect(() => {
    if (activity.state !== 'working') return
    const timer = window.setInterval(() => setClock(now => now + 1), 1000)
    return () => window.clearInterval(timer)
  }, [activity])

  // A finished post opens its folder. Already being there refreshes the grid.
  useEffect(() => {
    if (activity.state !== 'complete' || !activity.desk) return
    if (!oldeActivityToken(activity.artifactId)) return
    const flag = `olde-routed-${activity.artifactId}`
    if (sessionStorage.getItem(flag)) return
    sessionStorage.setItem(flag, '1')
    const target = activityPath(activity.href)
    const here = window.location.pathname
    if (target && target !== here) {
      router.push(target)
      return
    }
    router.refresh()
  }, [activity.state, activity.desk, activity.href, activity.artifactId, router])

  // Confirmations sit long enough to read, then leave on their own.
  useEffect(() => {
    if (activity.state !== 'complete') {
      setSettled(false)
      setLeaving(false)
      return
    }
    const doneAt = activity.completedAt ?? activity.startedAt
    const wait = Math.max(0, 8_000 - (Date.now() - doneAt))
    const timer = window.setTimeout(() => setLeaving(true), wait)
    return () => window.clearTimeout(timer)
  }, [activity.state, activity.completedAt, activity.startedAt, activity.artifactId])

  // Settings saved / More finished: sit a moment, then slide away.
  useEffect(() => {
    if (activity.state !== 'complete') return
    if (activity.artifactId !== OLDE_SETTINGS_ACTIVITY && !isOldeExpandActivity(activity.artifactId)) {
      return
    }
    const timer = window.setTimeout(() => {
      clearGenerationActivity(activity.artifactId)
    }, 3200)
    return () => window.clearTimeout(timer)
  }, [activity])

  // Marquee long status copy so the fixed chip never clips mid-sentence.
  useEffect(() => {
    // Working always ticks — the status line is a marquee, not a label.
    if (activity.errorCode === OLDE_CHAT_UNSHAREABLE_CODE) {
      setStatusMarquee(false)
      return
    }
    if (activity.state === 'working') {
      setStatusMarquee(true)
      return
    }
    const measure = () => {
      const text = statusMeasureRef.current
      const viewport = statusViewportRef.current
      if (!text || !viewport) {
        setStatusMarquee(false)
        return
      }
      setStatusMarquee(text.scrollWidth > viewport.clientWidth + 2)
    }
    // After paint so measure refs exist with the latest status string.
    const raf = window.requestAnimationFrame(measure)
    window.addEventListener('resize', measure)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('resize', measure)
    }
  }, [activity, activity.status, justSaved])

  const applyAttempt = useCallback((attempt: Attempt) => {
    if (!activity || attempt.artifactId !== activity.artifactId) return
    if (new Date(attempt.createdAt).getTime() < activity.startedAt - 2000) return
    // FAL image jobs have no generate attempt — don't overlay gpt-* from a prior build.
    if (activity.provider === 'fal' && !activity.attemptId) return
    const href = attemptHref(attempt) || activity.href
    const title = attempt.artifact?.title || activity.title
    if (attempt.status === 'succeeded') {
      setGenerationActivity({
        ...activity,
        attemptId: attempt.id,
        href,
        title,
        status: title,
        state: 'complete',
        errorCode: undefined,
      })
      router.refresh()
    } else if (attempt.status === 'failed') {
      if (attempt.safeErrorCode === 'cancelled') {
        // Maker stop erases the attempt's chat/object rows — dismiss the bar.
        clearGenerationActivity(activity.artifactId)
        router.refresh()
        return
      }
      setGenerationActivity({
        ...activity,
        attemptId: attempt.id,
        href,
        title,
        status: attempt.safeErrorCode
          ? `Build failed · ${attempt.safeErrorCode.replaceAll('_', ' ')}`
          : 'Build failed',
        state: 'failed',
        errorCode: attempt.safeErrorCode || undefined,
      })
      router.refresh()
    } else {
      // The server records what it is actually doing (verifying links,
      // waiting on the model, validating) plus which model is writing.
      const stage = attempt.stage || (attempt.status === 'queued' ? 'Queued…' : 'Generating…')
      const status = attempt.model ? `${stage} · ${attempt.model}` : stage
      if (
        activity.attemptId === attempt.id
        && activity.href === href
        && activity.title === title
        && activity.status === status
      ) return
      updateGenerationActivity(activity.artifactId, {
        attemptId: attempt.id,
        href,
        title,
        status,
      })
    }
  }, [activity, router])

  useEffect(() => {
    if (!activity || activity.state !== 'working') return
    // Quote posts are not sand builds. Polling attempts for their id
    // can only overwrite a refusal with a leftover success.
    if (oldeActivityToken(activity.artifactId)) return
    const { artifactId, attemptId } = activity
    let cancelled = false

    async function poll() {
      const endpoint = attemptId
        ? `/api/artifacts/${encodeURIComponent(artifactId)}/attempts/${encodeURIComponent(attemptId)}`
        : `/api/artifacts/attempts?artifactId=${encodeURIComponent(artifactId)}`
      const response = await fetch(endpoint, { cache: 'no-store' }).catch(() => null)
      if (!response?.ok || cancelled) return
      const data = await response.json().catch(() => ({}))
      if (data.attempt && !cancelled) applyAttempt(data.attempt)
    }

    void poll()
    const timer = window.setInterval(() => void poll(), 2000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [activity, applyAttempt])

  const shown = activity
  const settingsChip = shown.artifactId === OLDE_SETTINGS_ACTIVITY
  const expandChip = isOldeExpandActivity(shown.artifactId)
  const showApiSettings = shown.state === 'failed' && needsApiKey(shown)
  const pendingTest = shown.state === 'testing'
    ? readGenerationTestPending(shown.artifactId)
    : null

  function openApiSettings() {
    window.dispatchEvent(new CustomEvent('sand:open-settings'))
  }

  function copyErrorReport() {
    if (!activity) return
    copyWvrldErrorReport({
      kind: 'utility-bar',
      status: activity.status,
      errorCode: activity.errorCode,
      title: activity.title,
      artifactId: activity.artifactId,
      attemptId: activity.attemptId,
      href: activity.href,
      provider: activity.provider,
      model: activity.model,
    }).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    }).catch(() => undefined)
  }

  async function tryAgain() {
    if (!activity || activity.state !== 'failed' || retrying) return
    setRetrying(true)
    try {
      // Prefer the stashed client payload (keeps designAuthority / publish flags
      // from Prompt Test). Attempt-id recovery used to drop those and resend
      // the already-wrapped server prompt — models then returned prose.
      const stashed = readGenerationRetry(activity.artifactId)
      if (stashed) {
        startGenerationActivity({
          artifactId: activity.artifactId,
          href: activity.href,
          title: stashed.title || activity.title,
          status: 'Restarting build…',
        })
        const payload = {
          ...stashed.payload,
          idempotencyKey: crypto.randomUUID(),
        }
        const response = await fetch(stashed.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const result = await response.json().catch(() => ({}))
        if (!response.ok) {
          finishGenerationActivity(activity.artifactId, {
            error: result.error || 'Retry failed',
            errorCode: result.code,
            attemptId: result.attemptId,
          })
          throw new Error(result.error || 'Retry failed')
        }
        clearGenerationRetry()
        finishGenerationActivity(activity.artifactId, {
          title: result.title || stashed.title || activity.title,
        })
        router.refresh()
        return
      }

      if (activity.attemptId) {
        startGenerationActivity({
          artifactId: activity.artifactId,
          href: activity.href,
          title: activity.title,
          status: 'Restarting build…',
        })
        const recovery = await fetch(
          `/api/artifacts/${encodeURIComponent(activity.artifactId)}/attempts/${encodeURIComponent(activity.attemptId)}`,
          { method: 'POST' },
        )
        const instruction = await recovery.json().catch(() => ({}))
        if (!recovery.ok) throw new Error(instruction.error || 'Could not prepare the retry')
        // No keepalive — generate payloads often exceed the ~64KB keepalive cap.
        const response = await fetch(instruction.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(instruction.payload),
        })
        const result = await response.json().catch(() => ({}))
        if (!response.ok) {
          finishGenerationActivity(activity.artifactId, {
            error: result.error || 'Retry failed',
            errorCode: result.code,
            attemptId: result.attemptId || activity.attemptId,
          })
          throw new Error(result.error || 'Retry failed')
        }
        clearGenerationRetry()
        finishGenerationActivity(activity.artifactId, {
          title: result.title || activity.title,
        })
        router.refresh()
        return
      }

      // Last resort — ask an open composer / prompt editor to resubmit.
      window.dispatchEvent(new CustomEvent('sand:retry-generation', {
        detail: { artifactId: activity.artifactId },
      }))
    } catch (error) {
      updateGenerationActivity(activity.artifactId, {
        status: error instanceof Error ? error.message : 'Retry failed',
      })
    } finally {
      setRetrying(false)
    }
  }

  async function stopBuild() {
    if (!activity || activity.state !== 'working' || stopping) return
    setStopping(true)
    updateGenerationActivity(activity.artifactId, { status: 'Stopping…' })
    try {
      // Prefer cancel-by-artifact: the long generate fetch often finishes
      // before the client ever learns attemptId.
      const byArtifact = await fetch(
        `/api/artifacts/attempts?artifactId=${encodeURIComponent(activity.artifactId)}`,
        { method: 'DELETE', cache: 'no-store' },
      )
      const byArtifactData = await byArtifact.json().catch(() => ({}))
      if (byArtifact.ok && byArtifactData.attempt?.safeErrorCode === 'cancelled') {
        announceGenerationStopped(activity.artifactId)
        clearGenerationActivity(activity.artifactId)
        router.refresh()
        return
      }

      let attemptId = activity.attemptId || byArtifactData.attempt?.id
      if (!attemptId) {
        const latest = await fetch(
          `/api/artifacts/attempts?artifactId=${encodeURIComponent(activity.artifactId)}`,
          { cache: 'no-store' },
        )
        const data = await latest.json().catch(() => ({}))
        if (['queued', 'running'].includes(data.attempt?.status)) {
          attemptId = data.attempt.id
        }
      }
      if (!attemptId) {
        // Still in client-side prep (unfurl) — no attempt row to cancel yet.
        // The stopped announcement tells the owning composer to abandon the
        // submit (and chase-cancel the attempt if one appears meanwhile).
        announceGenerationStopped(activity.artifactId)
        clearGenerationActivity(activity.artifactId)
        router.refresh()
        return
      }
      const response = await fetch(
        `/api/artifacts/${encodeURIComponent(activity.artifactId)}/attempts/${encodeURIComponent(attemptId)}`,
        { method: 'DELETE' },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok && response.status !== 404) {
        throw new Error(data.error || 'Could not stop this build')
      }
      announceGenerationStopped(activity.artifactId)
      clearGenerationActivity(activity.artifactId)
      router.refresh()
    } catch (error) {
      updateGenerationActivity(activity.artifactId, {
        status: error instanceof Error ? error.message : 'Could not stop this build',
      })
    } finally {
      setStopping(false)
    }
  }

  async function saveTest() {
    if (!activity || activity.state !== 'testing' || savingTest || justSaved) return
    const pending = readGenerationTestPending(activity.artifactId)
    if (!pending) {
      updateGenerationActivity(activity.artifactId, {
        status: 'Nothing to save — run Test again.',
      })
      return
    }
    setSavingTest(true)
    const isCard = pending.kind === 'card'
    try {
      if (isCard) {
        const response = await fetch(
          `/api/artifacts/${encodeURIComponent(activity.artifactId)}/card`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: pending.draftPrompt,
              source: pending.draftCardSource,
            }),
          },
        )
        const result = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(result.error || 'Could not save this cover')
        window.dispatchEvent(new CustomEvent('sand:card-committed', {
          detail: {
            artifactId: activity.artifactId,
            prompt: pending.draftPrompt,
            source: pending.draftCardSource,
          },
        }))
        clearGenerationTestPending()
        setJustSaved(true)
        setGenerationActivity({
          ...activity,
          status: 'SAVED',
          state: 'complete',
          errorCode: undefined,
        })
      } else {
        // Promote the Test draft (current) to the live published revision, then
        // persist the design prompt that produced it.
        const publish = await fetch(
          `/api/artifacts/${encodeURIComponent(activity.artifactId)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ publish: true }),
          },
        )
        const published = await publish.json().catch(() => ({}))
        if (!publish.ok) throw new Error(published.error || 'Could not publish this version')

        const response = await fetch(
          `/api/artifacts/${encodeURIComponent(activity.artifactId)}/prompt`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: pending.draftPrompt }),
          },
        )
        const result = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(result.error || 'Could not save this prompt')
        clearGenerationTestPending()
        setJustSaved(true)
        setGenerationActivity({
          ...activity,
          status: 'PUBLISHED',
          state: 'complete',
          errorCode: undefined,
        })
      }
      router.refresh()
      // Brief confirmation, then clear the chip.
      window.setTimeout(() => {
        clearGenerationActivity(activity.artifactId)
        setJustSaved(false)
        setSavingTest(false)
      }, 900)
    } catch (error) {
      setSavingTest(false)
      updateGenerationActivity(activity.artifactId, {
        status: error instanceof Error
          ? error.message
          : (isCard ? 'Could not save this cover' : 'Could not save this prompt'),
      })
    }
  }

  async function discardTest() {
    if (!activity || activity.state !== 'testing' || discardingTest) return
    const pending = readGenerationTestPending(activity.artifactId)
    setDiscardingTest(true)
    try {
      if (pending?.kind === 'card') {
        const previousPrompt = (pending.previousCardPrompt || '').trim()
        const previousSource = (pending.previousCardSource || '').trim()
        const revert = await fetch(
          `/api/artifacts/${encodeURIComponent(activity.artifactId)}/card`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: previousPrompt || null,
              ...(previousSource ? { source: previousSource } : {}),
            }),
          },
        )
        const reverted = await revert.json().catch(() => ({}))
        if (!revert.ok) throw new Error(reverted.error || 'Could not discard this cover')
        if (previousSource) {
          window.dispatchEvent(new CustomEvent('sand:card-face', {
            detail: {
              artifactId: activity.artifactId,
              source: previousSource,
              prompt: previousPrompt,
              preview: false,
            },
          }))
        }
        window.dispatchEvent(new CustomEvent('sand:card-committed', {
          detail: {
            artifactId: activity.artifactId,
            discarded: true,
            prompt: previousPrompt,
            source: previousSource || undefined,
          },
        }))
      } else if (pending?.previousRevisionId) {
        // Drop the draft current pointer back; published was never changed by Test.
        const response = await fetch(
          `/api/artifacts/${encodeURIComponent(activity.artifactId)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              currentRevisionId: pending.previousRevisionId,
            }),
          },
        )
        const result = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(result.error || 'Could not discard this test')
      }
      clearGenerationTestPending()
      clearGenerationActivity(activity.artifactId)
      router.refresh()
    } catch (error) {
      updateGenerationActivity(activity.artifactId, {
        status: error instanceof Error ? error.message : 'Could not discard this test',
      })
    } finally {
      setDiscardingTest(false)
    }
  }

  const chatNotice = shown.errorCode === OLDE_CHAT_UNSHAREABLE_CODE
  const oldeChip = isOldePostChip(activity)
  const opensOnClick = shown.state !== 'testing'
    && shown.state !== 'ready'
    && shown.state !== 'working'
    && !justSaved
    && !settingsChip
    && !expandChip
    && !chatNotice
    && Boolean(shown.href)
  const readyClick = shown.state === 'ready' && Boolean(oldeActivityToken(shown.artifactId))

  const pendingKind = shown.state === 'testing'
    ? readGenerationTestPending(shown.artifactId)?.kind
    : undefined
  const saveLabel = justSaved || (shown.state === 'complete' && /publish|saved/i.test(shown.status))
    ? (pendingKind === 'card' || /saved/i.test(shown.status) ? 'Saved' : 'Published')
    : savingTest
      ? (pendingKind === 'card' ? 'Saving…' : 'Publishing…')
      : (pendingKind === 'card' ? 'Save' : 'Publish')

  return (
    <div
      className={`generation-construction-bar is-${shown.state}${chatNotice ? ' is-chat-notice' : ''}${justSaved ? ' is-just-saved' : ''}${settled ? ' is-settled' : ''}${leaving ? ' is-leaving' : ''}${opensOnClick || readyClick ? ' is-clickable' : ''}`}
      aria-live="polite"
      role={opensOnClick ? 'link' : undefined}
      tabIndex={opensOnClick ? 0 : undefined}
      onClick={event => {
        if ((event.target as HTMLElement).closest('button, a')) return
        if (readyClick) {
          announceOldePendingConfirm()
          return
        }
        if (!opensOnClick) return
        clearGenerationActivity(activity.artifactId)
        const target = activityPath(shown.href)
        if (target === window.location.pathname) {
          router.refresh()
          return
        }
        router.push(shown.href)
      }}
      onKeyDown={event => {
        if (!opensOnClick) return
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        clearGenerationActivity(activity.artifactId)
        const target = activityPath(shown.href)
        if (target === window.location.pathname) {
          router.refresh()
          return
        }
        router.push(shown.href)
      }}
      onAnimationEnd={event => {
        if (!leaving || event.target !== event.currentTarget) return
        const id = heldRef.current?.artifactId
        heldRef.current = null
        setLeaving(false)
        if (id) {
          if (oldeActivityToken(id)) clearOldePending(id)
          clearGenerationActivity(id)
        }
      }}
    >
      {oldeChip ? (
        <UtilityFolder desk={activity.desk} state={activity.state} />
      ) : chatNotice ? (
        <span className="generation-construction-chat-mark" aria-hidden="true">
          <OldeTabFolder
            id="chat"
            brand="#11100e"
            icon={oldeFaviconSrc('https://chat.com', 64)}
            wash="#fff"
            tilt={false}
            outline
            shape="lozenge"
          />
        </span>
      ) : null}
      <span className="generation-construction-status">
        <span
          ref={statusViewportRef}
          className={`generation-construction-status-text${statusMarquee ? ' is-marquee' : ''}`}
        >
          {/* Hidden measure: natural width of the status line. */}
          <span
            ref={statusMeasureRef}
            aria-hidden="true"
            style={{
              position: 'absolute',
              visibility: 'hidden',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            {justSaved ? 'PUBLISHED' : shown.status}
            {showApiSettings ? ' Open Settings' : ''}
          </span>
          {statusMarquee ? (
            <span className="generation-construction-marquee-track">
              <span className="generation-construction-marquee-chunk">
                {justSaved ? 'PUBLISHED' : shown.status}
                {showApiSettings && (
                  <>
                    {' '}
                    <button
                      type="button"
                      className="generation-construction-inline-link"
                      onClick={openApiSettings}
                    >
                      Open Settings
                    </button>
                  </>
                )}
              </span>
              <span className="generation-construction-marquee-chunk" aria-hidden="true">
                {justSaved ? 'PUBLISHED' : shown.status}
                {showApiSettings ? ' Open Settings' : ''}
              </span>
            </span>
          ) : (
            <>
              {justSaved ? 'PUBLISHED' : shown.status}
              {showApiSettings && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="generation-construction-inline-link"
                    onClick={openApiSettings}
                  >
                    Open Settings
                  </button>
                </>
              )}
            </>
          )}
        </span>
      </span>
      <span className="generation-construction-actions">
        {shown.state === 'ready' && (
          <span className="generation-construction-context">↵ to post</span>
        )}
        {shown.state === 'working' && (
          <span className="generation-construction-context">
            {elapsedLabel(shown.startedAt)} · You can keep browsing
          </span>
        )}
        {shown.state === 'failed' && !chatNotice && (
          <button
            type="button"
            className="generation-construction-copy"
            onClick={copyErrorReport}
            title="Copy this error report to share it"
          >
            {copied ? 'Copied' : 'Copy error'}
          </button>
        )}
        {shown.state === 'failed' && !chatNotice && !settingsChip && !expandChip && (
          <button
            type="button"
            className="generation-construction-retry"
            disabled={retrying}
            onClick={() => void tryAgain()}
          >
            {retrying ? 'Trying…' : 'Try again'}
          </button>
        )}
        {(shown.state === 'testing' || justSaved) && (
          <>
            {!justSaved && (
              <a
                className="generation-construction-open"
                href={shown.href}
                title="Open the test preview"
              >
                Preview ↗
              </a>
            )}
            <button
              type="button"
              className={`generation-construction-save-test${savingTest || justSaved ? ' is-saving' : ''}${justSaved ? ' is-saved' : ''}`}
              disabled={savingTest || discardingTest || justSaved || (!pendingTest && !justSaved)}
              onClick={() => void saveTest()}
            >
              {saveLabel}
            </button>
            {!justSaved && (
              <button
                type="button"
                className="generation-construction-discard-test"
                disabled={savingTest || discardingTest}
                onClick={() => void discardTest()}
                title={pendingKind === 'card'
                  ? 'Discard the cover preview and restore the previous face'
                  : 'Discard the test revision and restore the previous object'}
              >
                {discardingTest ? 'Discarding…' : 'Discard'}
              </button>
            )}
          </>
        )}
        {shown.state !== 'testing' && shown.state !== 'complete' && !justSaved && !oldeChip && (
          <button
            type="button"
            className="generation-construction-dismiss"
            onClick={() => {
              if (oldeActivityToken(activity.artifactId)) clearOldePending(activity.artifactId)
              clearGenerationActivity(activity.artifactId)
            }}
            title="Hide this status bar"
          >
            Dismiss
          </button>
        )}
      </span>
      {shown.state === 'working' && !settingsChip && (
        <button
          type="button"
          className="generation-construction-stop"
          disabled={stopping}
          onClick={() => void stopBuild()}
        >
          {stopping ? 'Stopping…' : 'STOP'}
        </button>
      )}
    </div>
  )
}
