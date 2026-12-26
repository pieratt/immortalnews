'use client'

import { useState } from 'react'
import {
  finishGenerationActivity,
  readGenerationActivity,
  startGenerationActivity,
} from '@/lib/generationActivity'
import { clearGenerationRetry } from '@/lib/generationRetry'
import CopyErrorButton from './CopyErrorButton'

const RETRY_PHRASE = /Retry this request\.?/i

/**
 * Generation-error chat copy — Retry plus the same Copy error report as the
 * utility bar, even when the model timed out without a "Retry this request" line.
 */
export default function BuildErrorMessage({
  content,
  artifactId,
  href,
  title,
}: {
  content: string
  artifactId: string
  href?: string
  title?: string
}) {
  const [working, setWorking] = useState(false)
  const match = RETRY_PHRASE.exec(content)
  const before = match ? content.slice(0, match.index).trimEnd() : content
  const after = match ? content.slice(match.index + match[0].length) : ''
  const activity = readGenerationActivity()
  const report = {
    kind: 'chat-or-build',
    status: before || content,
    artifactId,
    href: href || activity?.href,
    title: title || activity?.title,
    attemptId: activity?.artifactId === artifactId ? activity.attemptId : undefined,
    errorCode: activity?.artifactId === artifactId ? activity.errorCode : undefined,
  }

  async function retry() {
    if (working) return
    setWorking(true)
    try {
      const live = readGenerationActivity()
      let attemptId = live?.artifactId === artifactId ? live.attemptId : undefined
      if (!attemptId) {
        const latest = await fetch(
          `/api/artifacts/attempts?artifactId=${encodeURIComponent(artifactId)}`,
          { cache: 'no-store' },
        )
        const data = await latest.json().catch(() => ({}))
        if (data.attempt?.status === 'failed') attemptId = data.attempt.id
      }
      if (!attemptId) {
        window.dispatchEvent(new CustomEvent('sand:retry-generation', {
          detail: { artifactId },
        }))
        return
      }

      startGenerationActivity({
        artifactId,
        href: href || live?.href || window.location.href,
        title: title || live?.title || 'Object',
        status: 'Restarting…',
      })
      const recovery = await fetch(
        `/api/artifacts/${encodeURIComponent(artifactId)}/attempts/${encodeURIComponent(attemptId)}`,
        { method: 'POST' },
      )
      const instruction = await recovery.json().catch(() => ({}))
      if (!recovery.ok) throw new Error(instruction.error || 'Could not prepare the retry')
      const response = await fetch(instruction.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(instruction.payload),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        finishGenerationActivity(artifactId, {
          error: result.error || 'Retry failed',
          errorCode: result.code,
          attemptId: result.attemptId || attemptId,
        })
        throw new Error(result.error || 'Retry failed')
      }
      clearGenerationRetry()
      finishGenerationActivity(artifactId, {
        title: result.title || title || live?.title || 'Object',
      })
      window.location.reload()
    } catch (reason) {
      finishGenerationActivity(artifactId, {
        error: reason instanceof Error ? reason.message : 'Retry failed',
      })
    } finally {
      setWorking(false)
    }
  }

  return (
    <p className="sand-build-error-copy">
      {before}
      {match ? (
        <>
          {' '}
          <button
            type="button"
            className="sand-build-error-retry"
            disabled={working}
            onClick={() => void retry()}
          >
            {working ? 'Retrying…' : 'Retry this request'}
          </button>
          {after}
        </>
      ) : null}
      <span className="sand-build-error-actions">
        {!match && (
          <button
            type="button"
            className="sand-build-error-retry"
            disabled={working}
            onClick={() => void retry()}
          >
            {working ? 'Retrying…' : 'Retry'}
          </button>
        )}
        <CopyErrorButton report={report} className="sand-build-error-copy-btn" />
      </span>
    </p>
  )
}
