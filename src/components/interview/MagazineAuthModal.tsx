'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { signIn, signOut } from 'next-auth/react'
import '@/app/sand/sand-modals.css'

export type MagazineSession = {
  authenticated: boolean
  canCreateUser?: boolean
  gateEnabled?: boolean
  user?: {
    id: string
    email: string
    makerHandle: string
    username: string
    slug: string
  }
}

type MagazineAuthModalProps = {
  open: boolean
  intent?: 'login' | 'settings'
  title?: string
  /** Skip the sand backdrop; the host (OldeWindow) owns chrome and ESC. */
  embedded?: boolean
  onClose: () => void
  onAuthenticated?: (session: MagazineSession) => void
}

export async function fetchMagazineSession(): Promise<MagazineSession> {
  const res = await fetch('/api/interviews/session', { cache: 'no-store' })
  if (!res.ok) return { authenticated: false }
  return res.json()
}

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

export default function MagazineAuthModal({
  open,
  intent = 'login',
  title,
  embedded = false,
  onClose,
  onAuthenticated,
}: MagazineAuthModalProps) {
  const [stage, setStage] = useState<'loading' | 'email' | 'profile'>('loading')
  const [session, setSession] = useState<MagazineSession>({ authenticated: false })
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [makerHandle, setMakerHandle] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setStage('loading')
    setError('')
    fetchMagazineSession()
      .then(nextSession => {
        if (cancelled) return
        setSession(nextSession)
        setEmail(nextSession.user?.email || '')
        setMakerHandle(nextSession.user?.makerHandle || '')
        setSent(false)
        setStage(nextSession.authenticated ? 'profile' : 'email')
      })
      .catch(() => {
        if (!cancelled) setStage('email')
      })
    return () => {
      cancelled = true
    }
  }, [open, intent])

  useEffect(() => {
    if (!open || embedded) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, embedded, onClose])

  if (!open) return null

  async function submitEmail(event?: FormEvent) {
    event?.preventDefault()
    event?.stopPropagation()
    const next = normalizeEmail(email)
    if (!next.includes('@')) {
      setError('Enter a valid email address.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const callbackUrl = `${window.location.origin}${window.location.pathname}${window.location.search}`
      const result = await signIn('email', {
        email: next,
        redirect: false,
        callbackUrl,
      })
      if (result?.error) {
        setError('Could not send a sign-in link. Try again.')
        return
      }
      setSent(true)
    } catch {
      setError('Could not send a sign-in link. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function submitProfile(event?: FormEvent) {
    event?.preventDefault()
    event?.stopPropagation()
    setBusy(true)
    setError('')
    const sameAccount = Boolean(
      session.authenticated
      && session.user?.email
      && normalizeEmail(email) === normalizeEmail(session.user.email),
    )
    // Always POST when switching / first login so ensureMagazineUser rebinds the
    // actor cookie to the email's real account (e.g. pieratt, not stale wvrld).
    const res = await fetch('/api/interviews/session', {
      method: sameAccount ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, makerHandle }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      setBusy(false)
      if (json.code === 'post_password_required') setStage('email')
      setError(json.error || 'Could not save user.')
      return
    }
    const nextSession = json as MagazineSession
    setSession(nextSession)
    window.dispatchEvent(new CustomEvent('wvrld:magazine-session', { detail: nextSession }))
    setBusy(false)
    onAuthenticated?.(nextSession)
    onClose()
  }

  async function signOutAll() {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/interviews/session', { method: 'DELETE' })
      const cleared = (await res.json().catch(() => ({
        authenticated: false,
        canCreateUser: false,
        gateEnabled: true,
      }))) as MagazineSession
      await signOut({ redirect: false }).catch(() => undefined)
      setSession(cleared)
      setEmail('')
      setMakerHandle('')
      setSent(false)
      window.dispatchEvent(new CustomEvent('wvrld:magazine-session', { detail: cleared }))
      onAuthenticated?.(cleared)
      setStage('email')
    } catch {
      setError('Could not sign out.')
    } finally {
      setBusy(false)
    }
  }

  const modalTitle = title
    || (stage === 'profile'
      ? (session.authenticated ? 'Account' : 'Set up your account')
      : (session.authenticated || intent === 'settings' ? 'Settings' : 'Login'))
  const showSignOut = session.authenticated || Boolean(session.canCreateUser)
  const setupStage = stage === 'profile'

  const card = (
    <div className={`sand-modal sand-auth-modal${setupStage ? ' sand-auth-modal--setup' : ''}${stage === 'email' ? ' sand-auth-modal--email' : ''}${embedded ? ' is-embedded' : ''}`}>
      {stage !== 'email' ? (
        <div id="magazine-auth-title" className="sand-modal-title">{modalTitle}</div>
      ) : null}
      {stage === 'loading' && <p className="sand-modal-quiet">Loading.</p>}

      {stage === 'email' && (
        sent ? (
          <div className="sand-auth-setup">
            <p className="sand-modal-quiet">
              Check {email} for a sign-in link.
            </p>
            <div className="sand-modal-actions">
              <button type="button" onClick={onClose} className="sand-modal-btn quiet">close</button>
            </div>
          </div>
        ) : (
          <form onSubmit={submitEmail}>
            <input
              type="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              autoFocus
              autoComplete="email"
              placeholder="email"
              className="sand-modal-input"
            />
            {error && <div className="sand-modal-error">{error}</div>}
            <div className="sand-modal-actions">
              <button type="button" onClick={onClose} className="sand-modal-btn quiet">cancel</button>
              <button type="submit" disabled={busy} className="sand-modal-btn primary">
                {busy ? 'sending.' : 'send'}
              </button>
            </div>
          </form>
        )
      )}

      {stage === 'profile' && (
        <div className="sand-auth-setup">
          <p className="sand-modal-quiet">
            {session.authenticated
              ? 'Signed in. Update login or sign out.'
              : 'Username and email — one step so you can post.'}
          </p>
          {session.authenticated && session.user?.makerHandle && (
            <p className="sand-modal-quiet">
              Current account: @{session.user.makerHandle}
              {session.user.email ? ` · ${session.user.email}` : ''}
            </p>
          )}

          <form className="sand-auth-login-fields" onSubmit={submitProfile}>
            <label className="sand-modal-field">
              <span>username</span>
              <input
                type="text"
                value={makerHandle}
                onChange={event => setMakerHandle(cleanHandleInput(event.target.value))}
                maxLength={32}
                autoFocus
                className="sand-modal-input"
              />
            </label>
            <label className="sand-modal-field">
              <span>email</span>
              <input
                type="email"
                value={email}
                onChange={event => setEmail(event.target.value)}
                className="sand-modal-input"
              />
            </label>
          </form>

          {error && <div className="sand-modal-error">{error}</div>}
          <div className="sand-modal-actions">
            {showSignOut && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void signOutAll()}
                className="sand-modal-btn quiet"
              >
                sign out
              </button>
            )}
            <button type="button" onClick={onClose} className="sand-modal-btn quiet">cancel</button>
            <button
              type="button"
              disabled={busy}
              className="sand-modal-btn primary"
              onClick={() => void submitProfile()}
            >
              {busy
                ? 'saving.'
                : session.authenticated
                  && session.user?.email
                  && normalizeEmail(email) === normalizeEmail(session.user.email)
                  ? 'save'
                  : 'continue'}
            </button>
          </div>
        </div>
      )}
    </div>
  )

  if (embedded) return card

  return (
    <div
      className="sand-modal-backdrop"
      role="dialog"
      aria-modal="true"
      {...(stage === 'email'
        ? { 'aria-label': 'Email' }
        : { 'aria-labelledby': 'magazine-auth-title' })}
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      {card}
    </div>
  )
}
