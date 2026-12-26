'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { signOut } from 'next-auth/react'
import SignInModal from '@/components/SignInModal'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'
import {
  DEFAULT_AESTHETIC,
  normalizeAesthetic,
  type MakerAesthetic,
} from '@/lib/makerAesthetic'
import MakerPersonalityChat from '@/components/things/MakerPersonalityChat'
import AIProviderSettings from '@/components/ai/AIProviderSettings'
import {
  finishGenerationActivity,
  startGenerationActivity,
  updateGenerationActivity,
} from '@/lib/generationActivity'

type Revision = {
  id: string
  revisionNumber: number
  source: string
  createdAt: string
}

type Message = {
  id: string
  role: 'user' | 'assistant'
  content: string
  provider: string | null
  model: string | null
  revisionId: string | null
  createdAt: string
}

type Artifact = {
  id: string
  title: string
  slug: string
  type: string
  description: string | null
  visibility: 'public' | 'unlisted' | 'private'
  currentRevisionId: string | null
  publishedRevisionId: string | null
  updatedAt: string
  messageCount?: number
  userProfile: { username: string; slug: string }
  currentRevision: Revision | null
  publishedRevision?: Revision | null
  revisions?: Revision[]
  conversation?: { id: string; messages: Message[] } | null
}

type Provider = 'anthropic' | 'openai'

const MODEL_DEFAULTS: Record<Provider, string> = {
  anthropic: 'claude-sonnet-4-6',
  openai: 'gpt-4.1-mini',
}

const EMBED_FRAME_ORIGINS = 'https://cdn.iframe.ly https://cdn.iframely.com https://iframe.ly https://if-cdn.com https://iframely.net https://www.youtube-nocookie.com https://www.youtube.com https://open.spotify.com https://player.vimeo.com https://platform.twitter.com https://w.soundcloud.com'

function sandboxedDocument(source: string) {
  const policy = `default-src 'none'; img-src data: blob: https:; media-src data: blob: https:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; connect-src 'none'; frame-src ${EMBED_FRAME_ORIGINS}; object-src 'none'; base-uri 'none'; form-action 'none'`
  const guard = `<meta http-equiv="Content-Security-Policy" content="${policy}">`
  if (/<head[\s>]/i.test(source)) {
    return source.replace(/<head([^>]*)>/i, `<head$1>${guard}`)
  }
  return `${guard}${source}`
}

