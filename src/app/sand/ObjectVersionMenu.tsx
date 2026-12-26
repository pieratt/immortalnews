'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { CURATED_MODELS } from '@/lib/ai/curatedModels'
import { clearGenerationTestPending } from '@/lib/generationTestPending'
import { clearGenerationActivity } from '@/lib/generationActivity'

export type ObjectVersionItem = {
  id: string
  revisionNumber: number
  createdAt: string
  model?: string | null
  provider?: string | null
}

function modelLabel(model?: string | null, provider?: string | null) {
  if (!model) return null
  const curated = CURATED_MODELS.find(item => item.id === model)
  if (curated) return curated.name
  if (provider === 'openai') return 'GPT'
  if (provider === 'anthropic') return 'Claude'
  return model
}

function shortWhen(iso: string) {
  const then = new Date(iso).getTime()
  if (!Number.isFinite(then)) return ''
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000))
  if (seconds < 60) return 'just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  if (seconds < 86400 * 14) return `${Math.floor(seconds / 86400)}d ago`
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/**
 * Object chrome version browser — draft/current vs published, same pattern as
 * Studio. Preview switches current; Publish promotes it live.
 */
export default function ObjectVersionMenu({
  artifactId,
  revisions,
  currentRevisionId,
  publishedRevisionId,
  disabled = false,
}: {
  artifactId: string
  revisions: ObjectVersionItem[]
  currentRevisionId: string
  publishedRevisionId: string
  disabled?: boolean
}) {
  const router = useRouter()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [popoverPosition, setPopoverPosition] = useState<CSSProperties>()
  const [workingId, setWorkingId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const sorted = [...revisions].sort((a, b) => b.revisionNumber - a.revisionNumber)
  const current = sorted.find(item => item.id === currentRevisionId) || sorted[0]
  const hasDraft = currentRevisionId !== publishedRevisionId

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node
      if (
        !rootRef.current?.contains(target)
        && !popoverRef.current?.contains(target)
      ) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    function placePopover() {
      const trigger = triggerRef.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const gutter = 12
      const width = Math.min(280, window.innerWidth - gutter * 2)
      setPopoverPosition({
        top: Math.min(rect.bottom + 8, window.innerHeight - gutter),
        left: Math.max(gutter, Math.min(rect.right - width, window.innerWidth - width - gutter)),
        width,
      })
    }
    placePopover()
    window.addEventListener('resize', placePopover)
    window.addEventListener('scroll', placePopover, true)
    return () => {
      window.removeEventListener('resize', placePopover)
      window.removeEventListener('scroll', placePopover, true)
    }
  }, [open])

  async function previewVersion(revisionId: string) {
    if (workingId || revisionId === currentRevisionId) {
      setOpen(false)
      return
    }
    setWorkingId(revisionId)
    setError('')
    try {
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentRevisionId: revisionId }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not preview this version')
      clearGenerationTestPending()
      setOpen(false)
      router.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not preview this version')
    } finally {
      setWorkingId(null)
    }
  }

  async function publishCurrent() {
    if (workingId || !hasDraft) return
    setWorkingId(currentRevisionId)
    setError('')
    try {
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ publish: true }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not publish this version')

      // Restore the prompt snapshot that produced this revision when present.
      const detail = await fetch(
        `/api/artifacts/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(currentRevisionId)}`,
        { cache: 'no-store' },
      ).catch(() => null)
      if (detail?.ok) {
        const body = await detail.json().catch(() => ({}))
        const prompt = typeof body.revision?.promptSnapshot === 'string'
          ? body.revision.promptSnapshot.trim()
          : ''
        if (prompt) {
          await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/prompt`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt }),
          }).catch(() => undefined)
          window.dispatchEvent(new CustomEvent('sand:load-prompt-draft', {
            detail: { artifactId, prompt },
          }))
        }
      }

      clearGenerationTestPending()
      clearGenerationActivity()
      setOpen(false)
      router.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not publish this version')
    } finally {
      setWorkingId(null)
    }
  }

  if (!sorted.length || !current) return null

  return (
    <div className="object-version-menu" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`object-workspace-chrome-action object-version-trigger${open ? ' active' : ''}${hasDraft ? ' is-draft' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled || Boolean(workingId)}
        title={hasDraft
          ? `Version ${current.revisionNumber} (draft) — browse versions`
          : `Version ${current.revisionNumber} — browse versions`}
        onClick={() => setOpen(value => !value)}
      >
        {workingId ? '…' : `v${current.revisionNumber}${hasDraft ? '·' : ''}`}
      </button>
      {open && popoverPosition && createPortal(
        <div
          ref={popoverRef}
          className="object-version-popover"
          role="menu"
          aria-label="Object versions"
          style={popoverPosition}
        >
          <header className="object-version-popover-head">
            <strong>Versions</strong>
            {hasDraft ? <span className="object-version-pill is-draft">Draft</span> : (
              <span className="object-version-pill is-live">Live</span>
            )}
          </header>
          <ul className="object-version-list">
            {sorted.map(item => {
              const isCurrent = item.id === currentRevisionId
              const isLive = item.id === publishedRevisionId
              const label = modelLabel(item.model, item.provider)
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    role="menuitem"
                    className={`object-version-row${isCurrent ? ' is-current' : ''}`}
                    disabled={Boolean(workingId)}
                    onClick={() => void previewVersion(item.id)}
                  >
                    <span className="object-version-row-main">
                      <b>v{item.revisionNumber}</b>
                      <em>{shortWhen(item.createdAt)}</em>
                    </span>
                    <span className="object-version-row-meta">
                      {label && <span>{label}</span>}
                      {isLive && <span className="object-version-pill is-live">Live</span>}
                      {isCurrent && !isLive && <span className="object-version-pill is-draft">Viewing</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          {hasDraft && (
            <footer className="object-version-popover-foot">
              <button
                type="button"
                className="object-version-publish"
                disabled={Boolean(workingId)}
                onClick={() => void publishCurrent()}
              >
                {workingId === currentRevisionId ? 'Publishing…' : 'Publish this version'}
              </button>
            </footer>
          )}
          {error && <p className="object-version-error">{error}</p>}
        </div>,
        document.body,
      )}
    </div>
  )
}
