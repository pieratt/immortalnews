'use client'

import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'
import { CURATED_MODELS } from '@/lib/ai/curatedModels'
import {
  aiCredentialProviderLabel,
  type AICredentialProvider,
  type AIProvider,
} from '@/lib/ai/types'

const DEFAULT_MODELS: Record<AIProvider, string> = {
  anthropic: 'claude-sonnet-4-6',
  openai: 'gpt-4.1-mini',
}

function isTextProvider(value: AICredentialProvider): value is AIProvider {
  return value === 'openai' || value === 'anthropic'
}

function normalizeStoredModel(provider: AIProvider, model: string) {
  if (model === 'claude-fable-5') return 'claude-opus-4-6'
  if (model === 'gpt-5.6-sol') return 'gpt-4.1'
  return model || DEFAULT_MODELS[provider]
}

/** The same short curated menu the composer offers — favorites only. */
function curatedFor(provider: AIProvider) {
  return CURATED_MODELS.filter(item => item.provider === provider)
}

function modelLabel(model: string) {
  const curated = CURATED_MODELS.find(item => item.id === model)
  return curated?.name || model
}

/** fal keys are usually `uuid:secret`. */
function looksLikeFalKey(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[^\s]+$/i.test(value)
}

type CredentialMetadata = {
  provider: AICredentialProvider | string
  status: string
  lastFour: string
  validatedAt: string | null
  lastErrorCode?: string | null
}

export type AIProviderSettingsHandle = {
  savePending: () => Promise<boolean>
}

