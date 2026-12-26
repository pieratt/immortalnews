'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import type { ArtifactPostType } from '@/lib/artifactTypes'
import type { ReactionCounts } from '@/lib/sandReactions'
import {
  clearEditorDraft,
  readEditorDraft,
  stashEditorDraft,
} from '@/lib/editorDraftSession'
import {
  clearGenerationActivity,
  finishGenerationActivity,
  startGenerationActivity,
  updateGenerationActivity,
} from '@/lib/generationActivity'
import {
  clearGenerationTestPending,
  readGenerationTestPending,
  stashGenerationTestPending,
} from '@/lib/generationTestPending'
import PromptImageUploadButton, { insertImageUrlsAtCursor } from './PromptImageUploadButton'
import ProfileArtifactCard from './ProfileArtifactCard'

function isAbortError(reason: unknown) {
  return reason instanceof DOMException
    ? reason.name === 'AbortError'
    : Boolean(reason && typeof reason === 'object' && 'name' in reason && reason.name === 'AbortError')
}

/**
 * Card-face editors — same Prompt / HTML control surface as objects, but
 * they write Artifact.cardPrompt / Artifact.cardSource and never touch the
 * published object revision.
 */
export function ArtifactCardPromptEditor({
  artifactId,
  initialPrompt,
  persistedPrompt = '',
  initialSource = '',
  canEdit,
  hasCustomCard = false,
}: {
  artifactId: string
  initialPrompt: string
  /** Actual Artifact.cardPrompt — empty when the editor is showing the generated default. */
  persistedPrompt?: string
  /** Saved face HTML — restored on Discard after a temporary Test. */
  initialSource?: string
  canEdit: boolean
  /** True when a saved custom card face/prompt can be cleared back to default. */
  hasCustomCard?: boolean
}) {
  const router = useRouter()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [prompt, setPrompt] = useState(initialPrompt)
  const [savedPrompt, setSavedPrompt] = useState(persistedPrompt)
  const [savedSource, setSavedSource] = useState(initialSource)
  const [lastTestSource, setLastTestSource] = useState('')
  const [working, setWorking] = useState<'save' | 'test' | 'rebuild' | 'clear' | null>(null)
  const [status, setStatus] = useState('')
  /** After Test, keep Save lit until the maker clicks it (same rhythm as objects). */
  const [confirmSave, setConfirmSave] = useState(false)
  const [customFace, setCustomFace] = useState(hasCustomCard)
  const generateAbortRef = useRef<AbortController | null>(null)
  const busy = working !== null
  const generating = working === 'test' || working === 'rebuild'
  const committedPrompt = persistedPrompt.trim() || savedPrompt.trim()
  const dirty = prompt.trim() !== committedPrompt
  const canSave = Boolean(prompt.trim()) && (dirty || confirmSave)

  function insertUploadedImages(urls: string[]) {
    const el = textareaRef.current
    const start = el?.selectionStart ?? prompt.length
    const end = el?.selectionEnd ?? start
    const { next, cursor } = insertImageUrlsAtCursor(prompt, urls, start, end)
    setPrompt(next)
    setConfirmSave(false)
    setStatus(urls.length === 1 ? 'Image uploaded.' : `${urls.length} images uploaded.`)
    requestAnimationFrame(() => {
      const node = textareaRef.current
      if (!node) return
      node.focus()
      node.setSelectionRange(cursor, cursor)
    })
  }

  useEffect(() => {
    setCustomFace(hasCustomCard)
  }, [hasCustomCard])

  useEffect(() => {
    const pending = readGenerationTestPending(artifactId)
    const cardPending = pending?.kind === 'card' ? pending : null
    const draft = readEditorDraft('card-prompt', artifactId)
    if (cardPending?.draftPrompt) {
      setPrompt(cardPending.draftPrompt)
      setConfirmSave(true)
      if (cardPending.draftCardSource) setLastTestSource(cardPending.draftCardSource)
    } else if (draft) {
      setPrompt(draft)
    } else {
      setPrompt(initialPrompt)
    }
    setSavedPrompt(persistedPrompt)
    setSavedSource(initialSource)
  }, [artifactId, initialPrompt, initialSource, persistedPrompt])

  useEffect(() => {
    const onCommitted = (event: Event) => {
      const detail = (event as CustomEvent<{
        artifactId?: string
        prompt?: string
        source?: string
        discarded?: boolean
      }>).detail
      if (!detail || detail.artifactId !== artifactId) return
      if (detail.discarded) {
        setPrompt(persistedPrompt || savedPrompt)
        setConfirmSave(false)
        setLastTestSource('')
        clearEditorDraft('card-prompt', artifactId)
        return
      }
      if (typeof detail.prompt === 'string') {
        setPrompt(detail.prompt)
        setSavedPrompt(detail.prompt)
      }
      if (typeof detail.source === 'string') {
        setSavedSource(detail.source)
        setCustomFace(Boolean(detail.source.trim()))
      }
      setConfirmSave(false)
      setLastTestSource('')
      clearEditorDraft('card-prompt', artifactId)
    }
    window.addEventListener('sand:card-committed', onCommitted)
    return () => window.removeEventListener('sand:card-committed', onCommitted)
  }, [artifactId, persistedPrompt, savedPrompt])

  useEffect(() => {
    if (!canEdit) return
    const live = prompt.trim()
    const saved = committedPrompt
    if (live && live !== saved) {
      stashEditorDraft('card-prompt', artifactId, prompt)
      return
    }
    if (saved && live === saved) clearEditorDraft('card-prompt', artifactId)
  }, [artifactId, canEdit, committedPrompt, prompt])

  useEffect(() => () => {
    generateAbortRef.current?.abort()
    generateAbortRef.current = null
  }, [])

  function stopGenerate() {
    if (!generating) return
    generateAbortRef.current?.abort()
  }

  async function save() {
    const next = prompt.trim()
    if (!next || busy || !canEdit) return
    setWorking('save')
    setStatus('Saving card…')
    try {
      const pending = readGenerationTestPending(artifactId)
      const pendingSource = lastTestSource.trim()
        || (pending?.kind === 'card' ? pending.draftCardSource : '')
        || ''
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/card`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          pendingSource
            ? { prompt: next, source: pendingSource }
            : { prompt: next },
        ),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not save card prompt')
      const saved = typeof result.prompt === 'string' && result.prompt.trim()
        ? result.prompt
        : next
      const savedFace = typeof result.source === 'string' && result.source.trim()
        ? result.source
        : pendingSource
      setSavedPrompt(saved)
      if (savedFace) setSavedSource(savedFace)
      setLastTestSource('')
      setConfirmSave(false)
      clearGenerationTestPending()
      clearGenerationActivity()
      clearEditorDraft('card-prompt', artifactId)
      window.dispatchEvent(new CustomEvent('sand:card-committed', {
        detail: { artifactId, prompt: saved, source: savedFace || undefined },
      }))
      setStatus('Card saved.')
      router.refresh()
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : 'Could not save card prompt')
    } finally {
      setWorking(null)
    }
  }

  async function test(options?: { rebuild?: boolean }) {
    const next = prompt.trim()
    if (!next || busy || !canEdit) return
    const rebuild = Boolean(options?.rebuild)
    const usesCardVar = /\{(card|image)\}/i.test(next)
    generateAbortRef.current?.abort()
    const controller = new AbortController()
    generateAbortRef.current = controller
    setWorking(rebuild ? 'rebuild' : 'test')
    window.dispatchEvent(new CustomEvent('sand:object-rebuild', { detail: { working: true } }))
    const previewHref = typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}`
      : '/'
    startGenerationActivity({
      artifactId,
      href: previewHref,
      status: rebuild ? 'Rebuilding cover…' : 'Testing cover…',
      title: 'Cover test',
    })
    setStatus(
      rebuild
        ? (usesCardVar ? 'Rebuilding card face with {card}…' : 'Rebuilding card face…')
        : (usesCardVar ? 'Testing card face with {card}…' : 'Testing card face (not saved)…'),
    )
    try {
      updateGenerationActivity(artifactId, {
        status: rebuild ? 'Rebuilding cover…' : 'Generating cover preview…',
      })
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/card`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ generate: true, prompt: next, rebuild, persist: false }),
        signal: controller.signal,
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not generate card face')
      const source = typeof result.source === 'string' ? result.source.trim() : ''
      if (!source) throw new Error('Could not generate card face')

      // CARD.md is written on Test so leaving the page keeps the prompt.
      // Face HTML stays preview-only until Save.
      setConfirmSave(true)
      setCustomFace(true)
      setSavedPrompt(next)
      setLastTestSource(source)
      stashEditorDraft('card-prompt', artifactId, next)
      stashGenerationTestPending({
        kind: 'card',
        artifactId,
        draftPrompt: next,
        draftCardSource: source,
        previousCardPrompt: committedPrompt,
        previousCardSource: savedSource || null,
      })
      window.dispatchEvent(new CustomEvent('sand:card-face', {
        detail: { artifactId, source, prompt: next, preview: true },
      }))
      const mode = result.mode === 'surgical' ? 'surgical' : 'rebuild'
      const detail = typeof result.changeSummary === 'string' && result.changeSummary.trim()
        ? result.changeSummary.trim()
        : (typeof result.reason === 'string' ? result.reason : '')
      const cardNote = result.cardVariable
        ? (result.cardImage ? ' · {card} → image' : ' · {card}')
        : ''
      setStatus(
        mode === 'surgical'
          ? `Cover preview ready${cardNote}${detail ? ` — ${detail}` : ''}. Save on the bar to keep, or Discard.`
          : `Cover preview ready${cardNote}${detail ? ` — ${detail}` : ''}. Save on the bar to keep, or Discard.`,
      )
      finishGenerationActivity(artifactId, {
        href: previewHref,
        title: 'Cover test',
        testing: true,
        status: 'COVER PREVIEW READY • SAVE OR DISCARD?',
      })
    } catch (reason) {
      if (isAbortError(reason) || controller.signal.aborted) {
        setStatus('Stopped.')
        finishGenerationActivity(artifactId, { error: 'Cover test stopped.' })
      } else {
        const message = reason instanceof Error ? reason.message : 'Could not generate card face'
        setStatus(message)
        finishGenerationActivity(artifactId, { error: message })
      }
    } finally {
      if (generateAbortRef.current === controller) generateAbortRef.current = null
      setWorking(null)
      window.dispatchEvent(new CustomEvent('sand:object-rebuild', { detail: { working: false } }))
    }
  }

  async function clearToDefault() {
    if (busy || !canEdit) return
    if (!window.confirm('Clear this custom card and use the default face?')) return
    setWorking('clear')
    setStatus('Clearing custom card…')
    try {
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/card`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clear: true }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not clear card')
      clearEditorDraft('card-prompt', artifactId)
      clearEditorDraft('card-html', artifactId)
      setConfirmSave(false)
      setCustomFace(false)
      setStatus('Using default face.')
      router.refresh()
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : 'Could not clear card')
    } finally {
      setWorking(null)
    }
  }

  return (
    <aside className="zine-prompt-editor" aria-label="Card prompt">
      <header>
        <span className="zine-prompt-file">CARD.md</span>
      </header>
      <textarea
        ref={textareaRef}
        value={canEdit ? prompt : savedPrompt}
        onChange={event => {
          setPrompt(event.target.value)
          setStatus('')
          setConfirmSave(false)
        }}
        readOnly={!canEdit}
        spellCheck={false}
        aria-label={canEdit ? 'Edit card prompt' : 'Card prompt'}
      />
      <footer>
        {(status || !canEdit) && (
          <small aria-live="polite">
            {status || (!canEdit ? 'Only the maker can edit this card.' : '')}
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
              <button
                type="button"
                className="revert"
                disabled={busy || (!customFace && !dirty)}
                onClick={() => void clearToDefault()}
                title="Clear the custom card prompt and face; return to the default app cover"
              >
                {working === 'clear' ? 'Clearing…' : 'Use default'}
              </button>
            </div>
            <div className="zine-prompt-actions">
              {generating ? (
                <button
                  type="button"
                  className="stop"
                  onClick={stopGenerate}
                  title="Stop card generation"
                >
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  className="revert"
                  disabled={busy || !prompt.trim()}
                  onClick={() => void test({ rebuild: true })}
                  title="Ignore the smart tweak path and regenerate the whole card"
                >
                  Rebuild
                </button>
              )}
              <button
                type="button"
                className={`save${confirmSave || dirty ? ' is-test-pending' : ''}${working === 'save' ? ' is-saving' : ''}`}
                disabled={busy || !canSave}
                onClick={() => void save()}
                title={confirmSave
                  ? 'Keep this cover preview (same as Save on the utility bar)'
                  : 'Save the card prompt'}
              >
                {working === 'save' ? 'Saving…' : 'Save'}
              </button>
              <button
                type="button"
                className="test"
                disabled={busy || !prompt.trim()}
                onClick={() => void test()}
                title="Preview a cover from this draft — Save on the utility bar to keep it"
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

export function ArtifactCardHtmlEditor({
  artifactId,
  initialSource,
  canEdit,
}: {
  artifactId: string
  initialSource: string
  canEdit: boolean
}) {
  const router = useRouter()
  const [source, setSource] = useState(initialSource)
  const [saved, setSaved] = useState(initialSource)
  const [working, setWorking] = useState<'save' | 'clear' | null>(null)
  const [status, setStatus] = useState('')
  const busy = working !== null
  const dirty = source.trim() !== saved.trim()

  useEffect(() => {
    const draft = readEditorDraft('card-html', artifactId)
    if (draft) {
      setSource(draft)
      setSaved(initialSource)
      return
    }
    setSource(initialSource)
    setSaved(initialSource)
  }, [artifactId, initialSource])

  useEffect(() => {
    const onFace = (event: Event) => {
      const detail = (event as CustomEvent<{
        artifactId?: string
        source?: string
        preview?: boolean
      }>).detail
      if (!detail || detail.artifactId !== artifactId) return
      if (typeof detail.source !== 'string' || !detail.source.trim()) return
      setSource(detail.source)
      if (detail.preview) {
        // Temporary Test — leave `saved` alone so Discard can restore.
        stashEditorDraft('card-html', artifactId, detail.source)
        setStatus('Cover preview from Test — Save on the bar to keep.')
      } else {
        setSaved(detail.source)
        clearEditorDraft('card-html', artifactId)
        setStatus('Card face updated.')
      }
    }
    const onCommitted = (event: Event) => {
      const detail = (event as CustomEvent<{
        artifactId?: string
        source?: string
        discarded?: boolean
      }>).detail
      if (!detail || detail.artifactId !== artifactId) return
      if (detail.discarded) {
        setSource(saved)
        clearEditorDraft('card-html', artifactId)
        setStatus('Cover test discarded.')
        return
      }
      if (typeof detail.source === 'string' && detail.source.trim()) {
        setSource(detail.source)
        setSaved(detail.source)
        clearEditorDraft('card-html', artifactId)
        setStatus('Cover saved.')
      }
    }
    window.addEventListener('sand:card-face', onFace)
    window.addEventListener('sand:card-committed', onCommitted)
    return () => {
      window.removeEventListener('sand:card-face', onFace)
      window.removeEventListener('sand:card-committed', onCommitted)
    }
  }, [artifactId, saved])

  useEffect(() => {
    if (!canEdit) return
    if (dirty) stashEditorDraft('card-html', artifactId, source)
  }, [artifactId, canEdit, dirty, source])

  async function save() {
    const next = source.trim()
    if (!next || busy || !canEdit) return
    setWorking('save')
    setStatus('Saving card HTML…')
    try {
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/card`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: next }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not save card HTML')
      setSaved(next)
      setSource(next)
      clearEditorDraft('card-html', artifactId)
      setStatus('Card HTML saved.')
      router.refresh()
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : 'Could not save card HTML')
    } finally {
      setWorking(null)
    }
  }

  async function clearCard() {
    if (busy || !canEdit) return
    if (!window.confirm('Clear this custom card and use the default face?')) return
    setWorking('clear')
    setStatus('Clearing custom card…')
    try {
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/card`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clear: true }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not clear card')
      clearEditorDraft('card-html', artifactId)
      clearEditorDraft('card-prompt', artifactId)
      setStatus('Using default face.')
      router.refresh()
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : 'Could not clear card')
    } finally {
      setWorking(null)
    }
  }

  return (
    <aside className="zine-prompt-editor" aria-label="Card HTML">
      <header>
        <span className="zine-prompt-file">CARD.html</span>
      </header>
      <textarea
        value={canEdit ? source : saved}
        onChange={event => {
          setSource(event.target.value)
          setStatus('')
        }}
        readOnly={!canEdit}
        spellCheck={false}
        aria-label={canEdit ? 'Edit card HTML' : 'Card HTML'}
      />
      <footer>
        {(status || !canEdit) && (
          <small aria-live="polite">
            {status || (!canEdit ? 'Only the maker can edit this card.' : '')}
          </small>
        )}
        {canEdit && (
          <div>
            <button
              type="button"
              className="revert"
              disabled={busy}
              onClick={() => void clearCard()}
              title="Clear the custom card and return to the default app cover"
            >
              {working === 'clear' ? 'Clearing…' : 'Use default'}
            </button>
            <div className="zine-prompt-actions">
              <button
                type="button"
                className={`save${working === 'save' ? ' is-saving' : ''}`}
                disabled={busy || !source.trim() || !dirty}
                onClick={() => void save()}
              >
                {working === 'save' ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        )}
      </footer>
    </aside>
  )
}

export function ArtifactCardPreview({
  title,
  source,
  href,
  typeLabel,
  when,
  byline,
  artifactId,
  postType,
  avatar,
  profileHref,
  canDelete,
  canHide = false,
  hiddenFromHome = false,
  reactions,
}: {
  title: string
  source: string
  href: string
  typeLabel: string
  when: string
  byline?: string
  artifactId: string
  postType: ArtifactPostType | null
  avatar: ReactNode
  profileHref: string
  canDelete: boolean
  canHide?: boolean
  hiddenFromHome?: boolean
  reactions: ReactionCounts
}) {
  const [liveSource, setLiveSource] = useState(source)
  useEffect(() => { setLiveSource(source) }, [source])
  useEffect(() => {
    const onFace = (event: Event) => {
      const detail = (event as CustomEvent<{ artifactId?: string; source?: string }>).detail
      if (!detail || detail.artifactId !== artifactId) return
      if (typeof detail.source === 'string' && detail.source.trim()) {
        setLiveSource(detail.source)
      }
    }
    window.addEventListener('sand:card-face', onFace)
    return () => window.removeEventListener('sand:card-face', onFace)
  }, [artifactId])

  return (
    <section className="sand-card-edit-preview" aria-label="Card preview">
      <div className="sand-card-edit-preview-unit">
        <ProfileArtifactCard
          key={`${liveSource.length}:${liveSource.includes('is-ken-burns') ? 'kb' : 'still'}:${liveSource.slice(-96)}`}
          href={href}
          title={title}
          typeLabel={typeLabel}
          cardSource={liveSource}
          when={when}
          byline={byline}
          artifactId={artifactId}
          postType={postType}
          avatar={avatar}
          profileHref={profileHref}
          canDelete={canDelete}
          canHide={canHide}
          hiddenFromHome={hiddenFromHome}
          reactions={reactions}
        />
      </div>
    </section>
  )
}
