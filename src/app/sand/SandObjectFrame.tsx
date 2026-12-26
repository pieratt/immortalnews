'use client'

import { useEffect, useRef } from 'react'
import { artifactRenderUrl } from '@/lib/artifactRender'

type LinkStat = {
  url: string
  likes: number
  saves: number
  clicks: number
  likedByMe?: boolean
  savedByMe?: boolean
}

type ArtifactReactions = {
  likes: number
  saves: number
  likedByMe: boolean
  savedByMe: boolean
}

const ARTIFACT_REACTED = 'sand:artifact-reacted'

/**
 * Object preview iframe plus the parent-side Like/Click/state API bridge.
 * The sandboxed document cannot fetch; it postMessages here instead.
 *
 * Physical ←/→ on the host always page the object while this frame is
 * mounted — no need to click into the iframe or a panel first. Opaque-origin
 * sandboxes never receive host keyboard from programmatic focus.
 */
export default function SandObjectFrame({
  artifactId,
  title,
  revisionId,
  draft = false,
  reactions,
}: {
  artifactId: string
  title: string
  revisionId: string
  /** When true, render currentRevision (Test draft) for the maker. */
  draft?: boolean
  /** Object-level Like / Save, painted onto in-document social controls. */
  reactions?: ArtifactReactions
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const confirmedReactions = useRef(reactions)

  useEffect(() => {
    let cancelled = false

    async function loadStats() {
      const response = await fetch(
        `/api/artifacts/${encodeURIComponent(artifactId)}/link-events`,
        { cache: 'no-store' },
      ).catch(() => null)
      if (!response?.ok || cancelled) return null
      const data = await response.json().catch(() => ({}))
      return Array.isArray(data.links) ? data.links as LinkStat[] : []
    }

    function postToFrame(message: Record<string, unknown>) {
      const frame = iframeRef.current?.contentWindow
      if (!frame) return
      frame.postMessage({ source: 'sand-link-bridge', artifactId, ...message }, '*')
    }

    async function pushStats() {
      const links = await loadStats()
      if (cancelled || !links) return
      postToFrame({ type: 'sand:link-stats', links })
    }

    async function pushState() {
      const response = await fetch(
        `/api/artifacts/${encodeURIComponent(artifactId)}/state`,
        { cache: 'no-store' },
      ).catch(() => null)
      if (!response?.ok || cancelled) return
      const result = await response.json().catch(() => ({}))
      postToFrame({
        type: 'sand:state-result',
        data: result.data && typeof result.data === 'object' ? result.data : {},
      })
    }

    function pushArtifactReactions(next: ArtifactReactions) {
      confirmedReactions.current = next
      postToFrame({ type: 'sand:artifact-reactions', ...next })
    }

    async function onMessage(event: MessageEvent) {
      const data = event.data
      if (!data || data.source !== 'sand-link-bridge') return
      if (data.artifactId !== artifactId) return
      // Sandboxed frames (no allow-same-origin) report origin "null" and
      // sometimes a window proxy that !== iframe.contentWindow.
      const fromFrame = event.source === iframeRef.current?.contentWindow
        || event.origin === 'null'
        || event.origin === window.location.origin
      if (!fromFrame) return

      if (data.type === 'sand:link-ready') {
        void pushStats()
        void pushState()
        if (reactions) pushArtifactReactions(reactions)
        return
      }

      if (data.type === 'sand:artifact-like' || data.type === 'sand:artifact-save') {
        const kind = data.type === 'sand:artifact-like' ? 'like' : 'save'
        const response = await fetch('/api/sand/reactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            target: 'artifact',
            artifactId,
            kind,
            on: data.on !== false,
          }),
        }).catch(() => null)
        if (!response) {
          if (kind === 'like' && confirmedReactions.current) {
            pushArtifactReactions(confirmedReactions.current)
          }
          return
        }
        if (response.status === 401 || response.status === 403) {
          window.dispatchEvent(new CustomEvent('sand:open-settings'))
          if (kind === 'like' && confirmedReactions.current) {
            pushArtifactReactions(confirmedReactions.current)
          }
          return
        }
        if (!response.ok) {
          if (kind === 'like' && confirmedReactions.current) {
            pushArtifactReactions(confirmedReactions.current)
          }
          return
        }
        const result = await response.json().catch(() => ({}))
        const next: ArtifactReactions = {
          likes: result.likes || 0,
          saves: result.saves || 0,
          likedByMe: Boolean(result.likedByMe),
          savedByMe: kind === 'save' ? data.on !== false : Boolean(result.savedByMe),
        }
        pushArtifactReactions(next)
        window.dispatchEvent(new CustomEvent(ARTIFACT_REACTED, {
          detail: { artifactId, source: 'frame', ...next },
        }))
        return
      }

      if (data.type === 'sand:state') {
        const op = typeof data.op === 'string' ? data.op : 'getAll'
        const requestId = typeof data.requestId === 'string' ? data.requestId : ''
        const response = await fetch(
          `/api/artifacts/${encodeURIComponent(artifactId)}/state`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              op,
              key: data.key,
              value: data.value,
              by: data.by,
            }),
          },
        ).catch(() => null)
        const result = await response?.json().catch(() => ({})) || {}
        postToFrame({
          type: 'sand:state-result',
          requestId,
          data: result.data && typeof result.data === 'object' ? result.data : {},
          value: result.value,
          error: response?.ok ? undefined : (result.error || 'State request failed'),
        })
        return
      }

      if (
        data.type === 'sand:link-like'
        || data.type === 'sand:link-save'
        || data.type === 'sand:link-click'
      ) {
        const kind = data.type === 'sand:link-like'
          ? 'like'
          : data.type === 'sand:link-save'
            ? 'save'
            : 'click'
        const url = typeof data.url === 'string' ? data.url : ''
        if (!url) return
        const response = await fetch(
          `/api/artifacts/${encodeURIComponent(artifactId)}/link-events`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              url,
              kind,
              ...((kind === 'like' || kind === 'save') ? { on: data.on !== false } : {}),
            }),
          },
        ).catch(() => null)
        if (!response) return
        const result = await response.json().catch(() => ({}))
        if (response.status === 401 || response.status === 403) {
          window.dispatchEvent(new CustomEvent('sand:open-settings'))
          return
        }
        if (!response.ok) return
        postToFrame({
          type: 'sand:link-stat',
          url: result.url || url,
          likes: result.likes || 0,
          saves: result.saves || 0,
          clicks: result.clicks || 0,
          likedByMe: Boolean(result.likedByMe),
          savedByMe: Boolean(result.savedByMe),
        })
      }
    }

    function onHostReacted(event: Event) {
      const detail = (event as CustomEvent<ArtifactReactions & {
        artifactId?: string
        source?: string
      }>).detail
      if (!detail || detail.artifactId !== artifactId || detail.source === 'frame') return
      pushArtifactReactions({
        likes: detail.likes || 0,
        saves: detail.saves || 0,
        likedByMe: Boolean(detail.likedByMe),
        savedByMe: Boolean(detail.savedByMe),
      })
    }

    window.addEventListener('message', onMessage)
    window.addEventListener(ARTIFACT_REACTED, onHostReacted)
    void pushStats()
    void pushState()
    if (reactions) pushArtifactReactions(reactions)
    return () => {
      cancelled = true
      window.removeEventListener('message', onMessage)
      window.removeEventListener(ARTIFACT_REACTED, onHostReacted)
    }
  }, [artifactId, reactions?.likes, reactions?.saves, reactions?.likedByMe, reactions?.savedByMe])

  useEffect(() => {
    function onRenamed(event: Event) {
      const detail = (event as CustomEvent<{
        artifactId?: string
        title?: string
        revisionId?: string
      }>).detail
      if (!detail || detail.artifactId !== artifactId) return
      const frame = iframeRef.current
      if (!frame) return
      // New revision (title rewritten in HTML) — reload the frame.
      if (detail.revisionId && detail.revisionId !== revisionId) {
        frame.src = artifactRenderUrl(artifactId, detail.revisionId)
        return
      }
      // Fallback: patch the live document header if the iframe is same-tab ready.
      try {
        const doc = frame.contentDocument
        if (!doc || !detail.title) return
        const heading = doc.querySelector('.surf-title, h1')
        if (heading) heading.textContent = detail.title
        doc.title = detail.title
      } catch {
        /* sandboxed — reload via refresh path instead */
      }
    }
    window.addEventListener('sand:artifact-renamed', onRenamed)
    return () => window.removeEventListener('sand:artifact-renamed', onRenamed)
  }, [artifactId, revisionId])

  useEffect(() => {
    function isEditableKeyTarget(target: EventTarget | null) {
      if (!(target instanceof HTMLElement)) return false
      if (target.isContentEditable) return true
      const tag = target.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
      // Prompt editor / code mirrors mount nested editables.
      return Boolean(
        target.closest('textarea, input, select, [contenteditable="true"], [role="textbox"], .cm-editor, .ProseMirror'),
      )
    }

    function onHostKey(event: KeyboardEvent) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      // Never steal caret movement from the prompt editor, chat composer, etc.
      if (isEditableKeyTarget(event.target) || isEditableKeyTarget(document.activeElement)) {
        return
      }
      // Object paging while the Surf is open and focus is not in a text field.
      const win = iframeRef.current?.contentWindow
      if (!win) return
      event.preventDefault()
      event.stopPropagation()
      win.postMessage({
        source: 'sand-link-bridge',
        artifactId,
        type: 'sand:page-nav',
        delta: event.key === 'ArrowLeft' ? -1 : 1,
      }, '*')
    }

    window.addEventListener('keydown', onHostKey, true)
    return () => window.removeEventListener('keydown', onHostKey, true)
  }, [artifactId])

  return (
    <iframe
      ref={iframeRef}
      title={title}
      tabIndex={-1}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-presentation"
      scrolling="yes"
      src={artifactRenderUrl(artifactId, revisionId, { draft })}
    />
  )
}