const AIProviderSettings = forwardRef<AIProviderSettingsHandle, {
  onReadyChange?: (value: { ready: boolean; provider: AIProvider; model: string }) => void
  /** Parent owns Save/Done — keep a pasted key until then. */
  deferSave?: boolean
  /** Signup / first-run copy: keys are optional and save with Continue. */
  onboarding?: boolean
}>(function AIProviderSettings({
  onReadyChange,
  deferSave = false,
  onboarding = false,
}, ref) {
  const [provider, setProvider] = useState<AICredentialProvider>('anthropic')
  const [model, setModel] = useState(DEFAULT_MODELS.anthropic)
  const [apiKey, setApiKey] = useState('')
  const [credentials, setCredentials] = useState<CredentialMetadata[]>([])
  const [customModel, setCustomModel] = useState(false)
  const [status, setStatus] = useState('Loading…')
  const [busy, setBusy] = useState(false)
  const [showSecurityInfo, setShowSecurityInfo] = useState(false)

  const stored = credentials.find(item => item.provider === provider && item.status !== 'revoked')
  const active = stored?.status === 'active' ? stored : undefined
  const textReady = credentials.some(
    item => isTextProvider(item.provider as AICredentialProvider) && item.status === 'active',
  )
  const textProvider: AIProvider = isTextProvider(provider) ? provider : 'anthropic'
  const models = isTextProvider(provider) ? curatedFor(provider).map(item => item.id) : []
  const providerLabel = aiCredentialProviderLabel(provider)

  async function load() {
    const response = await fetch('/api/ai/credentials', { cache: 'no-store' })
    if (response.status === 401) {
      setStatus(
        onboarding
          ? 'Optional — paste a key now; it saves when you continue.'
          : 'Sign in to save an AI key.',
      )
      onReadyChange?.({ ready: false, provider: 'anthropic', model: DEFAULT_MODELS.anthropic })
      return
    }
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      setStatus(data.error || 'Could not load AI settings.')
      return
    }
    const nextProvider: AIProvider = data.preference?.provider === 'openai' ? 'openai' : 'anthropic'
    const nextModel = normalizeStoredModel(
      nextProvider,
      data.preference?.model || DEFAULT_MODELS[nextProvider],
    )
    setCredentials(data.credentials || [])
    // Keep the maker on whatever specialty tab they were editing if it's fal;
    // otherwise sync to the text preference.
    setProvider(current => (current === 'fal' ? 'fal' : nextProvider))
    setModel(nextModel)
    setCustomModel(false)
    setStatus('')
  }

  useEffect(() => {
    void load()
  }, [])

  useEffect(() => {
    // Generation readiness is about OpenAI/Anthropic — FAL is additive.
    onReadyChange?.({
      ready: textReady,
      provider: textProvider,
      model: isTextProvider(provider) ? model : DEFAULT_MODELS.anthropic,
    })
  }, [model, onReadyChange, provider, textProvider, textReady])

  function applyKeyPaste(raw: string) {
    const next = raw.trim()
    // Prefer the provider that matches the key shape so an OpenAI paste on the
    // Anthropic tab doesn't silently fail validation.
    if (/^sk-ant-/i.test(next) && provider !== 'anthropic') {
      setProvider('anthropic')
      setModel(DEFAULT_MODELS.anthropic)
      setCustomModel(false)
    } else if (/^sk-/i.test(next) && !/^sk-ant-/i.test(next) && provider !== 'openai') {
      setProvider('openai')
      setModel(DEFAULT_MODELS.openai)
      setCustomModel(false)
    } else if (looksLikeFalKey(next) && provider !== 'fal') {
      setProvider('fal')
      setCustomModel(false)
    }
    setApiKey(raw)
    setStatus('')
  }

  async function save() {
    const key = apiKey.trim()
    if (!key) {
      setStatus('Paste an API key first.')
      return false
    }
    // Resolve provider from the key itself so a pasted sk-… key never
    // validates against Anthropic just because that tab was still selected.
    let effectiveProvider: AICredentialProvider = provider
    let effectiveModel = isTextProvider(provider)
      ? (model.trim() || DEFAULT_MODELS[provider])
      : 'fal'
    if (/^sk-ant-/i.test(key)) {
      effectiveProvider = 'anthropic'
      effectiveModel = DEFAULT_MODELS.anthropic
    } else if (/^sk-/i.test(key)) {
      effectiveProvider = 'openai'
      effectiveModel = DEFAULT_MODELS.openai
    } else if (looksLikeFalKey(key)) {
      effectiveProvider = 'fal'
      effectiveModel = 'fal'
    }
    if (effectiveProvider !== provider) {
      setProvider(effectiveProvider)
      if (isTextProvider(effectiveProvider)) setModel(effectiveModel)
      setCustomModel(false)
    }
    setBusy(true)
    setStatus(`Validating ${aiCredentialProviderLabel(effectiveProvider)} key…`)
    const response = await fetch('/api/ai/credentials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: effectiveProvider,
        model: effectiveModel,
        apiKey: key,
      }),
    })
    const data = await response.json().catch(() => ({}))
    setBusy(false)
    if (!response.ok) {
      setStatus(data.error || 'The key could not be validated.')
      return false
    }
    setApiKey('')
    setStatus(`${aiCredentialProviderLabel(effectiveProvider)} key saved and ready.`)
    await load()
    window.dispatchEvent(new CustomEvent('sand:credentials-updated'))
    return true
  }

  async function savePreference() {
    if (!isTextProvider(provider)) return true
    setBusy(true)
    const response = await fetch('/api/ai/credentials', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, model }),
    })
    const data = await response.json().catch(() => ({}))
    setBusy(false)
    setStatus(response.ok ? 'Model preference saved.' : data.error || 'Could not save this model.')
    return response.ok
  }

  useImperativeHandle(ref, () => ({
    savePending: async () => {
      // Only a failed key paste should block the parent Done/close.
      // Preference saves are best-effort and must not trap the panel open.
      if (apiKey.trim()) return save()
      if (active && isTextProvider(provider)) {
        try {
          await savePreference()
        } catch {
          /* ignore */
        }
      }
      return true
    },
  }))

  async function revoke() {
    setBusy(true)
    const response = await fetch('/api/ai/credentials', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider }),
    })
    setBusy(false)
    if (response.ok) {
      setStatus('Key revoked.')
      await load()
    }
  }

  const falActive = credentials.find(item => item.provider === 'fal' && item.status === 'active')

  return (
    <section className="ai-provider-settings">
      <div>
        <strong>{onboarding ? 'API keys' : 'AI provider'}</strong>
        <p>
          {onboarding
            ? 'Bring your own OpenAI, Anthropic, or FAL key so you can build objects right away. '
            : 'Bring your own keys for private AI generation. '}
          <button
            type="button"
            aria-expanded={showSecurityInfo}
            onClick={() => setShowSecurityInfo(value => !value)}
            style={{
              appearance: 'none',
              background: 'none',
              border: 0,
              color: 'inherit',
              cursor: 'pointer',
              font: 'inherit',
              padding: 0,
              textDecoration: 'underline',
              textUnderlineOffset: 2,
            }}
          >
            How are keys stored?
          </button>
        </p>
        {showSecurityInfo && (
          <div
            role="note"
            style={{
              border: '1px solid rgba(127,127,127,0.35)',
              borderRadius: 6,
              fontSize: 12,
              lineHeight: 1.45,
              marginTop: 8,
              maxWidth: 440,
              padding: '10px 12px',
            }}
          >
            Your key is validated with the provider, then encrypted server-side
            with AES-256-GCM using a versioned master key. We store the encrypted
            value plus its last four characters—not the readable key. It is only
            decrypted on the server when you request AI generation, is never
            returned to the browser, and is never shared with another maker.
            You can replace or revoke it at any time.
          </div>
        )}
      </div>
      <label>
        <span>Provider</span>
        <select
          className="ai-provider-control"
          value={provider}
          onChange={event => {
            const next = event.target.value as AICredentialProvider
            setProvider(next)
            if (isTextProvider(next)) {
              setModel(DEFAULT_MODELS[next])
              setCustomModel(false)
            }
            setStatus('')
          }}
        >
          <option value="anthropic">Anthropic</option>
          <option value="openai">OpenAI</option>
          <option value="fal">FAL.ai</option>
        </select>
      </label>
      {isTextProvider(provider) ? (
        <label>
          <span>Model</span>
          <select
            className="ai-provider-control"
            value={customModel ? '__custom__' : model}
            onChange={event => {
              if (event.target.value === '__custom__') {
                setCustomModel(true)
                setModel('')
              } else {
                setCustomModel(false)
                setModel(event.target.value)
              }
              setStatus('')
            }}
          >
            {!models.includes(model) && model && !customModel && (
              <option value={model}>{modelLabel(model)}</option>
            )}
            {models.map(item => <option key={item} value={item}>{modelLabel(item)}</option>)}
            <option value="__custom__">Custom model ID…</option>
          </select>
          {customModel && (
            <input
              className="ai-provider-control"
              value={model}
              onChange={event => setModel(event.target.value)}
              placeholder="Enter provider model ID"
              autoFocus
            />
          )}
          <small>
            {active
              ? 'The house favorites — or enter any model ID your key can reach.'
              : 'Add a key to unlock this provider\u2019s models everywhere.'}
          </small>
        </label>
      ) : (
        <div className="ai-provider-specialty-note">
          <span>What FAL is for</span>
          <p>
            Image and media models (Flux, etc.). Get a key at{' '}
            <a href="https://fal.ai/dashboard/keys" target="_blank" rel="noreferrer">
              fal.ai/dashboard/keys
            </a>
            {' '}(API scope is enough). Chat and object builds still use OpenAI or Anthropic.
          </p>
          {falActive && (
            <small>Stored FAL key · ••••••••{falActive.lastFour}</small>
          )}
        </div>
      )}
      <label>
        <span>{active || stored ? 'Replace API key' : 'API key required'}</span>
        <input
          className="ai-provider-control"
          type="password"
          autoComplete="new-password"
          value={apiKey}
          onChange={event => applyKeyPaste(event.target.value)}
          placeholder={
            active || stored
              ? `••••••••••••${(active || stored)!.lastFour}`
              : `${providerLabel} API key`
          }
        />
        <small>
          {active
            ? `Stored key · ••••••••${active.lastFour} — kept across deploys; you should only need to enter it once.`
            : stored
              ? `A saved key (••••${stored.lastFour}) is on file but marked ${stored.status}${stored.lastErrorCode ? ` (${stored.lastErrorCode})` : ''}. Paste it again to re-validate — we keep one key per provider.`
              : apiKey.trim()
                ? (onboarding && deferSave
                  ? 'Not saved yet — it will validate when you continue.'
                  : 'Not saved yet — click Validate & save below.')
                : provider === 'fal'
                  ? 'Paste a FAL key (usually looks like uuid:secret).'
                  : onboarding
                    ? 'Paste an OpenAI (sk-…) or Anthropic (sk-ant-…) key. Optional but needed to build objects.'
                    : 'No key is currently stored for this provider. Switch Provider to OpenAI for sk-… keys.'}
        </small>
      </label>
      {!(onboarding && deferSave) && (
        <div className="ai-provider-settings-actions">
          {!deferSave && active && isTextProvider(provider) && (
            <button type="button" onClick={() => void savePreference()} disabled={busy || !model.trim()}>
              Save model
            </button>
          )}
          <button type="button" onClick={() => void save()} disabled={busy || !apiKey.trim()}>
            {busy
              ? 'Validating and saving…'
              : active
                ? `Validate & replace ${providerLabel} key`
                : `Validate & save ${providerLabel} key`}
          </button>
          {active && (
            <button type="button" onClick={revoke} disabled={busy}>Revoke stored key</button>
          )}
        </div>
      )}
      <small aria-live="polite">
        {status || (active
          ? `Ready · validated ${active.validatedAt ? new Date(active.validatedAt).toLocaleDateString() : 'recently'}`
          : onboarding
            ? 'You can skip keys and add them later in Settings.'
            : 'Add a key to use AI.')}
      </small>
      <style jsx>{`
        .ai-provider-settings {
          display: grid;
          gap: 18px;
        }
        .ai-provider-settings > label {
          display: grid;
          gap: 7px;
          cursor: pointer;
        }
        .ai-provider-settings > label > span,
        .ai-provider-specialty-note > span {
          font-size: 12px;
          font-weight: 650;
          opacity: 0.88;
        }
        .ai-provider-specialty-note {
          display: grid;
          gap: 7px;
        }
        .ai-provider-specialty-note p {
          margin: 0;
          max-width: 440px;
          font-size: 12.5px;
          line-height: 1.45;
          opacity: 0.78;
        }
        .ai-provider-specialty-note a {
          color: inherit;
          text-decoration: underline;
          text-underline-offset: 2px;
        }
        .ai-provider-specialty-note small {
          font-size: 11px;
          opacity: 0.62;
        }
        .ai-provider-control {
          appearance: none;
          box-sizing: border-box;
          width: 100%;
          min-height: 42px;
          padding: 0 12px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          border-radius: 7px;
          background-color: rgba(0, 0, 0, 0.28);
          color: inherit;
          font: inherit;
          cursor: pointer;
        }
        select.ai-provider-control {
          padding-right: 38px;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.25 6 6.25 11 1.25' fill='none' stroke='%23b7b7b7' stroke-width='1.5'/%3E%3C/svg%3E");
          background-repeat: no-repeat;
          background-position: right 13px center;
        }
        select.ai-provider-control option {
          background: #191919;
          color: #f2f2f2;
        }
        input.ai-provider-control {
          appearance: auto;
          cursor: text;
        }
        .ai-provider-control:hover {
          border-color: rgba(255, 255, 255, 0.36);
          background-color: rgba(0, 0, 0, 0.4);
        }
        .ai-provider-control:focus-visible {
          border-color: #70b7ff;
          outline: 2px solid rgba(70, 155, 255, 0.45);
          outline-offset: 1px;
        }
        .ai-provider-control:disabled {
          cursor: wait;
          opacity: 0.6;
        }
        .ai-provider-settings label small {
          font-size: 11px;
          opacity: 0.62;
        }
        .ai-provider-settings-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
        }
        .ai-provider-settings-actions button {
          min-height: 42px;
          padding: 0 14px;
          border: 1px solid rgba(127, 127, 127, 0.5);
          border-radius: 7px;
          cursor: pointer;
        }
        .ai-provider-settings-actions button:hover:not(:disabled) {
          border-color: rgba(127, 127, 127, 0.9);
        }
        .ai-provider-settings-actions button:disabled {
          cursor: not-allowed;
          opacity: 0.45;
        }
      `}</style>
    </section>
  )
})

export default AIProviderSettings

/** @deprecated Prefer AICredentialProvider from @/lib/ai/types — kept for older imports. */
export type { AIProvider }