function urlsInMessage(content: string) {
  const matches = content.match(/https?:\/\/[^\s"'<>\\]+/g) || []
  return [...new Set(matches.map(url => url.replace(/[),.;]+$/, '')))]
}

export default function ArtifactStudio({
  initialArtifactId,
  initialChatOpen = false,
  initialPrompt = '',
}: {
  initialArtifactId?: string
  initialChatOpen?: boolean
  initialPrompt?: string
}) {
  const [artifacts, setArtifacts] = useState<Artifact[]>([])
  const [artifact, setArtifact] = useState<Artifact | null>(null)
  const [source, setSource] = useState('')
  const sourceRef = useRef('')
  const [dirty, setDirty] = useState(false)
  const [loading, setLoading] = useState(true)
  const [working, setWorking] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [failedAttemptId, setFailedAttemptId] = useState('')
  const [mode, setMode] = useState<'preview' | 'source'>('preview')
  const [prompt, setPrompt] = useState(initialPrompt)
  const [provider, setProvider] = useState<Provider>('anthropic')
  const [model, setModel] = useState(MODEL_DEFAULTS.anthropic)
  const [aiReady, setAiReady] = useState(false)
  const [leftOpen, setLeftOpen] = useState(true)
  const [chatOpen, setChatOpen] = useState(initialChatOpen)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [signInOpen, setSignInOpen] = useState(false)
  const [anonymous, setAnonymous] = useState(true)
  const [userName, setUserName] = useState('Maker')
  const [userEmail, setUserEmail] = useState('')
  const [userHandle, setUserHandle] = useState('')
  const [aesthetic, setAesthetic] = useState<MakerAesthetic>(DEFAULT_AESTHETIC)
  const handleAIReadyChange = useCallback((next: {
    ready: boolean
    provider: Provider
    model: string
  }) => {
    setAiReady(next.ready)
    setProvider(next.provider)
    setModel(next.model)
  }, [])

  const updateSource = useCallback((next: string, isDirty: boolean) => {
    sourceRef.current = next
    setSource(next)
    setDirty(isDirty)
  }, [])

  const loadArtifact = useCallback(async (id: string) => {
    setLoading(true)
    setError('')
    setFailedAttemptId('')
    const response = await fetch(`/api/artifacts/${id}`)
    const data = await response.json()
    if (!response.ok) {
      setError(data.error || 'Could not load this thing')
      setLoading(false)
      return
    }
    setArtifact(data.artifact)
    updateSource(data.artifact.currentRevision?.source || '', false)
    setLoading(false)
  }, [updateSource])

  const loadArtifacts = useCallback(async () => {
    setLoading(true)
    const response = await fetch('/api/artifacts')
    const data = await response.json()
    if (!response.ok) {
      setError(data.error || 'Could not load your things')
      setLoading(false)
      return
    }
    setArtifacts(data.artifacts)
    const initial = data.artifacts.find((item: Artifact) => item.id === initialArtifactId) || data.artifacts[0]
    if (initial) {
      await loadArtifact(initial.id)
    } else {
      setLoading(false)
    }
  }, [initialArtifactId, loadArtifact])

  useEffect(() => {
    async function startMakerSession() {
      const response = await fetch('/api/artifacts/session', { method: 'POST' })
      const data = await response.json().catch(() => ({}))
      if (response.status === 403 && data.code === 'invite_required') {
        setError(data.error || 'Wvrld is invite-only. Sign in with an invited email to create or publish.')
        setLoading(false)
        return
      }
      if (!response.ok) {
        setError(data.error || 'Could not start a maker session')
        setLoading(false)
        return
      }
      const maker = data
      setAnonymous(Boolean(maker.anonymous))
      if (!localStorage.getItem('wvrld-maker-settings')) {
        if (typeof maker.name === 'string' && maker.name.trim()) setUserName(maker.name)
        if (typeof maker.email === 'string') setUserEmail(maker.email)
      }
      if (typeof maker.handle === 'string' && maker.handle) setUserHandle(maker.handle)
      if (maker.aesthetic) setAesthetic(normalizeAesthetic(maker.aesthetic))
      await loadArtifacts()
    }
    void startMakerSession()
  }, [loadArtifacts])

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('wvrld-maker-settings') || '{}')
      if (typeof stored.name === 'string' && stored.name.trim()) setUserName(stored.name)
      if (typeof stored.email === 'string') setUserEmail(stored.email)
    } catch {}
  }, [])

  async function saveSettings() {
    const name = userName.trim() || 'Maker'
    setUserName(name)
    localStorage.setItem('wvrld-maker-settings', JSON.stringify({
      name,
      email: userEmail.trim(),
    }))
    const response = await fetch('/api/artifacts/session', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, aesthetic }),
    })
    if (response.ok) {
      const data = await response.json()
      if (data.aesthetic) setAesthetic(normalizeAesthetic(data.aesthetic))
    }
    setSettingsOpen(false)
  }

  const saveSource = useCallback(async () => {
    if (!artifact || !sourceRef.current) return null
    const savingSource = sourceRef.current
    setStatus('Saving…')
    const response = await fetch(`/api/artifacts/${artifact.id}/revisions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: savingSource }),
    })
    const data = await response.json()
    if (!response.ok) {
      setError(data.error || 'Could not save')
      setStatus('')
      return null
    }
    setArtifact(current => current ? {
      ...current,
      currentRevisionId: data.revision.id,
      currentRevision: data.revision,
      revisions: [data.revision, ...(current.revisions || [])],
    } : current)
    if (sourceRef.current === savingSource) setDirty(false)
    setStatus(`Saved revision ${data.revision.revisionNumber}`)
    return data.revision as Revision
  }, [artifact])

  useEffect(() => {
    if (!dirty || !artifact || working) return
    const timer = window.setTimeout(() => void saveSource(), 1400)
    return () => window.clearTimeout(timer)
  }, [artifact, dirty, saveSource, source, working])

  async function createArtifact() {
    setWorking(true)
    setError('')
    const response = await fetch('/api/artifacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Untitled thing' }),
    })
    const data = await response.json()
    setWorking(false)
    if (!response.ok) {
      setError(data.error || 'Could not create a thing')
      return
    }
    setArtifacts(current => [{ ...data.artifact, messageCount: 0 }, ...current])
    await loadArtifact(data.artifact.id)
  }

  async function patchArtifact(patch: Record<string, unknown>) {
    if (!artifact) return null
    const response = await fetch(`/api/artifacts/${artifact.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    const data = await response.json()
    if (!response.ok) {
      setError(data.error || 'Could not update this thing')
      return null
    }
    setArtifact(data.artifact)
    setArtifacts(current => current.map(item => item.id === data.artifact.id
      ? { ...data.artifact, messageCount: item.messageCount }
      : item))
    return data.artifact as Artifact
  }

  async function publish() {
    if (!artifact) return
    setWorking(true)
    setError('')
    const revision = dirty ? await saveSource() : artifact.currentRevision
    if (dirty && !revision) {
      setWorking(false)
      return
    }
    const updated = await patchArtifact({
      currentRevisionId: revision?.id || artifact.currentRevisionId,
      publish: true,
    })
    if (updated) setStatus('Published')
    setWorking(false)
  }

  async function revert(revision: Revision) {
    if (!artifact || revision.id === artifact.currentRevisionId) return
    setWorking(true)
    const updated = await patchArtifact({ currentRevisionId: revision.id })
    if (updated) {
      updateSource(revision.source, false)
      setStatus(`Restored revision ${revision.revisionNumber}`)
    }
    setWorking(false)
  }

  async function generate() {
    if (!artifact || !prompt.trim() || !aiReady) return
    setWorking(true)
    setError('')
    setFailedAttemptId('')
    setStatus('Making…')
    startGenerationActivity({
      artifactId: artifact.id,
      href: window.location.href,
      title: artifact.title,
      status: dirty ? 'Saving current revision…' : 'Preparing build…',
    })
    if (dirty) {
      const saved = await saveSource()
      if (!saved) {
        finishGenerationActivity(artifact.id, { error: 'Could not save the current revision' })
        setWorking(false)
        return
      }
    }
    updateGenerationActivity(artifact.id, { status: 'Generating object…' })
    const response = await fetch(`/api/artifacts/${artifact.id}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, idempotencyKey: crypto.randomUUID() }),
    })
    const data = await response.json()
    if (!response.ok) {
      const message = data.error || 'Generation failed'
      setError(message)
      finishGenerationActivity(artifact.id, { error: message })
      if (typeof data.attemptId === 'string') setFailedAttemptId(data.attemptId)
      setStatus('')
      setWorking(false)
      return
    }
    setPrompt('')
    await loadArtifact(artifact.id)
    setArtifacts(current => {
      const changed = current.find(item => item.id === artifact.id)
      if (!changed) return current
      return [
        {
          ...changed,
          title: data.title || changed.title,
          messageCount: (changed.messageCount || 0) + 2,
          updatedAt: new Date().toISOString(),
        },
        ...current.filter(item => item.id !== artifact.id),
      ]
    })
    setStatus(`Made revision ${data.revision.revisionNumber}`)
    finishGenerationActivity(artifact.id, {
      title: data.title || artifact.title,
      href: window.location.href,
    })
    setMode('preview')
    setWorking(false)
  }

  async function retryGeneration() {
    if (!artifact || !failedAttemptId || working) return
    setWorking(true)
    setError('')
    startGenerationActivity({
      artifactId: artifact.id,
      href: window.location.href,
      title: artifact.title,
      status: 'Restarting build…',
    })
    try {
      const recovery = await fetch(
        `/api/artifacts/${artifact.id}/attempts/${encodeURIComponent(failedAttemptId)}`,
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
      if (!response.ok) throw new Error(result.error || 'Retry failed')
      finishGenerationActivity(artifact.id, {
        title: result.title || artifact.title,
        href: window.location.href,
      })
      setFailedAttemptId('')
      await loadArtifact(artifact.id)
      setStatus(`Made revision ${result.revision?.revisionNumber || ''}`)
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Retry failed'
      setError(message)
      finishGenerationActivity(artifact.id, { error: message })
    } finally {
      setWorking(false)
    }
  }

  const [embeddedSource, setEmbeddedSource] = useState<{ raw: string; html: string } | null>(null)

  useEffect(() => {
    if (!/data-embed=/.test(source)) {
      setEmbeddedSource(null)
      return
    }
    const raw = source
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/artifacts/embeds', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ html: raw }),
        })
        if (!response.ok) return
        const data = await response.json()
        if (typeof data.html === 'string') setEmbeddedSource({ raw, html: data.html })
      } catch {
        // preview falls back to un-injected source
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [source])

  const preview = useMemo(() => {
    const doc = embeddedSource?.raw === source ? embeddedSource.html : source
    return sandboxedDocument(doc)
  }, [source, embeddedSource])
  const publicHref = artifact
    ? `${WWWISH_PREFIX}/${artifact.userProfile.slug}/${artifact.slug}`
    : ''

  return (
    <main className={`artifact-studio ${leftOpen ? 'history-open' : 'history-closed'} ${chatOpen ? 'chat-open' : 'chat-closed'}`}>
      <aside className="artifact-projects" aria-hidden={!leftOpen} inert={!leftOpen ? true : undefined}>
        <div className="artifact-brand">
          <div className="artifact-brand-row">
            <Link href={WWWISH_PREFIX}>Wvrld</Link>
            <button onClick={() => setLeftOpen(false)} aria-label="Hide chat history">‹</button>
          </div>
          <span>AI things</span>
        </div>
        <div className="artifact-primary-nav">
          <button className="artifact-new" onClick={createArtifact} disabled={working}>
            <span>＋</span> New thing
          </button>
          <Link className="artifact-explore" href={WWWISH_PREFIX}>
            <span>◎</span> Explore
          </Link>
        </div>
        <nav aria-label="Your things">
          <div className="artifact-nav-label">
            <span>Things</span>
            <small>{artifacts.length}</small>
          </div>
          {artifacts.map(item => (
            <button
              key={item.id}
              className={item.id === artifact?.id ? 'active' : ''}
              onClick={() => void loadArtifact(item.id)}
              title={item.title}
            >
              <span>{item.title}</span>
            </button>
          ))}
        </nav>
        <button className="artifact-account" onClick={() => setSettingsOpen(true)}>
          <span className="artifact-account-avatar">{(userName || 'M').slice(0, 1).toUpperCase()}</span>
          <span className="artifact-account-copy">
            <strong>{userName || 'Maker'}</strong>
            <small>{userEmail || 'Account settings'}</small>
          </span>
          <span aria-hidden="true">•••</span>
        </button>
      </aside>

      <section className="artifact-stage">
        <header className="artifact-toolbar">
          <div className="artifact-panel-controls">
            <button
              className={leftOpen ? 'active' : ''}
              onClick={() => setLeftOpen(value => !value)}
              aria-label={leftOpen ? 'Hide chat history' : 'Show chat history'}
              title={leftOpen ? 'Hide chat history' : 'Show chat history'}
            >
              ☰
            </button>
            <button
              className={chatOpen ? 'active' : ''}
              onClick={() => setChatOpen(value => !value)}
              aria-label={chatOpen ? 'Hide conversation' : 'Show conversation'}
              title={chatOpen ? 'Hide conversation' : 'Show conversation'}
            >
              ✦
            </button>
          </div>
          {artifact ? (
            <div className="artifact-title-block">
              <input
                aria-label="Thing title"
                value={artifact.title}
                onChange={event => setArtifact({ ...artifact, title: event.target.value })}
                onBlur={event => void patchArtifact({ title: event.target.value })}
              />
              <Link href={publicHref} target="_blank" title="Open public Thing">
                wvrld.com{publicHref} ↗
              </Link>
            </div>
          ) : (
            <strong className="artifact-toolbar-title">Research with AI</strong>
          )}
          {artifact && (
            <div className="artifact-toolbar-actions">
              <button className={mode === 'preview' ? 'active' : ''} onClick={() => setMode('preview')}>Thing</button>
              <button className={mode === 'source' ? 'active' : ''} onClick={() => setMode('source')}>Code</button>
              <select
                aria-label="Visibility"
                value={artifact.visibility}
                onChange={event => void patchArtifact({ visibility: event.target.value })}
              >
                <option value="public">Public</option>
                <option value="unlisted">Unlisted</option>
                <option value="private">Private</option>
              </select>
              <button className="publish" onClick={publish} disabled={working}>Publish</button>
            </div>
          )}
        </header>
        {!artifact && !loading ? (
          <div className="artifact-empty">
            <h1>Post a link.</h1>
            <p>Turn a source into a deep, durable AI resource.</p>
            <button onClick={createArtifact} disabled={working}>Start your first resource</button>
          </div>
        ) : artifact ? (
          <>
            <div className="artifact-canvas">
              {mode === 'preview' ? (
                <iframe
                  title={`Preview of ${artifact.title}`}
                  sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-presentation"
                  srcDoc={preview}
                />
              ) : (
                <textarea
                  className="artifact-source"
                  aria-label="HTML source"
                  spellCheck={false}
                  value={source}
                  onChange={event => updateSource(event.target.value, true)}
                />
              )}
            </div>

            <footer className="artifact-status">
              <span>
                {error || status || (dirty ? 'Unsaved changes' : 'Up to date')}
                {failedAttemptId && <button type="button" onClick={() => void retryGeneration()}>Retry</button>}
              </span>
              <details>
                <summary>{artifact.revisions?.length || 0} revisions</summary>
                <div className="artifact-revisions">
                  {artifact.revisions?.map(revision => (
                    <button
                      key={revision.id}
                      disabled={working || revision.id === artifact.currentRevisionId}
                      onClick={() => void revert(revision)}
                    >
                      <span>Revision {revision.revisionNumber}</span>
                      <small>{new Date(revision.createdAt).toLocaleString()}</small>
                    </button>
                  ))}
                </div>
              </details>
            </footer>
          </>
        ) : null}
      </section>

      <aside className="artifact-sideboard">
        {!chatOpen ? (
          <button
            className="artifact-chat-peek"
            onClick={() => setChatOpen(true)}
            aria-label="Open conversation"
            title="Open conversation"
          >
            <span className="artifact-chat-mark">✦</span>
            <span className="artifact-chat-peek-label">Chat</span>
            <small>{artifact?.conversation?.messages.length || 0}</small>
          </button>
        ) : (
          <>
        <header>
          <div>
            <strong>{artifact?.title || 'New Thing'}</strong>
            <span>Chat · {artifact ? `revision ${artifact.currentRevision?.revisionNumber || 0}` : 'not started'}</span>
          </div>
          <button onClick={() => setChatOpen(false)} aria-label="Hide conversation">›</button>
        </header>
        <div className="artifact-messages">
          {artifact?.conversation?.messages.length ? artifact.conversation.messages.map(message => (
            <article key={message.id} className={message.role}>
              <small>{message.role === 'user' ? userName : message.model || 'AI'}</small>
              {message.role === 'assistant' ? (
                <div className="artifact-assistant-response">
                  <p>
                    {message.revisionId
                      ? `Built revision ${artifact.revisions?.find(item => item.id === message.revisionId)?.revisionNumber || ''} and updated the live Thing.`
                      : 'Updated the Thing.'}
                  </p>
                  <div className="artifact-chat-code">
                    <header><span>index.html</span><small>HTML</small></header>
                    <pre><code>{message.content}</code></pre>
                  </div>
                </div>
              ) : urlsInMessage(message.content).length ? (
                <div className="artifact-chat-links">
                  {urlsInMessage(message.content).map(url => (
                    <a key={url} href={url} target="_blank" rel="noreferrer">{url}</a>
                  ))}
                </div>
              ) : (
                <p>{message.content}</p>
              )}
            </article>
          )) : (
            <div className="artifact-message-empty">
              <strong>What should we understand?</strong>
              <span>Post a link. Your AI will explain and expand it from every useful angle.</span>
            </div>
          )}
        </div>
        <div className="artifact-composer">
          <div className="artifact-composer-box">
            <textarea
              placeholder={aiReady ? 'Post a link or ask a follow-up…' : 'Add an API key in Settings to begin'}
              value={prompt}
              onChange={event => setPrompt(event.target.value)}
              onKeyDown={event => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') void generate()
              }}
            />
            <div className="artifact-composer-row">
              <button className="artifact-composer-plus" onClick={() => setSettingsOpen(true)} aria-label="Open settings">+</button>
              <span>{provider} · {model}</span>
              <button
                className="artifact-send"
                onClick={generate}
                disabled={working || !artifact || !prompt.trim() || !aiReady}
                aria-label="Send message"
              >
                {working ? '…' : '↑'}
              </button>
            </div>
          </div>
          <small>
            {aiReady
              ? '⌘↵ to send · prompts become part of the public making-of'
              : <button className="artifact-add-key" onClick={() => setSettingsOpen(true)}>Add API key in Settings</button>}
          </small>
        </div>
          </>
        )}
      </aside>

      {settingsOpen && (
        <div className="artifact-settings-backdrop" onMouseDown={() => setSettingsOpen(false)}>
          <section
            className="artifact-settings-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="artifact-settings-title"
            onMouseDown={event => event.stopPropagation()}
          >
            <header>
              <div>
                <h2 id="artifact-settings-title">Account settings</h2>
                <p>Identity, model, and the look of your public chats.</p>
              </div>
              <button onClick={() => setSettingsOpen(false)} aria-label="Close settings">×</button>
            </header>
            <div className="artifact-settings-fields">
              <div className="artifact-membership-setting">
                <div>
                  <strong>{anonymous ? 'Guest maker' : 'Wvrld member'}</strong>
                  <span>
                    {anonymous
                      ? 'Sign in with your Wvrld email to keep this profile and claim these Things.'
                      : 'Signed in through the Wvrld membership system.'}
                  </span>
                </div>
                {anonymous ? (
                  <button onClick={() => {
                    setSettingsOpen(false)
                    setSignInOpen(true)
                  }}>
                    Sign in
                  </button>
                ) : (
                  <button onClick={() => void signOut({ callbackUrl: '/make' })}>Sign out</button>
                )}
              </div>
              <label>
                <span>Name</span>
                <input value={userName} onChange={event => setUserName(event.target.value)} placeholder="Your name" />
              </label>
              <label>
                <span>Email</span>
                <input
                  type="email"
                  value={userEmail}
                  onChange={event => setUserEmail(event.target.value)}
                  placeholder="you@example.com"
                  readOnly={!anonymous}
                />
              </label>
              <AIProviderSettings onReadyChange={handleAIReadyChange} />

              <div className="artifact-aesthetic-block">
                <strong>Public page feel</strong>
                <span>Describe a personality — not a theme picker. Saves as you ask.</span>
                {userHandle ? (
                  <MakerPersonalityChat
                    handle={userHandle}
                    initialAesthetic={aesthetic}
                    onApplied={setAesthetic}
                  />
                ) : (
                  <small>Start a maker session to edit this.</small>
                )}
              </div>
            </div>
            <footer>
              <button onClick={() => setSettingsOpen(false)}>Cancel</button>
              <button className="primary" onClick={saveSettings}>Save settings</button>
            </footer>
          </section>
        </div>
      )}
      <SignInModal isOpen={signInOpen} onClose={() => setSignInOpen(false)} />
    </main>
  )
}
