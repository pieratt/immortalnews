'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import PostcardColorField from './PostcardColorField'
import PromptImageUploadButton from './PromptImageUploadButton'
import {
  clearGenerationActivity,
  finishGenerationActivity,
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
import { FAL_IMAGE_MODEL, FAL_IMAGE_PROVIDER } from '@/lib/ai/types'
import { POSTCARD_DESCRIPTION_MAX } from '@/lib/artifacts'
import { SIGNATURE_MAX } from '@/lib/postcardSignature'
import { replaceMakerIntent } from '@/lib/artifactMakerIntent'
import { replaceCoverImageInHtml } from '@/lib/postcardDocument'
import {
  POSTCARD_DEFAULT_CARD,
  POSTCARD_DEFAULT_INK,
  postcardThemeVarMap,
  sanitizePostcardColor,
} from '@/lib/postcardTheme'
import { resolveSandLinkPreviews } from '@/lib/sandUnfurl'
import {
  appendPostcardBackgroundUrl,
  buildPostcardEditorIntent,
  confinePostcardBackgroundPrompt,
  extractPostcardBackgroundPrompt,
  extractPostcardBackgroundUrl,
  isPostcardBackgroundUrl,
  postcardBackgroundImageAsk,
  postcardEditorFieldsEqual,
  postcardEditorTheme,
  looksLikePostcardTitleDump,
  mergePostcardBackgroundHistory,
  postcardEditorStateFromObject,
  pushPostcardBackgroundAttempt,
  readPostcardBackgroundHistory,
  shouldReusePostcardBackground,
  writePostcardBackgroundHistory,
  type PostcardBackgroundAttempt,
  type PostcardEditorFields,
} from '@/lib/postcardEditor'

function readDraftFields(artifactId: string): PostcardEditorFields | null {
  const raw = readEditorDraft('postcard-editor', artifactId)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<PostcardEditorFields>
    if (!parsed || typeof parsed !== 'object') return null
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      comment: typeof parsed.comment === 'string' ? parsed.comment : '',
      links: typeof parsed.links === 'string' ? parsed.links : '',
      background: typeof parsed.background === 'string' ? parsed.background : '',
      signature: typeof parsed.signature === 'string' ? parsed.signature : '',
      textColor: sanitizePostcardColor(parsed.textColor),
      titleColor: sanitizePostcardColor(parsed.titleColor),
      cardColor: sanitizePostcardColor(parsed.cardColor),
      buttonColor: sanitizePostcardColor(parsed.buttonColor),
    }
    } catch {
    return null
  }
}

const THEME_FIELD_KEYS: Array<keyof PostcardEditorFields> = [
  'textColor',
  'titleColor',
  'cardColor',
  'buttonColor',
]

/**
 * Live experimentation: colors are static values, so they restyle in place —
 * the card inks land in the rendered iframe as CSS vars (sand:postcard-theme).
 * Only structural edits (title, links, background photo) need a Test rebuild.
 */
function broadcastThemePreview(fields: PostcardEditorFields) {
  if (typeof window === 'undefined') return
  const theme = postcardEditorTheme(fields)
  const vars = postcardThemeVarMap(theme)
  document.querySelectorAll<HTMLIFrameElement>('.public-thing-canvas iframe').forEach(frame => {
    frame.contentWindow?.postMessage(
      { source: 'sand-link-bridge', type: 'sand:postcard-theme', vars },
      '*',
    )
  })
}

