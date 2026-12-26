'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { ArtifactPostType } from '@/lib/artifactTypes'
import ArtifactTypeIcon from './ArtifactTypeIcon'
import ObjectVersionMenu, { type ObjectVersionItem } from './ObjectVersionMenu'
import PaneHeader from './PaneHeader'
import ShareButton from './ShareButton'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'

type PaneKey = 'object' | 'side'
type RightMode = 'chat' | 'editor' | 'prompt' | 'html'
type ExpandedPane = null | 'object' | 'side'

const WEIGHTS_STORAGE_KEY = 'sand-workspace-weights-v6'
/** Object leads; right rail (chat ↔ prompt/html) gets enough width to breathe. */
const DEFAULT_WEIGHTS: Record<PaneKey, number> = { object: 56, side: 44 }
const MIN_WEIGHT = 0.35

/** Copy / duplicate — two stacked squares, back one dotted. */
function RepromptIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect
        x="3.5"
        y="3.5"
        width="11"
        height="11"
        rx="1.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeDasharray="2.2 2"
      />
      <rect
        x="9.5"
        y="9.5"
        width="11"
        height="11"
        rx="1.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
      />
    </svg>
  )
}

function readStoredWeights(): Record<PaneKey, number> {
  try {
    const raw = localStorage.getItem(WEIGHTS_STORAGE_KEY)
    if (!raw) return DEFAULT_WEIGHTS
    const parsed = JSON.parse(raw)
    const next = { ...DEFAULT_WEIGHTS }
    for (const key of ['object', 'side'] as PaneKey[]) {
      const value = Number(parsed?.[key])
      if (Number.isFinite(value) && value >= MIN_WEIGHT) next[key] = value
    }
    return next
  } catch {
    return DEFAULT_WEIGHTS
  }
}

function resolveInitialMode(
  prompt: ReactNode | undefined,
  html: ReactNode | undefined,
  editor: ReactNode | undefined,
  initialSideMode?: RightMode | null,
  allowChat = true,
): RightMode {
  if (initialSideMode === 'editor' && editor) return 'editor'
  if (initialSideMode === 'html' && html) return 'html'
  if (initialSideMode === 'prompt' && prompt) return 'prompt'
  if (initialSideMode === 'chat' && allowChat) return 'chat'
  if (initialSideMode === 'editor' && prompt) return 'prompt'
  if (initialSideMode === 'html' && prompt) return 'prompt'
  if (initialSideMode === 'prompt' && html) return 'html'
  if (allowChat) return 'chat'
  if (editor) return 'editor'
  return prompt ? 'prompt' : 'html'
}

/**
 * Object is the center stage. Chat / Editor / Prompt / HTML share one right-hand rail;
 * each pane owns its own header via PaneHeader (identity · actions · window).
 * Expand toggles in place; × always closes the pane.
 *
 * Column widths are adjustable via a drag handle on the right pane's left
 * edge. Widths persist; double-click resets to the default 65/35 split.
 */
