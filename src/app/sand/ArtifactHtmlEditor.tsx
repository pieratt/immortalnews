'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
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
  loadCompanionPrompt,
  promoteObjectMasters,
} from '@/lib/promoteObjectMasters'
import { editSourcesMatch } from '@/lib/artifactEditProposal'
import { resolveSandLinkPreviews } from '@/lib/sandUnfurl'

/**
 * HTML Edit tab — same control surface as Prompt (Save / Test / Revert /
 * Update master). Formatting lives in prompts/page.shell.html so Rebuild and
 * new Surfs keep the same CSS decisions.
 */
export default function ArtifactHtmlEditor({
  artifactId,
  artifactType,
  artifactTitle,
  objectHref,
  initialSource,
  proposalDraft,
  /** Object's editable prompt — used as maker intent when Testing HTML. */
  designPrompt = '',
  canEdit,
  canPromoteMaster = false,
}: {
  artifactId: string
  artifactType?: string
  artifactTitle?: string
  objectHref?: string
  initialSource: string
  /** Chat-authored proposal to load as an unsaved editor draft. */
  proposalDraft?: { id: string; source: string; summary?: string }
  designPrompt?: string
  canEdit: boolean
  canPromoteMaster?: boolean
}) {
  const router = useRouter()
  const [source, setSource] = useState(initialSource)
  const [saved, setSaved] = useState(initialSource)
  const [working, setWorking] = useState<'save' | 'test' | 'master' | 'revert' | null>(null)
  const [status, setStatus] = useState('')
  const [errorReport, setErrorReport] = useState('')
  const [reportCopied, setReportCopied] = useState(false)
  const [testPending, setTestPending] = useState(false)
  const busy = working !== null

  const htmlDirty = source.trim() !== saved.trim()

  // Hydrate from session draft first — never let SSR initialSource wipe typing
  // when switching Prompt↔HTML or after router.refresh remounts.
  useEffect(() => {
    if (proposalDraft?.source.trim()) {
      setSource(proposalDraft.source)
      setSaved(initialSource)
      const identical = editSourcesMatch(proposalDraft.source, initialSource)
      if (identical) {
        clearEditorDraft('html', artifactId)
        setStatus(
          proposalDraft.summary
            ? `Loaded from chat, but it matches the live HTML — ${proposalDraft.summary}`
            : 'Loaded from chat, but it matches the live HTML (no detectable changes). Ask for a more specific revision.',
        )
      } else {
        stashEditorDraft('html', artifactId, proposalDraft.source)
        setStatus(
          proposalDraft.summary
            ? `Revision from chat — ${proposalDraft.summary} Test or Save when ready.`
            : 'HTML revision loaded from chat — Test or Save when ready.',
        )
      }
      return
    }
    const draft = readEditorDraft('html', artifactId)
    if (draft) {
      setSource(draft)
      setSaved(initialSource)
      return
    }
    setSource(initialSource)
    setSaved(initialSource)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hydrate only when the object changes
  }, [artifactId, initialSource, proposalDraft?.id, proposalDraft?.source, proposalDraft?.summary])

  // Adopt server HTML only when this editor is clean (no local/session draft).
  useEffect(() => {
    if (htmlDirty || readEditorDraft('html', artifactId)) return
    setSource(initialSource)
    setSaved(initialSource)
  }, [initialSource, artifactId, htmlDirty])

  useEffect(() => {
    if (!canEdit) return
    if (!htmlDirty) {
      clearEditorDraft('html', artifactId)
      return
    }
    stashEditorDraft('html', artifactId, source)
  }, [artifactId, canEdit, htmlDirty, source])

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

  useEffect(() => {
    const onRetry = (event: Event) => {
      const detail = (event as CustomEvent<{ artifactId?: string }>).detail
      if (detail?.artifactId && detail.artifactId !== artifactId) return
      if (busy || !canEdit) return
      void testHtml()
    }
    window.addEventListener('sand:retry-generation', onRetry)
    return () => window.removeEventListener('sand:retry-generation', onRetry)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifactId, busy, canEdit, source, designPrompt])

  async function copyErrorReport() {
    await navigator.clipboard.writeText(errorReport).catch(() => undefined)
    setReportCopied(true)
    window.setTimeout(() => setReportCopied(false), 2000)
  }

  async function save() {
    const next = source.trim()
    if (!canEdit || busy || !next) return
    if (next === saved.trim() && !testPending) return
    setWorking('save')
    setStatus('Saving HTML…')
    setErrorReport('')
    try {
      // Test already wrote a draft revision — promote it. Otherwise write a new revision.
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          testPending && next === saved.trim()
            ? { publish: true }
            : { source: next },
        ),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not save HTML')
      setSaved(next)
      setSource(next)
      clearEditorDraft('html', artifactId)
      clearGenerationTestPending()
      clearGenerationActivity()
      setTestPending(false)
      setStatus('Version published.')
      router.refresh()
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Could not save HTML'
      setStatus(message)
      setErrorReport([
        `WVRLD build error report — ${new Date().toISOString()}`,
        `status: ${message}`,
        `artifact: ${artifactId}`,
        `action: save html`,
        `page: ${window.location.href}`,
      ].join('\n'))
    } finally {
      setWorking(null)
    }
  }

  async function updateMasterFromHtml() {
    const next = source.trim()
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
      `Update the shared ${artifactType} master (prompt design + HTML shell) for every object of this type? `
      + 'Maker content stays local.',
    )) return
    setWorking('master')
    setStatus('Updating prompt + HTML masters…')
    try {
      const companionPrompt = await loadCompanionPrompt(
        artifactId,
        readEditorDraft('prompt', artifactId) || designPrompt || undefined,
      )
      const result = await promoteObjectMasters({
        type: artifactType,
        prompt: companionPrompt || undefined,
        html: next,
      })
      if (!result.promptPromoted && !result.htmlPromoted) {
        throw new Error(result.errors[0] || 'Could not update the master')
      }
      const parts = [
        result.promptPromoted ? 'prompt' : null,
        result.htmlPromoted ? 'HTML shell' : null,
      ].filter(Boolean)
      const note = result.errors.length ? ` (${result.errors.join('; ')})` : ''
      setStatus(`Master updated — ${parts.join(' + ')} for ${artifactType}.${note}`)
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : 'Could not update the HTML master')
    } finally {
      setWorking(null)
    }
  }

  async function revertToMaster() {
    const next = source.trim()
    if (!next || busy || !artifactType) return
    setWorking('revert')
    setStatus('Loading shared HTML shell…')
    try {
      const response = await fetch('/api/artifacts/master-prompt', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html: next, type: artifactType, rebuildOnly: true }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not load the HTML master')
      const rebuilt = typeof result.html === 'string' ? result.html.trim() : ''
      if (!rebuilt) throw new Error('Master shell returned empty HTML')
      setSource(rebuilt)
      stashEditorDraft('html', artifactId, rebuilt)
      setStatus(
        rebuilt === next
          ? 'Already on the latest shared HTML shell.'
          : 'Shared HTML shell applied as a draft — Save or Test to keep it on this object.',
      )
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : 'Could not load the HTML master')
    } finally {
      setWorking(null)
    }
  }

  /**
   * Regenerate content into this HTML's structure/CSS. Does not persist until
   * the construction bar Save commits the test revision.
   */
  async function testHtml() {
    const next = source.trim()
    const intent = designPrompt.trim() || next
    if (!next || busy) return
    setWorking('test')
    window.dispatchEvent(new CustomEvent('sand:object-rebuild', { detail: { working: true } }))
    const previewHref = objectHref
      || (typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : '/')
    startGenerationActivity({
      artifactId,
      href: previewHref,
      status: 'Testing HTML structure…',
      title: artifactTitle || 'Object test',
    })
    setStatus('Testing HTML structure (not saved)…')
    setErrorReport('')
    try {
      updateGenerationActivity(artifactId, { status: 'Unfurling links…' })
      const linkPreviews = await resolveSandLinkPreviews(intent, status => {
        updateGenerationActivity(artifactId, { status })
      }).catch(() => undefined)
      updateGenerationActivity(artifactId, { status: 'Rebuilding into this HTML…' })
      const generatePayload = {
        prompt: intent,
        displayPrompt: intent,
        structureHtml: next,
        idempotencyKey: crypto.randomUUID(),
        recordConversation: false,
        persistPrompt: false,
        publish: false,
        designAuthority: true,
        ...(linkPreviews?.length ? { linkPreviews } : {}),
      }
      stashGenerationRetry({
        artifactId,
        endpoint: `/api/artifacts/${encodeURIComponent(artifactId)}/generate`,
        payload: generatePayload,
        title: artifactTitle || 'Object test',
      })
      // No keepalive — browsers reject keepalive bodies over ~64KB, and Surf
      // HTML / prompt tests regularly exceed that (surfaces as "Failed to fetch").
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
        const err = new Error(result.error || 'The object could not be tested') as Error & { code?: string }
        err.code = typeof result.code === 'string' ? result.code : undefined
        throw err
      }
      const previousRevisionId = typeof result.previousRevisionId === 'string'
        ? result.previousRevisionId
        : ''
      if (previousRevisionId) {
        stashGenerationTestPending({
          artifactId,
          draftPrompt: intent,
          previousRevisionId,
          previousTitle: typeof result.previousTitle === 'string'
            ? result.previousTitle
            : artifactTitle,
        })
      }
      if (typeof result.revision?.source === 'string' && result.revision.source.trim()) {
        setSource(result.revision.source)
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
      const message = reason instanceof Error ? reason.message : 'Could not test this HTML'
      const errorCode = reason instanceof Error
        ? (reason as Error & { code?: string }).code
        : undefined
      setStatus(message)
      setErrorReport([
        `WVRLD build error report — ${new Date().toISOString()}`,
        `status: ${message}`,
        errorCode ? `code: ${errorCode}` : '',
        `artifact: ${artifactId}`,
        `action: test html`,
        `page: ${window.location.href}`,
      ].filter(Boolean).join('\n'))
      finishGenerationActivity(artifactId, { error: message, errorCode })
      router.refresh()
    } finally {
      setWorking(null)
      window.dispatchEvent(new CustomEvent('sand:object-rebuild', { detail: { working: false } }))
    }
  }

  return (
    <aside className="zine-prompt-editor artifact-html-editor" aria-label="Object HTML">
      <header>
        <span className="zine-prompt-file">INDEX.HTML</span>
      </header>
      <textarea
        value={canEdit ? source : saved}
        onChange={event => {
          setSource(event.target.value)
          setStatus('')
        }}
        readOnly={!canEdit}
        spellCheck={false}
        aria-label={canEdit ? 'Edit object HTML' : 'Object HTML'}
      />
      <footer>
        {(status || errorReport || !canEdit) && (
          <small aria-live="polite">
            {status || (!canEdit ? 'Public HTML · only the maker can edit or test.' : '')}
            {errorReport && (
              <button type="button" className="zine-prompt-copy-error" onClick={() => void copyErrorReport()}>
                {reportCopied ? 'Copied' : 'Copy error'}
              </button>
            )}
          </small>
        )}
        {canEdit && (
          <div>
            {canPromoteMaster && artifactType && (
              <button
                type="button"
                className="master"
                disabled={busy || !source.trim()}
                onClick={() => void updateMasterFromHtml()}
                title="Promote this document's <style> to the shared HTML shell for every object of this type"
              >
                {working === 'master' ? 'Updating…' : 'Update master'}
              </button>
            )}
            <button
              type="button"
              className="revert"
              disabled={busy || !source.trim() || !artifactType}
              onClick={() => void revertToMaster()}
              title="Replace this document's CSS with the live shared HTML shell"
            >
              {working === 'revert' ? 'Loading master…' : 'Revert to master'}
            </button>
            <div className="zine-prompt-actions">
              <button
                type="button"
                className={`save${testPending ? ' is-test-pending' : ''}${working === 'save' ? ' is-saving' : ''}`}
                disabled={busy || !source.trim() || (source.trim() === saved.trim() && !testPending)}
                onClick={() => void save()}
                title={testPending ? 'Save the Test preview' : 'Publish this HTML as a new revision'}
              >
                {working === 'save' ? 'Saving…' : 'Save'}
              </button>
              <button
                type="button"
                className="test"
                disabled={busy || !source.trim()}
                onClick={() => void testHtml()}
                title="Rebuild content into this HTML structure without saving yet"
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