export default function PostcardEditor({
  artifactId,
  artifactTitle,
  objectHref,
  initialTitle,
  initialHtml,
  initialPrompt,
  defaultSignature = '',
  chatImages = [],
  canEdit,
}: {
  artifactId: string
  artifactTitle?: string
  objectHref?: string
  initialTitle: string
  initialHtml: string
  initialPrompt: string
  defaultSignature?: string
  chatImages?: PostcardBackgroundAttempt[]
  canEdit: boolean
}) {
  const router = useRouter()
  const saved = postcardEditorStateFromObject({
    title: initialTitle,
    html: initialHtml,
    prompt: initialPrompt,
    defaultSignature,
  })
  const [fields, setFields] = useState(saved)
  const [savedFields, setSavedFields] = useState(saved)
  const [working, setWorking] = useState<'save' | 'test' | 'revert' | null>(null)
  const [status, setStatus] = useState('')
  const [errorReport, setErrorReport] = useState('')
  const [reportCopied, setReportCopied] = useState(false)
  const [testPending, setTestPending] = useState(false)
  const [history, setHistory] = useState<PostcardBackgroundAttempt[]>([])
  const lastGeneratedPrompt = useRef('')
  const workingHtml = useRef(initialHtml)
  const busy = working !== null
  const dirty = !postcardEditorFieldsEqual(fields, savedFields) || testPending
  const displayTitle = fields.title.trim()

  function patch(next: Partial<PostcardEditorFields>) {
    setFields(current => {
      const merged = { ...current, ...next }
      stashEditorDraft('postcard-editor', artifactId, JSON.stringify(merged))
      return merged
    })
    if (THEME_FIELD_KEYS.some(key => key in next)) {
      broadcastThemePreview({ ...fields, ...next })
    }
    setStatus('')
  }

  useEffect(() => {
    const pending = readGenerationTestPending(artifactId)
    const objectPending = pending?.kind === 'card' ? null : pending
    const draft = readDraftFields(artifactId)
    if (draft) {
      const merged = {
        ...saved,
        ...draft,
        title: looksLikePostcardTitleDump(draft.title) ? saved.title : draft.title,
        background: appendPostcardBackgroundUrl(
          extractPostcardBackgroundPrompt(draft.background) || extractPostcardBackgroundPrompt(saved.background),
          extractPostcardBackgroundUrl(draft.background) || extractPostcardBackgroundUrl(saved.background),
        ) || draft.background,
      }
      setFields(merged)
      // Unsaved draft colors repaint the pane/card immediately on return.
      if (canEdit) broadcastThemePreview(merged)
    }
    const nextBackground = appendPostcardBackgroundUrl(
      extractPostcardBackgroundPrompt((draft || saved).background),
      extractPostcardBackgroundUrl((draft || saved).background),
    )
    lastGeneratedPrompt.current = postcardBackgroundImageAsk(nextBackground)
    setTestPending(Boolean(objectPending))
    const cover = extractPostcardBackgroundUrl(nextBackground)
    const coverItem = cover
      ? [{
          url: cover,
          prompt: extractPostcardBackgroundPrompt(nextBackground),
          at: Date.now(),
        }]
      : []
    workingHtml.current = initialHtml
    setHistory(writePostcardBackgroundHistory(
      artifactId,
      mergePostcardBackgroundHistory(
        readPostcardBackgroundHistory(artifactId),
        chatImages,
        coverItem,
      ),
    ))
  }, [artifactId])

  useEffect(() => {
    workingHtml.current = initialHtml
  }, [initialHtml])

  const fieldsRef = useRef(fields)
  fieldsRef.current = fields

  // Re-sync the preview whenever the object document (re)loads — draft colors
  // from sessionStorage or an in-flight picker session survive iframe reloads.
  useEffect(() => {
    if (!canEdit) return
    function onFrameReady(event: MessageEvent) {
      const data = event.data
      if (!data || data.source !== 'sand-link-bridge' || data.type !== 'sand:link-ready') return
      broadcastThemePreview(fieldsRef.current)
    }
    window.addEventListener('message', onFrameReady)
    return () => window.removeEventListener('message', onFrameReady)
  }, [canEdit])

  async function copyErrorReport() {
    if (!errorReport) return
    try {
      await navigator.clipboard.writeText(errorReport)
      setReportCopied(true)
      window.setTimeout(() => setReportCopied(false), 1600)
    } catch {
      setStatus('Could not copy the error report')
    }
  }

  async function resolveBackgroundUrl(snapshot: PostcardEditorFields = fields) {
    const background = snapshot.background.trim()
    const promptText = extractPostcardBackgroundPrompt(background)
    const imageAsk = postcardBackgroundImageAsk(background)
    const existingUrl = extractPostcardBackgroundUrl(background)
    if (!imageAsk) return existingUrl
    if (shouldReusePostcardBackground(background, existingUrl, lastGeneratedPrompt.current)) {
      return existingUrl
    }
    updateGenerationActivity(artifactId, {
      status: 'Generating background with FAL.AI…',
      provider: FAL_IMAGE_PROVIDER,
      model: FAL_IMAGE_MODEL,
    })
    const brief = confinePostcardBackgroundPrompt(promptText)
    const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: brief,
        imagePrompt: brief,
        recordConversation: false,
        aspectRatio: '3:2',
        idempotencyKey: crypto.randomUUID(),
      }),
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) {
      const err = new Error(result.error || 'Could not generate the background') as Error & {
        code?: string
        provider?: string
        model?: string
      }
      err.code = typeof result.code === 'string' ? result.code : undefined
      err.provider = typeof result.provider === 'string' ? result.provider : FAL_IMAGE_PROVIDER
      err.model = typeof result.model === 'string' ? result.model : FAL_IMAGE_MODEL
      throw err
    }
    const imageUrl = typeof result.imageUrl === 'string' ? result.imageUrl.trim() : ''
    if (!imageUrl) throw new Error('Background generation returned no image')
    lastGeneratedPrompt.current = imageAsk
    patch({ background: appendPostcardBackgroundUrl(promptText, imageUrl) })
    setHistory(pushPostcardBackgroundAttempt(artifactId, { url: imageUrl, prompt: promptText }))
    return imageUrl
  }

  async function applyFields(mode: 'save' | 'test', snapshot: PostcardEditorFields = fields) {
    const title = snapshot.title.trim()
    const links = snapshot.links.trim()
    if (!title) throw new Error('Add a title')
    if (!links) throw new Error('Add at least one link')
    const coverUrl = await resolveBackgroundUrl(snapshot)
    const nextFields = {
      ...snapshot,
      title: snapshot.title.trim(),
      background: appendPostcardBackgroundUrl(snapshot.background, coverUrl),
    }
    const intent = buildPostcardEditorIntent(nextFields)
    const nextPrompt = replaceMakerIntent(initialPrompt, intent)
    updateGenerationActivity(artifactId, { status: 'Unfurling links…', provider: '', model: '' })
    const linkPreviews = await resolveSandLinkPreviews(links, statusText => {
      updateGenerationActivity(artifactId, { status: statusText })
    }).catch(() => undefined)
    const generatePayload = {
      prompt: nextPrompt,
      displayPrompt: nextPrompt,
      idempotencyKey: crypto.randomUUID(),
      recordConversation: false,
      persistPrompt: mode === 'save',
      publish: mode === 'save',
      designAuthority: false,
      ...(linkPreviews?.length ? { linkPreviews } : {}),
    }
    stashGenerationRetry({
      artifactId,
      endpoint: `/api/artifacts/${encodeURIComponent(artifactId)}/generate`,
      payload: generatePayload,
      title: title || artifactTitle || 'Postcard',
    })
    updateGenerationActivity(artifactId, {
      status: mode === 'save' ? 'Saving postcard…' : 'Testing postcard…',
    })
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
      setStatus(mode === 'save' ? 'Save stopped.' : 'Test stopped.')
      router.refresh()
      return result
    }
    if (!generation.ok) {
      const err = new Error(result.error || 'The postcard could not be updated') as Error & {
        code?: string
        attemptId?: string
      }
      err.code = typeof result.code === 'string' ? result.code : undefined
      err.attemptId = typeof result.attemptId === 'string' ? result.attemptId : undefined
      throw err
    }
    return result
  }

  async function savePostcard() {
    if (busy) return
    setWorking('save')
    setStatus('Saving postcard…')
    setErrorReport('')
    const previewHref = objectHref
      || (typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/')
    startGenerationActivity({
      artifactId,
      href: previewHref,
      status: 'Saving postcard…',
      title: fields.title.trim() || artifactTitle || 'Postcard',
    })
    try {
      const pending = readGenerationTestPending(artifactId)
      if (pending && pending.kind !== 'card') {
        const publish = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            publish: true,
            title: fields.title.trim(),
          }),
        })
        const published = await publish.json().catch(() => ({}))
        if (!publish.ok) throw new Error(published.error || 'Could not publish this version')
        const coverUrl = await resolveBackgroundUrl()
        const nextFields = {
          ...fields,
          title: fields.title.trim(),
          background: appendPostcardBackgroundUrl(fields.background, coverUrl),
        }
        const nextPrompt = replaceMakerIntent(initialPrompt, buildPostcardEditorIntent(nextFields))
        const save = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/prompt`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: nextPrompt }),
        })
        const saved = await save.json().catch(() => ({}))
        if (!save.ok) throw new Error(saved.error || 'Could not save this postcard')
        setSavedFields(nextFields)
      } else {
        const result = await applyFields('save')
        if (result && !result.revision && result.code === 'cancelled') return
        setSavedFields({
          ...fields,
          title: fields.title.trim(),
          background: appendPostcardBackgroundUrl(
            fields.background,
            extractPostcardBackgroundUrl(fields.background),
          ),
        })
      }
      clearEditorDraft('postcard-editor', artifactId)
      clearGenerationTestPending()
      clearGenerationActivity()
      setTestPending(false)
      setStatus('Version published.')
      router.refresh()
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Could not save this postcard'
      setStatus(message)
      setErrorReport([
        `WVRLD build error report — ${new Date().toISOString()}`,
        `status: ${message}`,
        `artifact: ${artifactId}`,
        `action: save postcard editor`,
        `page: ${window.location.href}`,
      ].join('\n'))
      finishGenerationActivity(artifactId, {
        error: message,
        errorCode: reason instanceof Error
          ? (reason as Error & { code?: string }).code
          : undefined,
        provider: reason instanceof Error
          ? (reason as Error & { provider?: string }).provider
          : undefined,
        model: reason instanceof Error
          ? (reason as Error & { model?: string }).model
          : undefined,
      })
      router.refresh()
    } finally {
      setWorking(null)
    }
  }

  async function testPostcard(snapshot: PostcardEditorFields = fields) {
    if (busy) return
    setWorking('test')
    window.dispatchEvent(new CustomEvent('sand:object-rebuild', { detail: { working: true } }))
    const previewHref = objectHref
      || (typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/')
    startGenerationActivity({
      artifactId,
      href: previewHref,
      status: 'Testing draft…',
      title: snapshot.title.trim() || artifactTitle || 'Postcard',
    })
    setStatus('Testing draft (not saved)…')
    setErrorReport('')
    try {
      const result = await applyFields('test', snapshot)
      if (!result?.revision) return
      const previousRevisionId = typeof result.previousRevisionId === 'string'
        ? result.previousRevisionId
        : ''
      if (previousRevisionId) {
        stashGenerationTestPending({
          kind: 'object',
          artifactId,
          draftPrompt: replaceMakerIntent(
            initialPrompt,
            buildPostcardEditorIntent(snapshot),
          ),
          previousRevisionId,
          previousTitle: typeof result.previousTitle === 'string'
            ? result.previousTitle
            : artifactTitle,
        })
      }
      setTestPending(true)
      setStatus(`Draft version ${result.revision?.revisionNumber || '—'} ready — Publish to go live, or Discard.`)
      finishGenerationActivity(artifactId, {
        title: result.title || snapshot.title.trim() || artifactTitle || 'Postcard',
        href: previewHref,
        testing: true,
        status: 'DRAFT VERSION READY • PUBLISH OR DISCARD?',
      })
      router.refresh()
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Could not test this postcard'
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
        `action: test postcard editor`,
        `page: ${window.location.href}`,
      ].filter(Boolean).join('\n'))
      finishGenerationActivity(artifactId, {
        error: message,
        errorCode,
        attemptId,
        provider: reason instanceof Error
          ? (reason as Error & { provider?: string }).provider
          : undefined,
        model: reason instanceof Error
          ? (reason as Error & { model?: string }).model
          : undefined,
      })
      router.refresh()
    } finally {
      setWorking(null)
      window.dispatchEvent(new CustomEvent('sand:object-rebuild', { detail: { working: false } }))
    }
  }

  async function applyHistoryCover(item: PostcardBackgroundAttempt) {
    if (busy) return
    const promptText = extractPostcardBackgroundPrompt(item.prompt)
    const nextBackground = appendPostcardBackgroundUrl(promptText, item.url)
    lastGeneratedPrompt.current = postcardBackgroundImageAsk(nextBackground) || promptText
    patch({ background: nextBackground })
    const currentHtml = workingHtml.current || initialHtml
    if (!currentHtml || !item.url) {
      setStatus('Background selected — Test to apply motion.')
      return
    }
    const swapped = replaceCoverImageInHtml(currentHtml, item.url)
    if (swapped === currentHtml) {
      setStatus('Using this background.')
      return
    }
    setWorking('test')
    setStatus('Swapping background…')
    try {
      const previousRevisionId = readGenerationTestPending(artifactId)?.previousRevisionId || ''
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: swapped, draft: true }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not swap this background')
      workingHtml.current = swapped
      const priorId = typeof result.previousRevisionId === 'string' && result.previousRevisionId
        ? result.previousRevisionId
        : previousRevisionId
      if (priorId) {
        stashGenerationTestPending({
          kind: 'object',
          artifactId,
          draftPrompt: replaceMakerIntent(
            initialPrompt,
            buildPostcardEditorIntent({ ...fields, background: nextBackground }),
          ),
          previousRevisionId: priorId,
          previousTitle: artifactTitle,
        })
      }
      setTestPending(true)
      setStatus('Background swapped — Save to publish, or add motion and Test.')
      router.refresh()
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : 'Could not swap this background')
    } finally {
      setWorking(null)
    }
  }

  function revertFields() {
    if (busy) return
    setWorking('revert')
    setFields(savedFields)
    clearEditorDraft('postcard-editor', artifactId)
    broadcastThemePreview(savedFields)
    setStatus('Reverted to the last saved postcard.')
    setWorking(null)
  }

  return (
    <aside className="zine-prompt-editor postcard-editor" aria-label="Postcard editor">
      <header>
        <span className="zine-prompt-file">EDITOR</span>
      </header>
      <div className="postcard-editor-body">
        <label className="postcard-editor-field">
          <span>Title</span>
          <input
            type="text"
            value={canEdit ? fields.title : savedFields.title}
            onChange={event => patch({ title: event.target.value })}
            readOnly={!canEdit}
            maxLength={80}
            spellCheck
            placeholder="Plant Intelligence"
            aria-label="Postcard title"
          />
        </label>
        <label className="postcard-editor-field">
          <span>Description</span>
          <span className="postcard-editor-count-wrap">
            <textarea
              value={canEdit ? fields.comment : savedFields.comment}
              onChange={event => patch({ comment: event.target.value.slice(0, POSTCARD_DESCRIPTION_MAX) })}
              readOnly={!canEdit}
              rows={7}
              maxLength={POSTCARD_DESCRIPTION_MAX}
              spellCheck
              aria-label="Postcard description"
            />
            <small className="postcard-editor-count" aria-live="polite">
              {POSTCARD_DESCRIPTION_MAX - (canEdit ? fields.comment : savedFields.comment).length}/{POSTCARD_DESCRIPTION_MAX}
            </small>
          </span>
        </label>
        <label className="postcard-editor-field">
          <span>Signature</span>
          <textarea
            value={canEdit ? fields.signature : savedFields.signature}
            onChange={event => patch({ signature: event.target.value.slice(0, SIGNATURE_MAX) })}
            readOnly={!canEdit}
            rows={4}
            maxLength={SIGNATURE_MAX}
            spellCheck
            aria-label="Postcard signature"
          />
          <small className="postcard-editor-hint">
            Pre-filled from Settings. Edit to change this postcard only.
          </small>
        </label>
        <label className="postcard-editor-field">
          <span>Links</span>
          <textarea
            className="is-links"
            value={canEdit ? fields.links : savedFields.links}
            onChange={event => patch({ links: event.target.value })}
            readOnly={!canEdit}
            rows={7}
            spellCheck={false}
            placeholder="One URL per line"
            aria-label="Postcard links"
          />
        </label>
        <div className="postcard-editor-field">
          <span>Background</span>
          <textarea
            value={canEdit ? fields.background : savedFields.background}
            onChange={event => patch({ background: event.target.value })}
            readOnly={!canEdit}
            rows={3}
            spellCheck
            placeholder="Image URL, or a prompt for the background only"
            aria-label="Postcard background"
          />
          {canEdit && (
            <div className="postcard-editor-background-tools">
              <PromptImageUploadButton
                multiple={false}
                label="Upload"
                disabled={busy}
                onUploaded={urls => {
                  if (!urls[0]) return
                  const promptText = extractPostcardBackgroundPrompt(fields.background)
                  patch({
                    background: promptText
                      ? appendPostcardBackgroundUrl(promptText, urls[0])
                      : urls[0],
                  })
                  setHistory(pushPostcardBackgroundAttempt(artifactId, {
                    url: urls[0],
                    prompt: promptText,
                  }))
                }}
                onError={message => setStatus(message)}
              />
              <small>
                {extractPostcardBackgroundPrompt(fields.background)
                  && extractPostcardBackgroundUrl(fields.background)
                  ? 'Prompt kept with the cover URL. Ken Burns is motion — it will not regenerate the photo.'
                  : isPostcardBackgroundUrl(fields.background)
                    ? 'This URL is the cover only.'
                    : fields.background.trim()
                      ? 'This prompt generates the background with FAL.AI — not type or layout.'
                      : 'Paste a URL, upload a photo, or describe the background for FAL.AI.'}
              </small>
            </div>
          )}
          {history.length > 0 && (
            <div className="postcard-editor-history" aria-label="Background attempts">
              {history.map(item => {
                const active = extractPostcardBackgroundUrl(fields.background) === item.url
                return (
                  <button
                    key={`${item.url}-${item.at}`}
                    type="button"
                    className={`postcard-editor-history-thumb${active ? ' is-active' : ''}`}
                    disabled={busy || !canEdit}
                    title={item.prompt || 'Use this background as a test'}
                    onClick={() => void applyHistoryCover(item)}
                  >
                    <img src={item.url} alt="" />
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <div className="postcard-editor-field postcard-editor-colors">
          <span>Colors</span>
          <div className="postcard-editor-color-list">
            <PostcardColorField
              label="Text"
              value={(canEdit ? fields : savedFields).textColor || ''}
              defaultHex={POSTCARD_DEFAULT_INK}
              disabled={busy || !canEdit}
              onChange={hex => patch({ textColor: hex })}
            />
            <PostcardColorField
              label="Headline"
              value={(canEdit ? fields : savedFields).titleColor || ''}
              defaultHex={(canEdit ? fields : savedFields).textColor || POSTCARD_DEFAULT_INK}
              disabled={busy || !canEdit}
              onChange={hex => patch({ titleColor: hex })}
            />
            <PostcardColorField
              label="Card"
              value={(canEdit ? fields : savedFields).cardColor || ''}
              defaultHex={POSTCARD_DEFAULT_CARD}
              disabled={busy || !canEdit}
              onChange={hex => patch({ cardColor: hex })}
            />
            <PostcardColorField
              label="Button"
              value={(canEdit ? fields : savedFields).buttonColor || ''}
              defaultHex={POSTCARD_DEFAULT_INK}
              disabled={busy || !canEdit}
              onChange={hex => patch({ buttonColor: hex })}
            />
          </div>
          <small className="postcard-editor-hint">
            Colors preview live on the card — no Test needed. Save to publish.
            Text ink drives every opacity step; Headline follows Text unless set.
          </small>
        </div>
      </div>
      <footer>
        {(status || errorReport || !canEdit) && (
          <small aria-live="polite">
            {status || (!canEdit ? 'Public postcard · only the maker can edit or test.' : '')}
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
              <button
                type="button"
                className="revert"
                disabled={busy || postcardEditorFieldsEqual(fields, savedFields)}
                onClick={revertFields}
                title="Restore the last saved title, description, links, and background"
              >
                {working === 'revert' ? 'Reverting…' : 'Revert'}
              </button>
            </div>
            <div className="zine-prompt-actions">
              <button
                type="button"
                className={`save${testPending ? ' is-test-pending' : ''}${working === 'save' ? ' is-saving' : ''}`}
                disabled={busy || !displayTitle || !fields.links.trim() || !dirty}
                onClick={() => void savePostcard()}
                title={testPending ? 'Save the Test preview' : 'Publish this postcard'}
              >
                {working === 'save' ? 'Saving…' : 'Save'}
              </button>
              <button
                type="button"
                className="test"
                disabled={busy || !displayTitle || !fields.links.trim()}
                onClick={() => void testPostcard()}
                title="Preview this postcard without publishing"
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
