'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import {
  DEFAULT_AI_FACET,
  normalizeAesthetic,
  type AiFacetSettings,
  type MakerAesthetic,
} from '@/lib/makerAesthetic'
import { resolvePostcardSignature } from '@/lib/postcardSignature'
import { personalityAura } from '@/lib/personalityAura'
import MagazineAuthModal, { fetchMagazineSession } from '@/components/interview/MagazineAuthModal'
import AiFacetAvatar from './AiFacetAvatar'
import AIProviderSettings, { type AIProviderSettingsHandle } from '@/components/ai/AIProviderSettings'

function cleanHandleInput(value: string) {
  return value
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 32)
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase()
}

const FACET_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315]
type SettingsTab = 'profile' | 'avatar' | 'account'

/** Profile settings entry — prompt chat, not a theme picker. */
export default function MakerThemeSettings({
  handle,
  initialAesthetic,
  canEdit,
  isSignedIn,
  accountEmail,
  avatarUrl: initialAvatarUrl,
  initialTitle = '',
  initialDescription = '',
  initialLocation = '',
  initialWebsite = '',
  showWhenLocked = false,
  compact = false,
}: {
  handle: string
  initialAesthetic: MakerAesthetic
  canEdit: boolean
  isSignedIn: boolean
  accountEmail?: string | null
  avatarUrl?: string | null
  initialTitle?: string | null
  initialDescription?: string | null
  initialLocation?: string | null
  initialWebsite?: string | null
  showWhenLocked?: boolean
  compact?: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [signInOpen, setSignInOpen] = useState(false)
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl || null)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [avatarError, setAvatarError] = useState('')
  const [title, setTitle] = useState(initialTitle || '')
  const [description, setDescription] = useState(initialDescription || '')
  const [location, setLocation] = useState(initialLocation || '')
  const [website, setWebsite] = useState(initialWebsite || '')
  const [signature, setSignature] = useState('')
  const [signatureDirty, setSignatureDirty] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileDirty, setProfileDirty] = useState(false)
  const [loginEmail, setLoginEmail] = useState(accountEmail || '')
  const [loginHandle, setLoginHandle] = useState(handle || '')
  const [loginDirty, setLoginDirty] = useState(false)
  const [loginError, setLoginError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const aiSettingsRef = useRef<AIProviderSettingsHandle>(null)
  const [settingsSaving, setSettingsSaving] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('profile')
  const aesthetic = normalizeAesthetic(initialAesthetic)

  useEffect(() => {
    if (open) return
    setLoginEmail(accountEmail || '')
    setLoginHandle(handle || '')
    setLoginDirty(false)
    setLoginError('')
  }, [accountEmail, handle, open])

  useEffect(() => {
    if (open) return
    setTitle(initialTitle || '')
    setDescription(initialDescription || '')
    setLocation(initialLocation || '')
    setWebsite(initialWebsite || '')
    setSignature(resolvePostcardSignature(
      aesthetic.postcardSignature,
      (initialTitle || '').trim() || handle,
    ))
    setSignatureDirty(false)
    setProfileDirty(false)
    setProfileError('')
  }, [initialTitle, initialDescription, initialLocation, initialWebsite, aesthetic.postcardSignature, handle, open])

  useEffect(() => {
    if (!open) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open])

  // AI avatar editor state — rotation in 45° steps, zoom as tile size.
  const [facet, setFacet] = useState<AiFacetSettings>(aesthetic.aiFacet || DEFAULT_AI_FACET)
  const [facetError, setFacetError] = useState('')
  const facetSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (facetSaveTimer.current) clearTimeout(facetSaveTimer.current)
  }, [])

  function saveFacet(next: AiFacetSettings, { debounce = false } = {}) {
    setFacet(next)
    setFacetError('')
    if (facetSaveTimer.current) clearTimeout(facetSaveTimer.current)
    const run = async () => {
      const response = await fetch(`/api/things/${encodeURIComponent(handle)}/aesthetic`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aiFacet: next }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setFacetError(data.error || 'Could not save AI avatar')
        return
      }
      router.refresh()
    }
    if (debounce) facetSaveTimer.current = setTimeout(() => void run(), 500)
    else void run()
  }

  async function uploadAvatar(file: File) {
    setAvatarBusy(true)
    setAvatarError('')
    try {
      const form = new FormData()
      form.append('file', file)
      const response = await fetch(`/api/things/${encodeURIComponent(handle)}/avatar`, {
        method: 'POST',
        body: form,
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setAvatarError(data.error || 'Upload failed')
        return
      }
      setAvatarUrl(data.avatarUrl || null)
      router.refresh()
    } finally {
      setAvatarBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function removeAvatar() {
    setAvatarBusy(true)
    setAvatarError('')
    try {
      const response = await fetch(`/api/things/${encodeURIComponent(handle)}/avatar`, {
        method: 'DELETE',
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setAvatarError(data.error || 'Could not remove avatar')
        return
      }
      setAvatarUrl(null)
      router.refresh()
    } finally {
      setAvatarBusy(false)
    }
  }

  // Composer / credential gates jump here for login + API keys together.
  useEffect(() => {
    const openFromEvent = () => openSettings('account')
    window.addEventListener('sand:open-settings', openFromEvent)
    return () => window.removeEventListener('sand:open-settings', openFromEvent)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn])

  if (!canEdit && !showWhenLocked) return null

  function openSettings(tab: SettingsTab = 'profile') {
    if (!isSignedIn) {
      setSignInOpen(true)
      return
    }
    setSettingsTab(tab)
    setOpen(true)
  }

  async function saveProfileFields() {
    if (!profileDirty) return true
    setProfileError('')
    const response = await fetch(`/api/things/${encodeURIComponent(handle)}/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description, location, website }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      setProfileError(data.error || 'Could not save profile')
      return false
    }
    setProfileDirty(false)
    router.refresh()
    return true
  }

  async function saveSignatureField() {
    if (!signatureDirty) return true
    setProfileError('')
    const response = await fetch(`/api/things/${encodeURIComponent(handle)}/aesthetic`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postcardSignature: signature }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      setProfileError(data.error || 'Could not save signature')
      return false
    }
    setSignatureDirty(false)
    router.refresh()
    return true
  }

  async function saveLoginFields() {
    if (!loginDirty) return true
    setLoginError('')
    const session = await fetchMagazineSession()
    const sameAccount = Boolean(
      session.authenticated
      && session.user?.email
      && normalizeEmail(loginEmail) === normalizeEmail(session.user.email),
    )
    const response = await fetch('/api/interviews/session', {
      method: sameAccount ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: loginEmail, makerHandle: loginHandle }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      setLoginError(data.error || 'Could not update login')
      return false
    }
    setLoginDirty(false)
    window.dispatchEvent(new CustomEvent('wvrld:magazine-session', { detail: data }))
    router.refresh()
    return true
  }

  async function finishSettings() {
    if (settingsSaving) return
    setSettingsSaving(true)
    try {
      const profileOk = await saveProfileFields()
      // Stay open only when profile/login save or a newly pasted API key fails —
      // Done should otherwise always dismiss the panel.
      if (profileOk === false) return
      const signatureOk = await saveSignatureField()
      if (signatureOk === false) return
      const loginOk = await saveLoginFields()
      if (loginOk === false) return
      const aiOk = await aiSettingsRef.current?.savePending()
      if (aiOk === false) return
      setOpen(false)
    } catch {
      setOpen(false)
    } finally {
      setSettingsSaving(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className={`maker-theme-settings-trigger${compact ? ' compact' : ''}${canEdit ? '' : ' locked'}`}
        onClick={() => openSettings()}
        title={canEdit ? `Profile settings for @${handle}` : 'Sign in to access profile settings'}
      >
        <span>Profile settings</span>
        {/* Standard gear — stroke only, readable in the account nook. */}
        <svg className="maker-settings-icon" viewBox="0 0 16 16" aria-hidden="true">
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinejoin="round"
            d="M6.4 1.6h3.2l.35 1.55a4.6 4.6 0 0 1 1.2.7l1.5-.55 1.6 2.75-1.15 1.1c.08.4.12.8.12 1.2s-.04.8-.12 1.2l1.15 1.1-1.6 2.75-1.5-.55a4.6 4.6 0 0 1-1.2.7L9.6 14.4H6.4l-.35-1.55a4.6 4.6 0 0 1-1.2-.7l-1.5.55L1.75 9.95l1.15-1.1A4.9 4.9 0 0 1 2.8 7.65c0-.4.04-.8.12-1.2l-1.15-1.1L4.35 2.6l1.5.55a4.6 4.6 0 0 1 1.2-.7L6.4 1.6z"
          />
          <circle cx="8" cy="8" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.35" />
        </svg>
        {!compact && <small>@{handle}</small>}
      </button>

      {open && (
        <div className="maker-theme-settings-backdrop" onMouseDown={() => setOpen(false)}>
          <section
            className="maker-theme-settings-modal maker-personality-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="maker-theme-settings-title"
            onMouseDown={event => event.stopPropagation()}
          >
            <header>
              <div>
                <h2 id="maker-theme-settings-title">Profile settings</h2>
                <p>@{handle}</p>
              </div>
              <button type="button" className="sand-icon-close" onClick={() => setOpen(false)} aria-label="Close settings">×</button>
            </header>
            {canEdit && (
              <nav className="maker-settings-tabs" role="tablist" aria-label="Settings sections">
                {([
                  ['profile', 'Profile'],
                  ['avatar', 'Avatar'],
                  ['account', 'Account'],
                ] as Array<[SettingsTab, string]>).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={settingsTab === id}
                    className={settingsTab === id ? 'active' : ''}
                    onClick={() => setSettingsTab(id)}
                  >
                    {label}
                  </button>
                ))}
              </nav>
            )}
            {canEdit ? (
              <div className="maker-theme-settings-body">
                <div className="maker-account-settings maker-settings-panel" hidden={settingsTab !== 'profile'}>
                  <div>
                    <strong>Profile</strong>
                  </div>
                  <label>
                    <span>Display name</span>
                    <input
                      type="text"
                      value={title}
                      maxLength={80}
                      placeholder="How you want to be named"
                      onChange={event => {
                        setTitle(event.target.value)
                        setProfileDirty(true)
                      }}
                    />
                  </label>
                  <label>
                    <span>Bio</span>
                    <textarea
                      value={description}
                      maxLength={480}
                      rows={3}
                      placeholder="A short line about you"
                      onChange={event => {
                        setDescription(event.target.value)
                        setProfileDirty(true)
                      }}
                    />
                  </label>
                  <label>
                    <span>Location</span>
                    <input
                      type="text"
                      value={location}
                      maxLength={120}
                      placeholder="City, place, or wherever"
                      onChange={event => {
                        setLocation(event.target.value)
                        setProfileDirty(true)
                      }}
                    />
                  </label>
                  <label>
                    <span>URL</span>
                    <input
                      type="url"
                      value={website}
                      maxLength={240}
                      placeholder="https://"
                      onChange={event => {
                        setWebsite(event.target.value)
                        setProfileDirty(true)
                      }}
                    />
                  </label>
                  <label>
                    <span>Postcard signature</span>
                    <textarea
                      value={signature}
                      maxLength={400}
                      rows={4}
                      placeholder="- - - - - - - - - - - - - -&#10;wish you were here,"
                      onChange={event => {
                        setSignature(event.target.value)
                        setSignatureDirty(true)
                      }}
                    />
                    <small>ASCII and emoji. No images. Used on every postcard you make.</small>
                  </label>
                  {profileError && <small className="maker-avatar-error">{profileError}</small>}
                </div>
                <div className="maker-avatar-editor maker-settings-panel" hidden={settingsTab !== 'avatar'}>
                    <div className="maker-avatar-settings">
                      <span
                        className="maker-avatar-preview"
                        aria-hidden="true"
                        style={{ background: personalityAura(handle) }}
                      >
                        {avatarUrl && (
                          <img src={getOptimizedAvatarUrl(avatarUrl, 'small') || avatarUrl} alt="" />
                        )}
                      </span>
                      <div>
                        <strong>Avatar</strong>
                        <p>Shown on your chats and in the feed. Without one you keep your personality gradient.</p>
                        <div className="maker-avatar-actions">
                          <button
                            type="button"
                            disabled={avatarBusy}
                            onClick={() => fileRef.current?.click()}
                          >
                            {avatarBusy ? 'Working…' : avatarUrl ? 'Replace' : 'Upload'}
                          </button>
                          {avatarUrl && (
                            <button
                              type="button"
                              className="danger"
                              disabled={avatarBusy}
                              onClick={() => void removeAvatar()}
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        {avatarError && <small className="maker-avatar-error">{avatarError}</small>}
                      </div>
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={event => {
                          const file = event.target.files?.[0]
                          if (file) void uploadAvatar(file)
                        }}
                      />
                    </div>
                  </div>
                <div className="maker-avatar-editor maker-settings-panel" hidden={settingsTab !== 'avatar'}>
                    <div className="maker-avatar-settings maker-ai-facet-editor">
                      <span className="maker-facet-preview">
                        <AiFacetAvatar
                          avatarUrl={avatarUrl ? (getOptimizedAvatarUrl(avatarUrl, 'small') || avatarUrl) : null}
                          aura={personalityAura(handle)}
                          rotation={facet.rotation}
                          zoom={facet.zoom}
                        />
                      </span>
                      <div>
                        <strong>AI avatar</strong>
                        <p>Your avatar, tiled from the center — the face your AI wears in every chat.</p>
                        <div className="maker-facet-rotations" role="group" aria-label="Rotation">
                          {FACET_ANGLES.map(angle => (
                            <button
                              key={angle}
                              type="button"
                              className={facet.rotation === angle ? 'active' : ''}
                              aria-pressed={facet.rotation === angle}
                              onClick={() => saveFacet({ ...facet, rotation: angle })}
                            >
                              {angle}°
                            </button>
                          ))}
                        </div>
                        <label className="maker-facet-zoom">
                          <span>Pattern size</span>
                          <input
                            type="range"
                            min={4}
                            max={32}
                            step={1}
                            value={facet.zoom}
                            onChange={event => saveFacet(
                              { ...facet, zoom: Number(event.target.value) },
                              { debounce: true },
                            )}
                          />
                        </label>
                        {facetError && <small className="maker-avatar-error">{facetError}</small>}
                      </div>
                    </div>
                  </div>
                <div className="maker-account-settings maker-settings-panel" hidden={settingsTab !== 'account'}>
                  <div>
                    <strong>Login</strong>
                    <p>Username and email for this account — same gate you used to enter Wvrld.</p>
                  </div>
                  <label>
                    <span>Username</span>
                    <input
                      type="text"
                      value={loginHandle}
                      maxLength={32}
                      onChange={event => {
                        setLoginHandle(cleanHandleInput(event.target.value))
                        setLoginDirty(true)
                      }}
                    />
                  </label>
                  <label>
                    <span>Email</span>
                    <input
                      type="email"
                      value={loginEmail}
                      onChange={event => {
                        setLoginEmail(event.target.value)
                        setLoginDirty(true)
                      }}
                      placeholder="you@example.com"
                    />
                  </label>
                  {loginError && <small className="maker-avatar-error">{loginError}</small>}
                </div>
                <div className="maker-account-settings maker-settings-panel" hidden={settingsTab !== 'account'}>
                  <AIProviderSettings ref={aiSettingsRef} deferSave />
                </div>
              </div>
            ) : (
              <div className="maker-theme-settings-body maker-settings-locked">
                <p>
                  Only @{handle} and the Pieratt owner account can edit this profile.
                </p>
              </div>
            )}
            <footer>
              <button
                type="button"
                className="primary"
                disabled={settingsSaving}
                onClick={() => void finishSettings()}
              >
                {settingsSaving ? 'Saving…' : 'Done'}
              </button>
            </footer>
          </section>
        </div>
      )}
      <MagazineAuthModal
        open={signInOpen}
        title="Enter Wvrld"
        onClose={() => setSignInOpen(false)}
        onAuthenticated={() => router.refresh()}
      />
    </>
  )
}
