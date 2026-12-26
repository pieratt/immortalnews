'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import PromptImageUploadButton, { insertImageUrlsAtCursor } from './PromptImageUploadButton'
import {
  clearGenerationActivity,
  finishGenerationActivity,
  GENERATION_ACTIVITY_EVENT,
  startGenerationActivity,
  updateGenerationActivity,
  watchGenerationAttempt,
} from '@/lib/generationActivity'
import { stashGenerationRetry } from '@/lib/generationRetry'
import {
  clearGenerationTestPending,
  readGenerationTestPending,
  stashGenerationTestPending,
} from '@/lib/generationTestPending'
import {
  clearEditorDraft,
  readEditorDraft,
  stashEditorDraft,
} from '@/lib/editorDraftSession'
import {
  loadCompanionHtml,
  promoteObjectMasters,
} from '@/lib/promoteObjectMasters'
import { editSourcesMatch } from '@/lib/artifactEditProposal'
import { extractMakerIntent } from '@/lib/artifactMakerIntent'
import { resolveSandLinkPreviews } from '@/lib/sandUnfurl'

export default function ZinePromptEditor({
  artifactId,
  artifactType,
  artifactTitle,
  objectHref,
  initialPrompt,
  proposalDraft,
  originalPrompt: _ssrOriginalPrompt,
  canEdit,
  canPromoteMaster = false,
}: {
  artifactId: string
  /** Post type — used when an admin writes this prompt back to the master file. */
  artifactType?: string
  artifactTitle?: string
  /** Stable object URL for the construction-bar Preview link (not the current tab). */
  objectHref?: string
  initialPrompt: string
  /** Chat-authored proposal to load as an unsaved editor draft. */
  proposalDraft?: { id: string; source: string; summary?: string }
  /**
   * SSR snapshot of "master + this object's intent". Kept for callers, but
   * Revert must not use it — it goes stale the moment another object updates
   * the shared master. Live rebuilds always hit /api/artifacts/master-prompt.
   */
  originalPrompt: string
  canEdit: boolean
  /** Admin-only: write this object's prompt back to the type's master file. */
  canPromoteMaster?: boolean
  /** @deprecated Reprompt lives in object chrome; kept for call-site compat. */
  actingAsProfileId?: number
}) {
  const router = useRouter()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [prompt, setPrompt] = useState(initialPrompt)
  const [savedPrompt, setSavedPrompt] = useState(initialPrompt)
  const [working, setWorking] = useState<'save' | 'test' | 'master' | 'revert' | null>(null)
  const [status, setStatus] = useState('')
  const [errorReport, setErrorReport] = useState('')
  const [reportCopied, setReportCopied] = useState(false)
  const [testPending, setTestPending] = useState(false)
  const busy = working !== null
  void _ssrOriginalPrompt

  function insertUploadedImages(urls: string[]) {
    const el = textareaRef.current
    const start = el?.selectionStart ?? prompt.length
    const end = el?.selectionEnd ?? start
    const { next, cursor } = insertImageUrlsAtCursor(prompt, urls, start, end)
    setPrompt(next)
    setStatus(urls.length === 1 ? 'Image uploaded.' : `${urls.length} images uploaded.`)
    requestAnimationFrame(() => {
      const node = textareaRef.current
      if (!node) return
      node.focus()
      node.setSelectionRange(cursor, cursor)
    })
  }

  // Session draft / Test pending survive Prompt↔HTML tab switches and remounts.
  useEffect(() => {
    if (proposalDraft?.source.trim()) {
      setPrompt(proposalDraft.source)
      setSavedPrompt(initialPrompt)
      const identical = editSourcesMatch(proposalDraft.source, initialPrompt)
      if (identical) {
        clearEditorDraft('prompt', artifactId)
        setStatus(
          proposalDraft.summary
            ? `Loaded from chat, but it matches the live PROMPT.md — ${proposalDraft.summary}`
            : 'Loaded from chat, but it matches the live PROMPT.md (no detectable changes). Ask for a more specific revision.',
        )
      } else {
        stashEditorDraft('prompt', artifactId, proposalDraft.source)
        setStatus(
          proposalDraft.summary
            ? `Revision from chat — ${proposalDraft.summary} Test or Save when ready.`
            : 'Prompt revision loaded from chat — Test or Save when ready.',
        )
      }
      return
    }
    const pending = readGenerationTestPending(artifactId)
    const objectPending = pending?.kind === 'card' ? null : pending
    const draft = readEditorDraft('prompt', artifactId)
    if (objectPending?.draftPrompt) setPrompt(objectPending.draftPrompt)
    else if (draft) setPrompt(draft)
    setTestPending(Boolean(objectPending))
  }, [artifactId, initialPrompt, proposalDraft?.id, proposalDraft?.source, proposalDraft?.summary])

  // Keep typing in session memory so Chat/Edit or Prompt/HTML switches
  // (and RSC remounts) cannot wipe an unsaved draft.
  useEffect(() => {
    if (!canEdit) return
    if (prompt.trim() === savedPrompt.trim()) {
      clearEditorDraft('prompt', artifactId)
      return
    }
    stashEditorDraft('prompt', artifactId, prompt)
  }, [artifactId, canEdit, prompt, savedPrompt])

  // Version Publish can restore a prior revision's prompt snapshot into the editor.
  useEffect(() => {
    const onLoad = (event: Event) => {
      const detail = (event as CustomEvent<{ artifactId?: string; prompt?: string }>).detail
      if (!detail?.artifactId || detail.artifactId !== artifactId) return
      if (typeof detail.prompt !== 'string' || !detail.prompt.trim()) return
      const next = detail.prompt.trim()
      setPrompt(next)
      setSavedPrompt(next)
      stashEditorDraft('prompt', artifactId, next)
      setStatus('Prompt restored from published version.')
    }
    window.addEventListener('sand:load-prompt-draft', onLoad)
    return () => window.removeEventListener('sand:load-prompt-draft', onLoad)
  }, [artifactId])

  // Keep Save glow in sync with the utility-bar Test pending state.
  useEffect(() => {
    const sync = () => {
      const pending = readGenerationTestPending(artifactId)
      setTestPending(Boolean(pending && pending.kind !== 'card'))
    }
    sync()
    window.addEventListener(GENERATION_ACTIVITY_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(GENERATION_ACTIVITY_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [artifactId])

  // Utility-bar Try Again after a prompt Test / rebuild pause.
  useEffect(() => {
    const onRetry = (event: Event) => {
      const detail = (event as CustomEvent<{ artifactId?: string }>).detail
      if (detail?.artifactId && detail.artifactId !== artifactId) return
      if (busy || !canEdit) return
      void testPrompt()
    }
    window.addEventListener('sand:retry-generation', onRetry)
    return () => window.removeEventListener('sand:retry-generation', onRetry)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifactId, busy, canEdit, prompt])

  async function copyErrorReport() {
    await navigator.clipboard.writeText(errorReport).catch(() => undefined)
    setReportCopied(true)
    window.setTimeout(() => setReportCopied(false), 2000)
  }

  async function updateMasterFromPrompt() {
    const next = prompt.trim()
    if (!next || busy) return
    if (!canPromoteMaster) {
      setStatus('Update master requires a site admin session.')
      return
    }
    if (!artifactType) {
      setStatus('Missing object type — cannot update the shared master.')
      return
    }
    if (!window.confirm(
      `Update the shared ${artifactType} master (prompt design + HTML shell) for every object of this type? Maker intent on this object stays local.`,
    )) return
    setWorking('master')
    setStatus('Updating prompt + HTML masters…')
    try {
      const html = await loadCompanionHtml(
        artifactId,
        readEditorDraft('html', artifactId) || undefined,
      )
      const result = await promoteObjectMasters({
        type: artifactType,
        prompt: next,
        html: html || undefined,
      })
      if (!result.promptPromoted && !result.htmlPromoted) {
        throw new Error(result.errors[0] || 'Could not update the master')
      }
      // Snap the editor to the rebuilt master+intent X-ray so Revert matches
      // what you see (same design, standard wrapper, local intent).
      const rebuilt = typeof result.originalPrompt === 'string' ? result.originalPrompt.trim() : ''
      const kept = rebuilt || next
      setPrompt(kept)
      const save = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/prompt`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: kept }),
      })
      if (save.ok) {
        setSavedPrompt(kept)
        clearEditorDraft('prompt', artifactId)
      } else {
        stashEditorDraft('prompt', artifactId, kept)
      }
      const parts = [
        result.promptPromoted ? 'prompt' : null,
        result.htmlPromoted ? 'HTML shell' : null,
      ].filter(Boolean)
      const note = result.errors.length ? ` (${result.errors.join('; ')})` : ''
      setStatus(`Master updated — ${parts.join(' + ')} for ${artifactType}.${note}`)
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : 'Could not update the master prompt')
    } finally {
      setWorking(null)
    }
  }

  /** Pull the live master file and rebuild this X-ray around its maker intent. */
  async function revertToMaster() {
    const next = prompt.trim()
    if (!next || busy || !artifactType) return
    setWorking('revert')
    setStatus('Loading latest master…')
    try {
      const response = await fetch('/api/artifacts/master-prompt', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: next, type: artifactType, rebuildOnly: true }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not load the master prompt')
      const rebuilt = typeof result.originalPrompt === 'string' ? result.originalPrompt.trim() : ''
      if (!rebuilt) throw new Error('Master rebuild returned an empty prompt')
      setPrompt(rebuilt)
      stashEditorDraft('prompt', artifactId, rebuilt)
      setStatus(
        rebuilt === next
          ? 'Already on the latest shared master design.'
          : 'Latest shared master design loaded as a draft — Save or Test to keep it on this object.',
      )
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : 'Could not load the master prompt')
    } finally {
      setWorking(null)
    }
  }

  /** Persist the X-ray markdown; if a Test draft is pending, publish it too. */
  async function savePrompt() {
    const next = prompt.trim()
    if (!next || busy) return
    setWorking('save')
    setStatus('Saving prompt…')
    setErrorReport('')
    try {
      const pending = readGenerationTestPending(artifactId)
      if (pending && pending.kind !== 'card') {
        const publish = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ publish: true }),
        })
        const published = await publish.json().catch(() => ({}))
        if (!publish.ok) throw new Error(published.error || 'Could not publish this version')
      }
      const save = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/prompt`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: next }),
      })
      const saved = await save.json().catch(() => ({}))
      if (!save.ok) throw new Error(saved.error || 'Could not save this prompt')
      setSavedPrompt(next)
      clearEditorDraft('prompt', artifactId)
      clearGenerationTestPending()
      clearGenerationActivity()
      setTestPending(false)
      setStatus('Version published.')
      router.refresh()
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Could not update this prompt'
      setStatus(message)
      setErrorReport([
        `WVRLD build error report — ${new Date().toISOString()}`,
        `status: ${message}`,
        `artifact: ${artifactId}`,
        `page: ${window.location.href}`,
      ].join('\n'))
      router.refresh()
    } finally {
      setWorking(null)
    }
  }

  /**
   * Temporary regenerate from the draft prompt — does NOT persist the prompt.
   * After success the utility bar asks whether to Save.
   */
  async function testPrompt() {
    const next = prompt.trim()
    if (!next || busy) return
    setWorking('test')
    window.dispatchEvent(new CustomEvent('sand:object-rebuild', { detail: { working: true } }))
    // Pin Preview to this object before generate — finish must not use the
    // tab URL (maker may have browsed to another profile while waiting).
    const previewHref = objectHref
      || (typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : '/')
    startGenerationActivity({
      artifactId,
      href: previewHref,
      status: 'Testing draft…',
      title: artifactTitle || 'Object test',
    })
    setStatus('Testing draft (not saved)…')
    setErrorReport('')
    try {
      updateGenerationActivity(artifactId, { status: 'Unfurling links…' })
      // Unfurl only the maker-intent / collection section — never the design
      // scaffold (example URLs there must not enter the Player playlist).
      const linkSource = extractMakerIntent(next) || next
      const linkPreviews = await resolveSandLinkPreviews(linkSource, status => {
        updateGenerationActivity(artifactId, { status })
      }).catch(() => undefined)
      updateGenerationActivity(artifactId, { status: 'Generating test revision…' })
      const generatePayload = {
        prompt: next,
        displayPrompt: next,
        idempotencyKey: crypto.randomUUID(),
        recordConversation: false,
        persistPrompt: false,
        // Draft revision only — Save on the bar publishes + persists prompt.
        publish: false,
        // X-ray tests must treat the edited markdown as the brief —
        // not a soft suggestion on top of the previous HTML's CSS.
        designAuthority: true,
        ...(linkPreviews?.length ? { linkPreviews } : {}),
      }
      stashGenerationRetry({
        artifactId,
        endpoint: `/api/artifacts/${encodeURIComponent(artifactId)}/generate`,
        payload: generatePayload,
        title: artifactTitle || 'Object test',
      })
      // No keepalive — browsers reject keepalive bodies over ~64KB (Failed to fetch).
      const stopWatchingAttempt = watchGenerationAttempt(artifactId)
      let generation: Response
      try {
        generation = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(generatePayload),
        })
      } finally {
        stopWatchingAttempt()
      }
      const result = await generation.json().catch(() => ({}))
      if (generation.status === 499 || result.code === 'cancelled') {
        clearGenerationActivity()
        setStatus('Test stopped.')
        router.refresh()
        return
      }
      if (!generation.ok) {
        const err = new Error(result.error || 'The object could not be tested') as Error & {
          code?: string
          attemptId?: string
        }
        err.code = typeof result.code === 'string' ? result.code : undefined
        err.attemptId = typeof result.attemptId === 'string' ? result.attemptId : undefined
        throw err
      }
      const previousRevisionId = typeof result.previousRevisionId === 'string'
        ? result.previousRevisionId
        : ''
      if (previousRevisionId) {
        stashGenerationTestPending({
          kind: 'object',
          artifactId,
          draftPrompt: next,
          previousRevisionId,
          previousTitle: typeof result.previousTitle === 'string'
            ? result.previousTitle
            : artifactTitle,
        })
      }
      setStatus(`Draft version ${result.revision?.revisionNumber || '—'} ready — Publish to go live, or Discard.`)
      finishGenerationActivity(artifactId, {
        title: result.title || artifactTitle || 'Tested object',
        href: previewHref,
        testing: true,
        status: 'DRAFT VERSION READY • PUBLISH OR DISCARD?',
      })
      router.refresh()
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Could not test this prompt'
      const errorCode = reason instanceof Error
        ? (reason as Error & { code?: string }).code
        : undefined
      const attemptId = reason instanceof Error
        ? (reason as Error & { attemptId?: string }).attemptId
        : undefined
      setStatus(message)
      setErrorReport([
        `WVRLD build error report — ${new Date().toISOString()}`,
        `status: ${message}`,
        errorCode ? `code: ${errorCode}` : '',
        `artifact: ${artifactId}`,
        attemptId ? `attempt: ${attemptId}` : '',
        `action: test prompt`,
        `page: ${window.location.href}`,
      ].filter(Boolean).join('\n'))
      finishGenerationActivity(artifactId, { error: message, errorCode, attemptId })
      router.refresh()
    } finally {
      setWorking(null)
      window.dispatchEvent(new CustomEvent('sand:object-rebuild', { detail: { working: false } }))
    }
  }

  return (
    <aside className="zine-prompt-editor" aria-label="Prompt markdown">
      <header>
        <span className="zine-prompt-file">PROMPT.md</span>
      </header>
      <textarea
        ref={textareaRef}
        value={canEdit ? prompt : savedPrompt}
        onChange={event => {
          setPrompt(event.target.value)
          setStatus('')
        }}
        readOnly={!canEdit}
        spellCheck={false}
        aria-label={canEdit ? 'Edit object prompt markdown' : 'Object prompt markdown'}
      />
      <footer>
        {(status || errorReport || !canEdit) && (
          <small aria-live="polite">
            {status || (!canEdit ? 'Public recipe · only the maker can edit or test.' : '')}
            {errorReport && (
              <button type="button" className="zine-prompt-copy-error" onClick={() => void copyErrorReport()}>
                {reportCopied ? 'Copied' : 'Copy error'}
              </button>
            )}
          </small>
        )}
        {canEdit && (
          <div className="zine-prompt-footer-row">
            <div className="zine-prompt-footer-left">
              <PromptImageUploadButton
                disabled={busy}
                onUploaded={insertUploadedImages}
                onError={message => setStatus(message)}
              />
              {canPromoteMaster && artifactType && (
                <button
                  type="button"
                  className="master"
                  disabled={busy || !prompt.trim()}
                  onClick={() => void updateMasterFromPrompt()}
                  title="Promote this X-ray's design section to the shared master for every object of this type"
                >
                  {working === 'master' ? 'Updating…' : 'Update master'}
                </button>
              )}
              <button
                type="button"
                className="revert"
                disabled={busy || !prompt.trim() || !artifactType}
                onClick={() => void revertToMaster()}
                title="Replace the design section with the live shared master (re-read from disk), keeping this object's subject/intent"
              >
                {working === 'revert' ? 'Loading master…' : 'Revert to master'}
              </button>
            </div>
            <div className="zine-prompt-actions">
              <button
                type="button"
                className={`save${testPending ? ' is-test-pending' : ''}${working === 'save' ? ' is-saving' : ''}`}
                disabled={busy || !prompt.trim() || (prompt.trim() === savedPrompt && !testPending)}
                onClick={() => void savePrompt()}
                title={testPending ? 'Save the Test preview' : undefined}
              >
                {working === 'save' ? 'Saving…' : 'Save'}
              </button>
              <button
                type="button"
                className="test"
                disabled={busy || !prompt.trim()}
                onClick={() => void testPrompt()}
                title="Preview a regenerate from this draft without saving the prompt"
              >
                {working === 'test' ? 'Testing…' : 'Test'}
              </button>
            </div>
          </div>
        )}
      </footer>
    </aside>
  )
}