export default function ObjectWorkspace({
  chat,
  object,
  editor,
  prompt,
  html,
  allowChat = true,
  initialSideMode = null,
  shareUrl,
  shareTitle,
  artifactId,
  artifactTitle,
  artifactType,
  actingAsProfileId,
  chatReactions,
  objectReactions,
  objectByline,
  versions,
}: {
  chat: ReactNode
  object: ReactNode
  editor?: ReactNode
  prompt?: ReactNode
  html?: ReactNode
  /** Cover editing has no cover-scoped chat; hide the main-object Chat tab. */
  allowChat?: boolean
  /** Deep-link selection for Chat / Editor / Prompt / HTML in the shared right rail. */
  initialSideMode?: RightMode | null
  shareUrl?: string
  shareTitle?: string
  /** When set, shows Reprompt (same as former Resand) in the object chrome. */
  artifactId?: string
  artifactTitle?: string
  /** Object type mark — shown top-left in full-pane view. */
  artifactType?: ArtifactPostType | string | null
  actingAsProfileId?: number
  /** Heart + star pairs for the chat and object control rows — one element
      each, since reusing a single node across panes trips React's dev
      unkeyed-children warning after RSC serialization. */
  chatReactions?: ReactNode
  objectReactions?: ReactNode
  /** Avatar-only maker link, leading the object identity zone. */
  objectByline?: ReactNode
  /** Maker-only version browser data for the object chrome. */
  versions?: {
    revisions: ObjectVersionItem[]
    currentRevisionId: string
    publishedRevisionId: string
  }
}) {
  const hasEditRail = Boolean(editor || prompt || html)
  const [objectOpen, setObjectOpen] = useState(true)
  // Left-nav / object deep-links open the object alone. The right rail only
  // starts open when the URL asked for Chat / Editor / Prompt / HTML (`panel` / `edit`).
  const [sideOpen, setSideOpen] = useState(() => Boolean(initialSideMode))
  const [rightMode, setRightMode] = useState<RightMode>(() =>
    resolveInitialMode(prompt, html, editor, initialSideMode, allowChat),
  )
  const [expanded, setExpanded] = useState<ExpandedPane>(null)
  const [rebuildWorking, setRebuildWorking] = useState(false)
  const [reprompting, setReprompting] = useState(false)
  const [weights, setWeights] = useState<Record<PaneKey, number>>(DEFAULT_WEIGHTS)
  const [resizing, setResizing] = useState(false)
  const sectionRef = useRef<HTMLElement | null>(null)
  const weightsRef = useRef(weights)
  weightsRef.current = weights

  useEffect(() => {
    setWeights(readStoredWeights())
  }, [])

  useEffect(() => {
    if (!initialSideMode || !hasEditRail) return
    const next = resolveInitialMode(prompt, html, editor, initialSideMode, allowChat)
    setObjectOpen(true)
    setSideOpen(true)
    setRightMode(next)
    setExpanded(null)
  }, [initialSideMode, hasEditRail, prompt, html, editor, allowChat])

  useEffect(() => {
    const openObject = () => {
      // Reveal the object stage without forcing the chat/prompt rail open.
      setObjectOpen(true)
      setExpanded(null)
      setRightMode(mode => {
        if (mode === 'editor' && !editor) return prompt ? 'prompt' : html ? 'html' : 'chat'
        if (mode === 'prompt' && !prompt) return editor ? 'editor' : html ? 'html' : 'chat'
        if (mode === 'html' && !html) return editor ? 'editor' : prompt ? 'prompt' : 'chat'
        if (mode === 'chat' && !allowChat) return editor ? 'editor' : prompt ? 'prompt' : 'html'
        return mode
      })
    }
    window.addEventListener('sand:open-object', openObject)
    return () => window.removeEventListener('sand:open-object', openObject)
  }, [prompt, html, editor, allowChat])

  useEffect(() => {
    const updateRebuild = (event: Event) => {
      setRebuildWorking(Boolean((event as CustomEvent<{ working?: boolean }>).detail?.working))
    }
    window.addEventListener('sand:object-rebuild', updateRebuild)
    return () => window.removeEventListener('sand:object-rebuild', updateRebuild)
  }, [])

  // Edit panes may disappear after navigation; never leave the rail on a missing tab.
  useEffect(() => {
    if (rightMode === 'editor' && !editor) setRightMode(prompt ? 'prompt' : html ? 'html' : 'chat')
    if (rightMode === 'prompt' && !prompt) setRightMode(editor ? 'editor' : html ? 'html' : 'chat')
    if (rightMode === 'html' && !html) setRightMode(editor ? 'editor' : prompt ? 'prompt' : 'chat')
    if (rightMode === 'chat' && !allowChat) setRightMode(editor ? 'editor' : prompt ? 'prompt' : 'html')
  }, [prompt, html, editor, rightMode, allowChat])

  function closeSide() {
    // Dismiss the right rail; object keeps the stage.
    if (!objectOpen) return
    setExpanded(null)
    setSideOpen(false)
  }

  function openSide(mode: RightMode) {
    if (mode === 'chat' && !allowChat) return
    if (mode === 'editor' && !editor) return
    if (mode === 'prompt' && !prompt) return
    if (mode === 'html' && !html) return
    setRightMode(mode)
    setSideOpen(true)
    if (expanded === 'object') setExpanded(null)
  }

  async function reprompt() {
    if (!artifactId || reprompting || rebuildWorking) return
    setReprompting(true)
    try {
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/resand`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actingAsProfileId }),
      })
      const result = await response.json().catch(() => ({}))
      if (response.status === 401 || response.status === 403) {
        throw new Error(result.error || 'Sign in with an invited email to reprompt')
      }
      if (!response.ok) throw new Error(result.error || 'Could not reprompt this object')
      const next = result.artifact
      if (!next?.userProfile?.slug || !next?.slug) {
        throw new Error('Reprompt succeeded but the new conversation is missing')
      }
      const objectQuery = next.type && next.type !== 'text' ? '?object=1' : ''
      window.location.href = `${WWWISH_PREFIX}/${next.userProfile.slug}/${next.slug}${objectQuery}`
    } catch (reason) {
      window.alert(reason instanceof Error ? reason.message : 'Could not reprompt this object')
      setReprompting(false)
    }
  }

  function toggleExpandObject() {
    if (expanded === 'object') {
      setExpanded(null)
      setObjectOpen(true)
      setSideOpen(true)
      // Preserve rightMode — collapsing must not reset Chat/Prompt/HTML.
      return
    }
    setExpanded('object')
    setObjectOpen(true)
  }

  const showObject = objectOpen && expanded !== 'side'
  const showSide = sideOpen && expanded !== 'object'
  const visiblePanes: PaneKey[] = []
  if (showObject) visiblePanes.push('object')
  if (showSide) visiblePanes.push('side')

  function persistWeights() {
    try {
      localStorage.setItem(WEIGHTS_STORAGE_KEY, JSON.stringify(weightsRef.current))
    } catch { /* private mode etc. — widths just won't persist */ }
  }

  function startResize(event: React.PointerEvent, left: PaneKey, right: PaneKey) {
    const section = sectionRef.current
    if (!section) return
    event.preventDefault()
    const startX = event.clientX
    const start = { ...weightsRef.current }
    const total = visiblePanes.reduce((sum, key) => sum + start[key], 0)
    const width = section.getBoundingClientRect().width || 1
    const pair = start[left] + start[right]
    let latest = start
    setResizing(true)

    const move = (moveEvent: PointerEvent) => {
      const deltaWeight = ((moveEvent.clientX - startX) / width) * total
      const nextLeft = Math.min(
        Math.max(start[left] + deltaWeight, MIN_WEIGHT),
        pair - MIN_WEIGHT,
      )
      latest = { ...start, [left]: nextLeft, [right]: pair - nextLeft }
      setWeights(latest)
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      setResizing(false)
      weightsRef.current = latest
      persistWeights()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }

  function resetResize(left: PaneKey, right: PaneKey) {
    const start = weightsRef.current
    const pair = start[left] + start[right]
    const defaultPair = DEFAULT_WEIGHTS[left] + DEFAULT_WEIGHTS[right]
    const nextLeft = (DEFAULT_WEIGHTS[left] / defaultPair) * pair
    const next = { ...start, [left]: nextLeft, [right]: pair - nextLeft }
    setWeights(next)
    weightsRef.current = next
    persistWeights()
  }

  const gridTemplateColumns = visiblePanes
    .map(key => `minmax(120px, ${weights[key]}fr)`)
    .join(' ')

  function resizer(left: PaneKey, right: PaneKey) {
    return (
      <div
        className="object-workspace-resizer"
        role="separator"
        aria-orientation="vertical"
        title="Drag to resize · double-click to reset"
        onPointerDown={event => startResize(event, left, right)}
        onDoubleClick={() => resetResize(left, right)}
      />
    )
  }

  const chatVisible = allowChat && (!objectOpen || rightMode === 'chat')
  const editVisible = Boolean(objectOpen && hasEditRail && (rightMode === 'editor' || rightMode === 'prompt' || rightMode === 'html'))
  const editorVisible = Boolean(objectOpen && editor && rightMode === 'editor')
  const promptVisible = Boolean(objectOpen && prompt && rightMode === 'prompt')
  const htmlVisible = Boolean(objectOpen && html && rightMode === 'html')
  const sideExpanded = expanded === 'side'
  const objectExpanded = expanded === 'object'
  const ownsShare = Boolean(shareUrl)
  const shareOnObject = ownsShare && objectOpen
  const shareOnSide = ownsShare && !objectOpen
  // Close the right rail → object + left nav only (Chat / Editor / Prompt / HTML).
  const sideCanClose = objectOpen

  const sideModeTabs = (
    <span className="object-workspace-rail-tabs" role="tablist" aria-label="Right panel">
      {allowChat && (
        <button
          type="button"
          role="tab"
          className={`object-workspace-chrome-action${chatVisible && sideOpen ? ' active' : ''}`}
          aria-selected={chatVisible && sideOpen}
          disabled={rebuildWorking}
          title="Open chat"
          onClick={() => openSide('chat')}
        >
          Chat
        </button>
      )}
      {editor && (
        <button
          type="button"
          role="tab"
          className={`object-workspace-chrome-action${editorVisible ? ' active' : ''}`}
          aria-selected={editorVisible}
          disabled={rebuildWorking}
          title="Edit postcard"
          onClick={() => openSide('editor')}
        >
          {rebuildWorking && rightMode === 'editor' ? '…' : 'Editor'}
        </button>
      )}
      {prompt && (
        <button
          type="button"
          role="tab"
          className={`object-workspace-chrome-action${promptVisible ? ' active' : ''}`}
          aria-selected={promptVisible}
          disabled={rebuildWorking}
          title="Edit prompt"
          onClick={() => openSide('prompt')}
        >
          {rebuildWorking && rightMode === 'prompt' ? '…' : 'Prompt'}
        </button>
      )}
      {html && (
        <button
          type="button"
          role="tab"
          className={`object-workspace-chrome-action${htmlVisible ? ' active' : ''}`}
          aria-selected={htmlVisible}
          disabled={rebuildWorking}
          title="Edit HTML"
          onClick={() => openSide('html')}
        >
          HTML
        </button>
      )}
    </span>
  )

  const versionMenu = artifactId && versions && versions.revisions.length > 0 ? (
    <ObjectVersionMenu
      artifactId={artifactId}
      revisions={versions.revisions}
      currentRevisionId={versions.currentRevisionId}
      publishedRevisionId={versions.publishedRevisionId}
      disabled={reprompting || rebuildWorking}
    />
  ) : null

  // Full-pane: avatar → type mark → title while the left nav is hidden; × sits
  // far right (after HTML) via PaneHeader onClose.
  const objectIdentity = (
    objectExpanded
    || objectByline
    || artifactTitle
    || versionMenu
  ) ? (
    <>
      {objectByline}
      {objectExpanded && artifactType ? (
        <span className="object-workspace-type-mark" title={artifactTitle || undefined}>
          <ArtifactTypeIcon type={artifactType} />
        </span>
      ) : null}
      {artifactTitle ? (
        <span className="sand-pane-header-title" title={artifactTitle}>{artifactTitle}</span>
      ) : null}
      {versionMenu}
    </>
  ) : undefined

  /** Like / save / share / reprompt — always sit left of CHAT/EDITOR/PROMPT/HTML. */
  const iconCluster = (reactions: ReactNode | undefined, includeShare: boolean) => {
    const hasIcons = Boolean(reactions || artifactId || includeShare)
    if (!hasIcons) return null
    return (
      <span className="object-workspace-icon-cluster">
        {reactions}
        {includeShare && (
          <ShareButton
            url={shareUrl}
            title={shareTitle}
            className="object-workspace-chrome-action object-workspace-icon-action"
            icon
            sendArtifactId={artifactId}
          />
        )}
        {artifactId && (
          <button
            type="button"
            className="object-workspace-chrome-action object-workspace-icon-action"
            disabled={reprompting || rebuildWorking}
            title={artifactTitle
              ? `Duplicate this object into your chat as “Re: ${artifactTitle.replace(/^Re:\s*/i, '')}”`
              : 'Duplicate this object into your chat'}
            aria-label="Reprompt"
            onClick={() => void reprompt()}
          >
            {reprompting ? '…' : <RepromptIcon />}
          </button>
        )}
      </span>
    )
  }

  // Prefer object reactions when the object is on stage; chat-solo uses chat.
  const activeIconCluster = objectOpen
    ? iconCluster(objectReactions, shareOnObject)
    : iconCluster(chatReactions, shareOnSide)

  /** Icons + Chat/Editor/Prompt/HTML — one chrome group, right-tucked via actions. */
  const railChrome = (icons: ReactNode | null | undefined) => {
    if (!icons && !hasEditRail) return undefined
    return (
      <span className="object-workspace-rail-chrome">
        {icons}
        {hasEditRail ? sideModeTabs : null}
      </span>
    )
  }

  // Tools live in the actions slot so they sit in the top-right (not the
  // identity/left side of the rail). Object-only / expanded: object header.
  // Split: side header. Chat-solo: side header.
  const toolsOnObject = showObject && (!showSide || objectExpanded)
  const toolsOnSide = showSide && !objectExpanded
  const objectHeaderActions = toolsOnObject
    ? railChrome(activeIconCluster)
    : undefined
  const sideHeaderActions = toolsOnSide
    ? railChrome(activeIconCluster)
    : undefined

  return (
    <section
      ref={sectionRef}
      className={`object-workspace panels-${visiblePanes.length}${!objectOpen ? ' is-chat-solo' : ''}${expanded ? ' is-expanded' : ''}${objectExpanded ? ' is-expanded-object' : ''}${sideExpanded ? ' is-expanded-side' : ''}${resizing ? ' is-resizing' : ''}`}
      aria-label="Object workspace"
      style={{ gridTemplateColumns } as CSSProperties}
    >
      {showObject && (
        <div className="object-workspace-pane object-workspace-object">
          <PaneHeader
            aria-label="object panel controls"
            identity={objectIdentity}
            actions={objectHeaderActions}
            expanded={objectExpanded}
            onExpand={objectExpanded ? undefined : toggleExpandObject}
            onClose={objectExpanded ? toggleExpandObject : undefined}
            expandLabel="Expand object view"
            restoreLabel="Restore object and chat panels"
            closeLabel="Exit full object view"
          />
          {object}
        </div>
      )}

      {showSide && (
        <div
          className={`object-workspace-pane object-workspace-side${chatVisible ? ' is-showing-chat' : ''}${editVisible ? ' is-showing-prompt' : ''}`}
        >
          {showObject && resizer('object', 'side')}
          <PaneHeader
            aria-label={
              editorVisible
                ? 'editor panel controls'
                : promptVisible
                  ? 'prompt panel controls'
                  : htmlVisible
                    ? 'HTML panel controls'
                    : 'chat panel controls'
            }
            actions={sideHeaderActions}
            onClose={sideCanClose ? closeSide : undefined}
            closeLabel={
              editorVisible
                ? 'Close editor panel'
                : promptVisible
                  ? 'Close prompt panel'
                  : htmlVisible
                    ? 'Close HTML panel'
                    : 'Close chat panel'
            }
          />
          <div className="object-workspace-chat" hidden={!chatVisible}>
            {chat}
          </div>
          {/* Keep edit panes mounted while the side pane is open so Editor/Prompt/HTML
              drafts are not destroyed by Chat ↔ Editor ↔ Prompt ↔ HTML tab switches. */}
          {hasEditRail && (
            <div className="object-workspace-prompt" hidden={!editVisible}>
              <div className="object-edit-rail object-edit-rail-bare">
                {editor && (
                  <div className="object-edit-rail-pane" hidden={!editorVisible}>
                    {editor}
                  </div>
                )}
                {prompt && (
                  <div className="object-edit-rail-pane" hidden={!promptVisible}>
                    {prompt}
                  </div>
                )}
                {html && (
                  <div className="object-edit-rail-pane" hidden={!htmlVisible}>
                    {html}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
